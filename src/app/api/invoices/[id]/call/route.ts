import { z } from "zod";
import { body, json, rateLimit, route } from "@/lib/api";
import { startCall } from "@/lib/calls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Start the AI voice call. Returns the agent's opening line (it discloses that it
 * is automated) and its audio as base64 WAV. Body: { provider?: "sarvam" | "gnani" }.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "call", 20);
  const { provider } = await body(req, z.object({ provider: z.enum(["sarvam", "gnani"]).default("sarvam") }));
  return json(await startCall(biz, params.id, provider), 201);
});
