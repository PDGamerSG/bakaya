import { json, rateLimit, route } from "@/lib/api";
import { callStatus } from "@/lib/calls";
import type { VoiceProvider } from "@/lib/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Polled during a live call. Returns the agent's thank-you once, when the invoice is paid mid-call. */
export const GET = route<{ id: string; callId: string }>(async (req, { biz, params }) => {
  rateLimit(req, "call-status", 120);
  const provider = (req.nextUrl.searchParams.get("provider") === "gnani" ? "gnani" : "sarvam") as VoiceProvider;
  return json(await callStatus(biz, params.id, params.callId, provider));
});
