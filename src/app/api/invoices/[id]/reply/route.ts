import { z } from "zod";
import { body, json, rateLimit, route } from "@/lib/api";
import { callTurn } from "@/lib/agent";
import { q } from "@/lib/db";
import { audit, businessToday, getBuyer, getInvoice, HttpError, invoiceDetail } from "@/lib/repo";
import { daysBetween, statutoryInterest, invoiceInterest } from "@/lib/legal";
import { normLang } from "@/lib/templates";
import { id, payLink } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Simulated inbound WhatsApp reply from the buyer. The agent classifies it:
 * STOP halts the ladder, a date becomes a promise to pay, a dispute pauses and
 * flags for the owner. Buyer text is untrusted data.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "reply", 30);
  const { text } = await body(req, z.object({ text: z.string().min(1).max(1000) }));
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const today = businessToday(biz);
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,language,body) VALUES ($1,$2,$3,'in','whatsapp',$4,$5)`, [id("msg"), biz.id, inv.id, buyer.language, text]);

  const isStop = /^\s*stop\s*$/i.test(text);
  const turn = isStop
    ? null
    : await callTurn(
        { businessId: biz.id, invoiceId: inv.id },
        {
          lang: normLang(buyer.language),
          today,
          buyer: buyer.contact_name || buyer.name,
          supplier: biz.name,
          number: inv.number,
          total: inv.total,
          dueDate: inv.due_date,
          daysOverdue: Math.max(0, daysBetween(inv.due_date, today)),
          interest: invoiceInterest(inv, today).interest,
          history: [],
          utterance: text,
        },
      );
  const intent = isStop ? "stop" : turn!.intent;
  if (intent === "stop") {
    await q(`UPDATE invoices SET status = 'stopped' WHERE id = $1 AND business_id = $2`, [inv.id, biz.id]);
    await q(`UPDATE buyers SET whatsapp_opt_in_at = NULL, whatsapp_opt_in_source = 'withdrawn: STOP' WHERE id = $1 AND business_id = $2`, [buyer.id, biz.id]);
    await q(`UPDATE ladder_steps SET status = 'skipped' WHERE invoice_id = $1 AND business_id = $2 AND status = 'pending' AND stage IN ('pre_due_reminder','due_day_reminder','firm_reminder','voice_call')`, [inv.id, biz.id]);
  } else if (intent === "promise_to_pay" && turn?.promise_date) {
    await q(`UPDATE invoices SET status = 'promised', promise_date = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, turn.promise_date]);
  } else if (intent === "dispute") {
    await q(`UPDATE invoices SET status = 'disputed' WHERE id = $1 AND business_id = $2`, [inv.id, biz.id]);
  } else if (intent === "already_paid") {
    // Never trust a claim of payment: flag it for the owner to check the bank.
    await audit(biz.id, inv.id, "agent", "payment.claimed_by_buyer", { needs_owner_check: true });
  } else if (intent === "partial_payment") {
    await audit(biz.id, inv.id, "agent", "partial_payment.offered", { amount: turn?.promise_amount ?? null, date: turn?.promise_date ?? null });
  }

  // Document requests are answered from the database, never by the model.
  let sentDocument: string | null = null;
  if (turn?.intent === "document_request" || turn?.document_requested) {
    const doc = turn.document_requested ?? "invoice_copy";
    const answers: Record<string, string> = {
      invoice_copy: `Invoice ${inv.number} (₹${inv.total.toLocaleString("en-IN")}): ${payLink(inv.pay_token)}`,
      gstin: `${biz.name} GSTIN: ${biz.gstin ?? "not registered (bill of supply)"}; Udyam: ${biz.udyam_no ?? "-"}`,
      bank_details: `UPI: ${biz.upi_id ?? "-"}. Pay link: ${payLink(inv.pay_token)}`,
      statement: `Statement of account will follow from ${biz.name}.`,
      delivery_proof: `${biz.name} will share the delivery challan for invoice ${inv.number}.`,
      other: `${biz.name} will get back to you.`,
    };
    sentDocument = answers[doc] ?? answers.other;
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body) VALUES ($1,$2,$3,'out','whatsapp','document',$4,$5)`, [id("msg"), biz.id, inv.id, buyer.language, sentDocument]);
    await audit(biz.id, inv.id, "agent", "document.sent", { document: doc, owner_followup: ["statement", "delivery_proof", "other"].includes(doc) });
  }
  if (turn && intent !== "stop") {
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp','auto_reply',$4,$5,$6)`, [id("msg"), biz.id, inv.id, buyer.language, turn.reply, turn.reply_english]);
  }
  await audit(biz.id, inv.id, "buyer", "reply.received", { intent, promise_date: turn?.promise_date ?? null, dispute_reason: turn?.dispute_reason ?? null });
  return json({ intent, classification: turn, sent_document: sentDocument, invoice: (await invoiceDetail(biz, inv.id))!.invoice });
});
