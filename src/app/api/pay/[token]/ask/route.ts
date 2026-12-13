import type { NextRequest } from "next/server";
import { audioFromForm, json, publicRoute, rateLimit } from "@/lib/api";
import { askAnswer } from "@/lib/buyer-ask-rules";
import { one } from "@/lib/db";
import { payView } from "@/lib/pay-page";
import { audit, HttpError } from "@/lib/repo";
import { speechToText, textToSpeech } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function question(req: NextRequest, ctx: { feature: string; businessId: string }, language: string) {
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const { audio } = await audioFromForm(req);
    if (!audio) throw new HttpError(400, "Missing audio file (field 'audio')");
    const stt = await speechToText(ctx, audio, { language });
    return { text: stt.transcript.trim(), via: "voice" as const };
  }
  const raw = (await req.json().catch(() => ({}))) as { text?: unknown };
  return { text: typeof raw.text === "string" ? raw.text.trim().slice(0, 300) : "", via: "text" as const };
}

/**
 * A buyer asks about this bill by voice or text: "kitna baaki hai?", "byaj
 * kitna?". Rules pick the topic and code fills every figure from the page's
 * own public numbers; the answer is spoken back in the buyer's language.
 */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay-ask", 10);
  const view = await payView(params.token);
  const owner = await one<{ business_id: string; id: string }>(`SELECT business_id, id FROM invoices WHERE pay_token = $1`, [params.token]);
  if (!owner) throw new HttpError(404, "Not found");
  const inv = view.invoice;
  const ctx = { feature: "pay.ask", businessId: owner.business_id, invoiceId: owner.id };
  const q = await question(req, ctx, inv.language);
  if (q.text.length < 2) throw new HttpError(400, "Ask a question about this bill");
  const { topic, answer, language } = askAnswer(q.text, {
    number: inv.number, supplier: inv.supplier, status: inv.status, balance: inv.balance, total_due_now: inv.total_due_now,
    interest_so_far: inv.interest_so_far, amount_paid: inv.amount_paid, due_date: inv.due_date, upi_id: inv.upi_id,
    early_discount: inv.early_discount, dispute_open: inv.dispute?.status === "open",
  }, inv.language);
  const audio = await textToSpeech(ctx, answer, language).catch(() => null);
  await audit(owner.business_id, owner.id, "buyer", "pay.question_answered", { topic, via: q.via, chars: q.text.length });
  return json({ question: q.text, topic, answer, language, audio: audio ? { audioBase64: audio.audioBase64, mime: audio.mime } : null });
});
