import { audioFromForm, json, rateLimit, route } from "@/lib/api";
import { callTurnFromBuyer } from "@/lib/calls";
import type { VoiceProvider } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

/**
 * One buyer turn. multipart/form-data: audio (the buyer speaking) or text
 * (typed fallback), provider optional. Returns what was heard, the intent, any
 * promise date, the agent's reply text and reply audio.
 */
export const POST = route<{ id: string; callId: string }>(async (req, { biz, params }) => {
  rateLimit(req, "call-turn", 60);
  const { audio, form } = await audioFromForm(req);
  const text = (form.get("text") as string | null)?.slice(0, 1000) ?? null;
  const provider = ((form.get("provider") as string | null) || "sarvam") as VoiceProvider;
  return json(await callTurnFromBuyer(biz, params.id, params.callId, { audio, text, provider }));
});
