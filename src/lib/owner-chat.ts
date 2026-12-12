import "server-only";
import { extractInvoice } from "./agent";
import { askBakaya } from "./ask";
import { one, q } from "./db";
import { extractByRules, scriptLanguage } from "./extract-rules";
import { buildDraft, cancelledText, createdText, draftText, readConfirm, type OwnerDraft } from "./owner-chat-rules";
import { audit, businessToday, createBuyer, createInvoice, getInvoice, listBuyers, type Business } from "./repo";
import { normLang, spokenDate } from "./templates";

export type OwnerReply = { kind: "draft" | "created" | "cancelled" | "answer"; reply: string; language: string; draft?: OwnerDraft; invoice_id?: string };

async function saveDraft(biz: Business, draft: OwnerDraft | null) {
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
  const pending = (await one<{ owner_draft: OwnerDraft | null }>(`SELECT owner_draft FROM businesses WHERE id = $1`, [biz.id]))?.owner_draft ?? null;
  const confirm = readConfirm(text);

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
