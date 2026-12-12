import { body, json, rateLimit, route } from "@/lib/api";
import { checkExtraction, extractInvoice } from "@/lib/agent";
import { statutoryDueDate } from "@/lib/legal";
import { audit, businessToday, listBuyers } from "@/lib/repo";
import { addDays } from "@/lib/legal";
import { secondOpinion } from "@/lib/featherless";
import { extractByRules } from "@/lib/extract-rules";
import { ExtractBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Transcript to a draft invoice. Nothing is saved: the owner reviews the draft
 * and then calls POST /api/invoices. Arithmetic and date rules run in code.
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "extract", 30);
  const input = await body(req, ExtractBody);
  const today = businessToday(biz);
  const buyers = await listBuyers(biz.id);
  const args = { transcript: input.transcript, language: input.language ?? null, today, buyers: buyers.map((b) => ({ id: b.id, name: b.name })), defaultGst: biz.gstin ? 5 : 0 };
  // No model key, or the model is down: fall back to simple rules so intake still works.
  const fromModel = await extractInvoice({ businessId: biz.id }, args);
  const extractor = fromModel?.extractor ?? "rules";
  const x = fromModel ?? extractByRules(args);
  const checks = checkExtraction(x);
  if (extractor === "rules") checks.issues.unshift("Read by simple rules because the AI model is not available. Check every field.");
  const LABEL: Record<string, string> = { gst_rate: "GST rate (not said, so your default applies)", delivery_date: "delivery date", agreed_credit_days: "credit period" };
  if (fromModel?.adjusted.length) checks.issues.push(`Corrected by code from what you said: ${fromModel.adjusted.map((f) => LABEL[f] ?? f).join(", ")}.`);
  const matched = x.buyer_match_id ? buyers.find((b) => b.id === x.buyer_match_id) ?? null : null;
  const acceptance = x.delivery_date ?? today;
  const agreed = x.agreed_due_date ?? (x.agreed_credit_days ? addDays(acceptance, x.agreed_credit_days) : null);
  const due = statutoryDueDate(acceptance, agreed);
  const gst = biz.gstin ? (x.gst_rate ?? 5) : 0;
  const second = await secondOpinion({ businessId: biz.id }, input.transcript, today, x);
  await audit(biz.id, null, "agent", "voice_note.extracted", { items: checks.items.length, issues: checks.issues.length, extractor });
  return json({
    extracted: x,
    extractor,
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
