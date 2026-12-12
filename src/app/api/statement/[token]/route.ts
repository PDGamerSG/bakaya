import { z } from "zod";
import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { publicStatement, respondToStatement } from "@/lib/statements";

export const dynamic = "force-dynamic";

/** Buyer-facing statement of account (the token is the capability). */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "statement-view", 60);
  return json(await publicStatement(params.token));
});

/** Buyer confirms the balance, or disputes it with a note. One response per statement. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "statement-respond", 10);
  const input = await body(
    req,
    z.object({ action: z.enum(["confirm", "dispute"]), name: z.string().min(2).max(120), note: z.string().max(1000).nullish() }),
  );
  return json(await respondToStatement(params.token, input));
});
