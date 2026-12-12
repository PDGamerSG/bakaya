import { json, route } from "@/lib/api";
import { finishCall } from "@/lib/calls";

export const dynamic = "force-dynamic";

/** Hang up. Marks the ladder's voice_call step done and logs the outcome. */
export const POST = route<{ id: string; callId: string }>(async (_req, { biz, params }) => json({ call: await finishCall(biz, params.id, params.callId) }));
