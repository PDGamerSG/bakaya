import "server-only";
import { extractInvoice } from "./agent";
import { askBakaya } from "./ask";
import { one, q } from "./db";
import { extractByRules, scriptLanguage } from "./extract-rules";
import { buildDraft, cancelledText, createdText, draftText, isRepeatRequest, namedBuyer, readConfirm, type OwnerDraft } from "./owner-chat-rules";
import { audit, businessToday, createBuyer, createInvoice, getInvoice, listBuyers, recordPayment, type Business } from "./repo";
import { settlement } from "./legal";
import { allocate, isPaymentReport, noOpenText, paymentDraftText, paymentRecordedText, readAmount, readMode, type PaymentDraft } from "./owner-payment-rules";
import { normLang, spokenDate } from "./templates";

export type OwnerReply = { kind: "draft" | "created" | "recorded" | "cancelled" | "answer"; reply: string; language: string; draft?: OwnerDraft | PaymentDraft; invoice_id?: string };

async function saveDraft(biz: Business, draft: OwnerDraft | PaymentDraft | null) {
  await q(`UPDATE businesses SET owner_draft = $2 WHERE id = $1`, [biz.id, draft ? JSON.stringify(draft) : null]);
}

/**
 * One message from the owner (typed, or a voice note already transcribed):
 * a pending draft is confirmed or cancelled; a sale becomes a draft to confirm;
 * anything else is a question for Ask Bakaya.
 */
