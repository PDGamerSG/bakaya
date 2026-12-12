import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { publicStatement, respondToStatement } from "@/lib/statements";
import { StatementResponseBody } from "@/lib/schemas";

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
    StatementResponseBody,
  );
  return json(await respondToStatement(params.token, input));
});
