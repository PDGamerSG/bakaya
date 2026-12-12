import { z } from "zod";
import { body, json, rateLimit, route } from "@/lib/api";
import { HttpError } from "@/lib/repo";
import { textToSpeech } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Speak any text (e.g. a reminder) in one of the supported languages. Returns base64 WAV. */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "tts", 40);
  const input = await body(
    req,
    z.object({
      text: z.string().min(1).max(1500),
      language: z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]),
      provider: z.enum(["sarvam", "gnani"]).default("sarvam"),
      invoice_id: z.string().nullish(),
    }),
  );
  const out = await textToSpeech({ feature: "tts", businessId: biz.id, invoiceId: input.invoice_id ?? null }, input.text, input.language, { provider: input.provider });
  if (!out) throw new HttpError(503, "Text-to-speech is unavailable");
  return json(out);
});
