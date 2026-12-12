import { json, rateLimit, route } from "@/lib/api";
import { createStatement, statementsForBuyer } from "@/lib/statements";

export const dynamic = "force-dynamic";

/** Statements sent to this buyer, newest first, with any confirmation. */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => json({ statements: await statementsForBuyer(biz.id, params.id) }));

/** Create a statement of account and a public confirmation link for the buyer. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "statement", 20);
  return json(await createStatement(biz, params.id), 201);
});
