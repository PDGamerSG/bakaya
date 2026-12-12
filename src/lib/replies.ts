import { settlement } from "./legal";
import "server-only";
import { callTurn, callTurnByRules } from "./agent";
import { q } from "./db";
import { audit, businessToday, getBuyer, getInvoice, HttpError, type Business } from "./repo";
import { normLang } from "./templates";
import { appUrl, id, inr, payLink } from "./util";
export { isStartWord, isStopWord } from "./keywords";
import { isStopWord } from "./keywords";
import { openDispute } from "./disputes";
import { acceptIfAgreed, proposeIfNeeded } from "./negotiation";

/**
 * A buyer's reply on one invoice, from the simulator or real WhatsApp. The agent
 * classifies it: STOP halts the ladder and withdraws consent, a date becomes a
 * promise to pay, a dispute pauses and flags for the owner, a document request
 * is answered from the database. Buyer text is untrusted data.
 */
export async function handleBuyerReply(biz: Business, invoiceId: string, text: string, channel: "simulator" | "whatsapp" = "simulator", classifier: "auto" | "rules" = "auto") {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const today = businessToday(biz);
  const messageId = id("msg");
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,language,body,sent_on) VALUES ($1,$2,$3,'in','whatsapp',$4,$5,$6)`, [messageId, biz.id, inv.id, buyer.language, text, today]);

  const account = settlement(inv, today);
  const isStop = isStopWord(text);
  // A short "yes" to an open instalment proposal becomes the plan.
  const agreed = isStop ? null : await acceptIfAgreed(biz, inv, text, normLang(buyer.language), channel);
  if (agreed) {
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp','auto_reply',$4,$5,$6)`, [id("msg"), biz.id, inv.id, buyer.language, agreed.reply, agreed.english]);
    await audit(biz.id, inv.id, "buyer", "reply.received", { message_id: messageId, channel, intent: "plan_agreed" });
    return { invoice_id: inv.id, intent: "plan_agreed", classification: null, sent_document: null };
  }
  const turn = isStop
    ? null
    : classifier === "rules" ? callTurnByRules({ utterance: text, today, lang: normLang(buyer.language) })
    : await callTurn(
        { businessId: biz.id, invoiceId: inv.id },
        {
          lang: normLang(buyer.language),
          today,
          buyer: buyer.contact_name || buyer.name,
          supplier: biz.name,
          number: inv.number,
          balance: account.remaining_principal,
          dueDate: inv.due_date,
          daysOverdue: account.interest.daysOverdue,
          interest: account.interest_so_far,
          history: [],
          utterance: text,
        },
      );
  const intent = isStop ? "stop" : turn!.intent;
  if (intent === "stop") {
    await q(`UPDATE invoices SET status = 'stopped' WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [inv.id, biz.id]);
    await q(`UPDATE buyers SET whatsapp_opt_in_at = NULL, whatsapp_opt_in_source = 'withdrawn: STOP' WHERE id = $1 AND business_id = $2`, [buyer.id, biz.id]);
    await q(`UPDATE ladder_steps SET status = 'skipped' WHERE invoice_id = $1 AND business_id = $2 AND status = 'pending' AND stage IN ('pre_due_reminder','due_day_reminder','firm_reminder','voice_call')`, [inv.id, biz.id]);
  } else if (intent === "promise_to_pay" && turn?.promise_date) {
    await q(`UPDATE invoices SET status = 'promised', promise_date = $3 WHERE id = $1 AND business_id = $2 AND status <> 'paid'`, [inv.id, biz.id, turn.promise_date]);
  } else if (intent === "dispute") {
    await openDispute(biz, inv.id, { reason: turn?.dispute_reason ?? text, channel });
  } else if (intent === "already_paid") {
    // Never trust a claim of payment: flag it for the owner to check the bank.
    await audit(biz.id, inv.id, "agent", "payment.claimed_by_buyer", { needs_owner_check: true });
  } else if (intent === "partial_payment") {
    await audit(biz.id, inv.id, "agent", "partial_payment.offered", { amount: turn?.promise_amount ?? null, date: turn?.promise_date ?? null });
  }

  // Document requests are answered from the database, never by the model.
  let sentDocument: string | null = null;
  let ownerFollowup = false;
  if (turn?.intent === "document_request" || turn?.document_requested) {
    const doc = turn.document_requested ?? "invoice_copy";
    const answers: Record<string, string> = {
      invoice_copy: `Invoice ${inv.number} (balance ₹${inr(account.remaining_principal)}): ${appUrl()}/api/pay/${inv.pay_token}/invoice. Pay: ${payLink(inv.pay_token)}`,
      gstin: `${biz.name} GSTIN: ${biz.gstin ?? "not registered (bill of supply)"}; Udyam: ${biz.udyam_no ?? "-"}`,
      bank_details: `UPI: ${biz.upi_id ?? "-"}. Pay link: ${payLink(inv.pay_token)}`,
      statement: `Statement of account will follow from ${biz.name}.`,
      delivery_proof: `${biz.name} will share the delivery challan for invoice ${inv.number}.`,
      other: `${biz.name} will get back to you.`,
    };
    sentDocument = answers[doc] ?? answers.other;
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body) VALUES ($1,$2,$3,'out','whatsapp','document',$4,$5)`, [id("msg"), biz.id, inv.id, buyer.language, sentDocument]);
    ownerFollowup = ["statement", "delivery_proof", "other"].includes(doc);
    await audit(biz.id, inv.id, "agent", "document.sent", { document: doc, owner_followup: ownerFollowup });
  }
  const offer = turn ? await proposeIfNeeded(biz, inv, turn, normLang(buyer.language), channel) : null;
  if (turn && offer) {
    turn.reply = `${turn.reply} ${offer.text}`;
    turn.reply_english = `${turn.reply_english} ${offer.english}`;
  }
  if (turn && intent !== "stop") {
    await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp','auto_reply',$4,$5,$6)`, [id("msg"), biz.id, inv.id, buyer.language, turn.reply, turn.reply_english]);
  }
  await audit(biz.id, inv.id, "buyer", "reply.received", { message_id: messageId, channel, intent, owner_followup: ownerFollowup, promise_date: turn?.promise_date ?? null, dispute_reason: turn?.dispute_reason ?? null });
  return { invoice_id: inv.id, intent, classification: turn, sent_document: sentDocument };
}
