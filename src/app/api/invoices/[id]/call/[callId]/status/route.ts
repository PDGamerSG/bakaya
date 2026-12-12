import { voiceProvider } from "@/lib/schemas";
import { json, rateLimit, route } from "@/lib/api";
import { callStatus } from "@/lib/calls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Polled during a live call. Returns the agent's thank-you once, when the invoice is paid mid-call. */
export const GET = route<{ id: string; callId: string }>(async (req, { biz, params }) => {
  rateLimit(req, "call-status", 120);
  const provider = voiceProvider.safeParse(req.nextUrl.searchParams.get("provider")).data;
  return json(await callStatus(biz, params.id, params.callId, provider));
});
