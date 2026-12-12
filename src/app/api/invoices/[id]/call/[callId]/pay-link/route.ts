import { voiceProvider } from "@/lib/schemas";
import { json, rateLimit, route } from "@/lib/api";
import { sendPayLinkDuringCall } from "@/lib/calls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** During a live call: send the buyer the pay link and say so on the call. */
export const POST = route<{ id: string; callId: string }>(async (req, { biz, params }) => {
  rateLimit(req, "call-pay-link", 10);
  const provider = voiceProvider.safeParse(req.nextUrl.searchParams.get("provider")).data;
  return json(await sendPayLinkDuringCall(biz, params.id, params.callId, provider));
});
