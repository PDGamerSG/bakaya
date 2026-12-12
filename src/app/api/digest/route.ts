import { voiceProvider } from "@/lib/schemas";
import { json, rateLimit, route } from "@/lib/api";
import { ownerDigest } from "@/lib/briefing";
import { textToSpeech } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Owner's spoken daily briefing in their language.
 * ?audio=1 adds TTS audio; ?provider=gnani picks the voice provider.
 */
export const GET = route(async (req, { biz }) => {
  rateLimit(req, "digest", 20);
  const d = await ownerDigest(biz);
  const wantAudio = req.nextUrl.searchParams.get("audio") === "1";
  const provider = voiceProvider.safeParse(req.nextUrl.searchParams.get("provider")).data;
  const audio = wantAudio ? await textToSpeech({ feature: "digest.tts", businessId: biz.id }, d.script, d.language, { provider }) : null;
  return json({ ...d, audio });
});
