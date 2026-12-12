import { voiceProvider } from "@/lib/schemas";
import { audioFromForm, json, rateLimit, route } from "@/lib/api";
import { audit, HttpError } from "@/lib/repo";
import { speechToText } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Owner's voice note to text. multipart/form-data:
 *   audio     the recording (webm/ogg/wav/mp3/m4a, up to 30 s)
 *   language  optional BCP-47 (od-IN, hi-IN, bn-IN, en-IN); omitted = auto-detect
 *   provider  optional "sarvam" | "gnani" (automatic when omitted)
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "stt", 30);
  const { audio, form } = await audioFromForm(req);
  if (!audio) throw new HttpError(400, "Missing audio file (field 'audio')");
  const language = (form.get("language") as string | null) || null;
  const provider = voiceProvider.safeParse(form.get("provider")).data;
  const stt = await speechToText({ feature: "intake.stt", businessId: biz.id }, audio, { language, provider });
  await audit(biz.id, null, "agent", "voice_note.transcribed", { language: stt.language, provider: stt.provider, chars: stt.transcript.length });
  return json(stt);
});
