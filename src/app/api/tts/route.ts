import { body, json, rateLimit, route } from "@/lib/api";
import { one } from "@/lib/db";
import { getInvoice, HttpError } from "@/lib/repo";
import { textToSpeech } from "@/lib/voice";
import { TtsBody } from "@/lib/schemas";
import { isReminder, previewReminder } from "@/lib/voice-consent";
import { cloneEnabled, CloneAccessError, gnaniEnabled } from "@/lib/gnani";
import { normLang } from "@/lib/templates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Free text uses the standard voice. Only saved reminders and the fixed preview can use a clone. */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "tts", 40);
  const input = await body(req, TtsBody);
  const invoiceId = input.invoice_id ?? null;
  if (invoiceId !== null && !(await getInvoice(biz.id, invoiceId))) throw new HttpError(404, "Invoice not found");
  let useClone = false;
  if (invoiceId && input.use_clone !== false) {
    const message = await one<{ stage: string | null }>(
      `SELECT stage FROM messages WHERE business_id = $1 AND invoice_id = $2 AND direction = 'out'
       AND language = $3 AND left(body, 1500) = $4 LIMIT 1`, [biz.id, invoiceId, input.language, input.text],
    );
    useClone = isReminder(message?.stage ?? null);
  } else if (input.use_clone) {
    const lang = normLang(input.language);
    useClone = input.language === lang && input.text === previewReminder[lang];
  }
  if (input.use_clone && !useClone) throw new HttpError(400, "Your voice can only read saved reminders or the settings preview.");
  const out = await textToSpeech({ feature: "tts", businessId: biz.id, invoiceId }, input.text, input.language, { provider: input.provider, useClone });
  if (input.use_clone && !invoiceId && gnaniEnabled() && !cloneEnabled()) throw new HttpError(403, new CloneAccessError().message);
  if (!out) throw new HttpError(503, "Text-to-speech is unavailable");
  return json(out);
});