export async function handleOwnerMessage(biz: Business, text: string, language?: string | null): Promise<OwnerReply> {
  const lang = normLang(language || scriptLanguage(text) || (/[a-z]/i.test(text) ? "en-IN" : biz.language));
  const today = businessToday(biz);
  // The session loads a fixed column list, so read the pending draft here.
  const stored = (await one<{ owner_draft: OwnerDraft | PaymentDraft | null }>(`SELECT owner_draft FROM businesses WHERE id = $1`, [biz.id]))?.owner_draft ?? null;
  const confirm = readConfirm(text);

  if (stored && "type" in stored && stored.type === "payment") {
    if (confirm === "no") {
      await saveDraft(biz, null);
      return { kind: "cancelled", reply: cancelledText(lang), language: lang };
    }
    if (confirm === "yes") {
      const reference = `${stored.mode} · owner chat`;
      // Each part is checked against the invoice's live balance by recordPayment.
      for (const a of stored.allocations) await recordPayment(biz.id, a.invoice_id, a.amount, "owner", stored.paid_on, "recorded_by_owner", reference);
      await saveDraft(biz, null);
      await audit(biz.id, null, "owner", "owner_chat.payment", { buyer: stored.buyer_name, amount: stored.amount, mode: stored.mode, invoices: stored.allocations.map((a) => a.number) });
      return { kind: "recorded", reply: paymentRecordedText(stored, lang), language: lang, invoice_id: stored.allocations[0]?.invoice_id };
    }
  }
  const pending = stored && !("type" in stored) ? stored : null;

  if (pending && confirm === "no") {
    await saveDraft(biz, null);
    return { kind: "cancelled", reply: cancelledText(lang), language: lang };
  }
  if (pending && confirm === "yes") {
    const buyerId = pending.buyer_id ?? (await createBuyer(biz.id, { name: pending.buyer_name, language: pending.buyer_language })).id;
    const invoiceId = await createInvoice(biz, {
      buyer_id: buyerId,
      items: pending.items,
      gst_rate: pending.gst_rate,
      acceptance_date: pending.acceptance_date,
      agreed_due_date: pending.agreed_due_date,
      source: "owner_chat",
      transcript: pending.transcript,
      language: lang,
    });
    await saveDraft(biz, null);
    const inv = await getInvoice(biz.id, invoiceId);
    await audit(biz.id, invoiceId, "owner", "owner_chat.confirmed", { total: inv?.total });
    return {
      kind: "created",
      reply: createdText({ number: inv?.number ?? "", total: Number(inv?.total ?? pending.total), due_date: spokenDate(inv?.due_date ?? pending.due_date, lang), buyer: pending.buyer_name }, lang),
      language: lang,
      invoice_id: invoiceId,
    };
  }

  const buyers = await listBuyers(biz.id);
  // "Kalinga ne aaj 20 hazaar cash diya": money received, split oldest invoice first.
  const payer = isPaymentReport(text) ? namedBuyer(text, buyers) : null;
  if (payer) {
    const rows = await q<{ id: string; number: string; due_date: string; total: number; status: string; payments: never; paid_amount: number | null; paid_at: string | null }>(
      `SELECT id, number, due_date, total, status, payments, paid_amount, paid_at FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status <> 'paid'`,
      [biz.id, payer.id],
    );
    const open = rows.map((i) => ({ invoice_id: i.id, number: i.number, due_date: i.due_date, balance: settlement(i as never, today).remaining_principal }));
    const amount = readAmount(text)!;
    const { allocations, unallocated } = allocate(amount, open);
    if (!allocations.length) return { kind: "answer", reply: noOpenText(payer.name, lang), language: lang };
    const draft: PaymentDraft = { type: "payment", buyer_id: payer.id, buyer_name: payer.name, amount, mode: readMode(text), allocations, unallocated, paid_on: today, transcript: text, created_at: today };
    await saveDraft(biz, draft);
    await audit(biz.id, null, "owner", "owner_chat.payment_draft", { buyer: payer.name, amount });
    return { kind: "draft", reply: paymentDraftText(draft, lang), language: lang, draft };
  }
  // "Same as last time for <buyer>": repeat that buyer's latest invoice with today's date.
  if (isRepeatRequest(text)) {
    const buyer = namedBuyer(text, buyers);
    const last = buyer ? await one<{ items: OwnerDraft["items"]; gst_rate: number; agreed_due_date: string | null; acceptance_date: string }>(
      `SELECT items, gst_rate, agreed_due_date, acceptance_date FROM invoices WHERE business_id = $1 AND buyer_id = $2 ORDER BY invoice_date DESC, created_at DESC LIMIT 1`,
      [biz.id, buyer.id],
    ) : null;
    if (buyer && last) {
      const credit = last.agreed_due_date ? Math.max(0, Math.round((Date.parse(last.agreed_due_date) - Date.parse(last.acceptance_date)) / 86_400_000)) : null;
      const draft = buildDraft({
        buyer_name: buyer.name, buyer_match_id: buyer.id, buyer_language: buyer.language,
        items: last.items.map(({ description, qty, unit, rate }) => ({ description, qty, unit, rate })),
        gst_rate: last.gst_rate, delivery_date: null, agreed_due_date: null, agreed_credit_days: credit,
      }, { today, hasGstin: !!biz.gstin, transcript: text });
      if (draft) {
        await saveDraft(biz, draft);
        await audit(biz.id, null, "owner", "owner_chat.draft", { buyer: draft.buyer_name, total: draft.total, repeat: true });
        return { kind: "draft", reply: draftText({ ...draft, due_date: spokenDate(draft.due_date, lang) }, lang), language: lang, draft };
      }
    }
  }
  const args = { transcript: text, language: lang, today, buyers: buyers.map((b) => ({ id: b.id, name: b.name })), defaultGst: biz.gstin ? 5 : 0 };
  const x = (await extractInvoice({ businessId: biz.id }, args)) ?? extractByRules(args);
  const draft = buildDraft(x, { today, hasGstin: !!biz.gstin, transcript: text });
  if (draft) {
    await saveDraft(biz, draft);
    await audit(biz.id, null, "owner", "owner_chat.draft", { buyer: draft.buyer_name, total: draft.total });
    return { kind: "draft", reply: draftText({ ...draft, due_date: spokenDate(draft.due_date, lang) }, lang), language: lang, draft };
  }

  const a = await askBakaya(biz, text, language ?? null);
  return { kind: "answer", reply: a.answer, language: a.language ?? lang };
}
