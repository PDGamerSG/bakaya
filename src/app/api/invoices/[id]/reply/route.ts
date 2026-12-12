import { body, json, rateLimit, route } from "@/lib/api";
import { invoiceDetail } from "@/lib/repo";
import { handleBuyerReply } from "@/lib/replies";
import { ReplyBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Simulated inbound WhatsApp reply from the buyer (real ones arrive at /api/webhooks/whatsapp). */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "reply", 30);
  const { text, classifier } = await body(req, ReplyBody);
  const r = await handleBuyerReply(biz, params.id, text, "simulator", classifier);
  return json({ intent: r.intent, classification: r.classification, sent_document: r.sent_document, invoice: (await invoiceDetail(biz, params.id))!.invoice });
});
