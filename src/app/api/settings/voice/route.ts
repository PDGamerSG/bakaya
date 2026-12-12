import { audioFromForm, json, rateLimit, route } from "@/lib/api";
import { one, q } from "@/lib/db";
import { cloneEnabled, CloneAccessError, createEmbedding, gnaniEnabled } from "@/lib/gnani";
import { consentSeconds } from "@/lib/recording";
import { audit, HttpError } from "@/lib/repo";
import { DEMO_BUSINESSES, VoiceForm } from "@/lib/schemas";
import { normLang } from "@/lib/templates";
import { sarvamEnabled, speechToText } from "@/lib/voice";
import { consentSentence, matchesConsent } from "@/lib/voice-consent";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

// The two shared accounts can be opened by anyone. Never associate a visitor's
// voice with one of them. A private demo sandbox has its own signed session.
const shared = (id: string) => DEMO_BUSINESSES.some((demo) => demo === id);

export const GET = route(async (_req, { biz }) => {
  const row = await one<{ exists: boolean; language: string | null }>(
    "SELECT voice_clone IS NOT NULL AS exists, voice_clone->>'language' AS language FROM businesses WHERE id = $1", [biz.id],
  );
  return json({
    configured: gnaniEnabled(), enabled: cloneEnabled(), exists: !!row?.exists, shared: shared(biz.id), odia_stt: sarvamEnabled(),
    owner: biz.owner_name, language: normLang(row?.language ?? biz.language),
  });
});

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "voice-enrol", 5);
  if (!gnaniEnabled()) throw new HttpError(503, "Gnani voice cloning is not configured.");
  if (!cloneEnabled()) throw new HttpError(403, new CloneAccessError().message);
  if (shared(biz.id)) throw new HttpError(403, "Use a private demo to save your voice.");
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data")) throw new HttpError(400, "Send a recording and its language.");
  const { audio, form } = await audioFromForm(req, "audio_file");
  const { language } = VoiceForm.parse({ language: form.get("language") });
  if (!audio) throw new HttpError(400, "Missing audio_file.");
  const seconds = consentSeconds(await audio.arrayBuffer());
  if (seconds === null) throw new HttpError(400, "Record 5 to 30 seconds of mono PCM16 WAV audio.");
  if (language === "od-IN" && !sarvamEnabled()) throw new HttpError(503, "Odia consent needs Sarvam. You can record in another language.");

  const consent_text = consentSentence(biz.owner_name, language);
  const heard = await speechToText({ feature: "voice.consent", businessId: biz.id }, audio, {
    language, approxSeconds: seconds, terms: [biz.owner_name, "Bakaya"],
  });
  if (!matchesConsent(heard.transcript, consent_text)) {
    throw new HttpError(422, "We could not match the full consent sentence. Please read it again, including your name.");
  }
  const embedding = await createEmbedding(audio).catch((err) => {
    if (err instanceof CloneAccessError) throw new HttpError(403, err.message);
    throw new HttpError(502, "Gnani could not create your voice. Please try again.");
  });
  const metadata = { created_at: new Date().toISOString(), seconds, consent_text, language };
  await q("UPDATE businesses SET voice_clone = $2 WHERE id = $1", [biz.id, JSON.stringify({ embedding, ...metadata })]);
  await audit(biz.id, null, "owner", "voice.cloned", { language, seconds });
  return json({ exists: true, language }, 201);
});

export const DELETE = route(async (req, { biz }) => {
  rateLimit(req, "voice-delete", 10);
  const deleted = await q("UPDATE businesses SET voice_clone = NULL WHERE id = $1 AND voice_clone IS NOT NULL RETURNING id", [biz.id]);
  if (deleted.length) await audit(biz.id, null, "owner", "voice.deleted");
  return json({ exists: false });
});
