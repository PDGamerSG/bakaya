import { z } from "zod";
import { body, json, rateLimit, route } from "@/lib/api";
import { checkExtraction, extractInvoice } from "@/lib/agent";
import { statutoryDueDate } from "@/lib/legal";
import { audit, businessToday, HttpError, listBuyers } from "@/lib/repo";
import { addDays } from "@/lib/legal";
import { secondOpinion } from "@/lib/featherless";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Transcript to a draft invoice. Nothing is saved: the owner reviews the draft
 * and then calls POST /api/invoices. Arithmetic and date rules run in code.
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "extract", 30);
  const input = await body(req, z.object({ transcript: z.string().min(3).max(4000), language: z.string().max(10).nullish() }));
  const today = businessToday(biz);
  const buyers = await listBuyers(biz.id);
  const x = await extractInvoice(
    { businessId: biz.id },
    { transcript: input.transcript, language: input.language ?? null, today, buyers: buyers.map((b) => ({ id: b.id, name: b.name })), defaultGst: biz.gstin ? 5 : 0 },
  );
  if (!x) throw new HttpError(503, "Extraction is unavailable right now. Fill the invoice by hand.");
  const checks = checkExtraction(x);
  const matched = x.buyer_match_id ? buyers.find((b) => b.id === x.buyer_match_id) ?? null : null;
  const acceptance = x.delivery_date ?? today;
  const agreed = x.agreed_due_date ?? (x.agreed_credit_days ? addDays(acceptance, x.agreed_credit_days) : null);
  const due = statutoryDueDate(acceptance, agreed);
  const gst = biz.gstin ? (x.gst_rate ?? 5) : 0;
  const second = await secondOpinion({ businessId: biz.id }, input.transcript, today, x);
  await audit(biz.id, null, "agent", "voice_note.extracted", { items: checks.items.length, issues: checks.issues.length });
  return json({
    extracted: x,
    draft: {
      buyer_id: matched?.id ?? null,
      new_buyer: matched ? null : { name: x.buyer_name, contact_name: x.buyer_contact_name, language: x.buyer_language },
      items: checks.items,
      gst_rate: gst,
      subtotal: checks.subtotal,
      gst_amount: Math.round(checks.subtotal * gst) / 100,
      total: Math.round(checks.subtotal * (100 + gst)) / 100,
      acceptance_date: acceptance,
      agreed_due_date: agreed,
      due_date: due.dueDate,
      due_rule: due.rule,
      doc_type: biz.gstin ? "tax_invoice" : "bill_of_supply",
    },
    issues: checks.issues,
    clarifying_question: x.clarifying_question,
    second_opinion: second,
  });
});
