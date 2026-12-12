import { body, json, rateLimit, route } from "@/lib/api";
import { HttpError } from "@/lib/repo";
import { textToSpeech } from "@/lib/voice";
import { TtsBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Speak any text (e.g. a reminder) in one of the supported languages. Returns base64 WAV. */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "tts", 40);
  const input = await body(req, TtsBody);
  const out = await textToSpeech({ feature: "tts", businessId: biz.id, invoiceId: input.invoice_id ?? null }, input.text, input.language, { provider: input.provider });
  if (!out) throw new HttpError(503, "Text-to-speech is unavailable");
  return json(out);
});
