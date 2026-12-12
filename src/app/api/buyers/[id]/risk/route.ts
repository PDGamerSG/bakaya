import { json, rateLimit, route } from "@/lib/api";
import { buyerRiskNote } from "@/lib/briefing";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Run a public-web risk check on a buyer (Claude web search) and store the note. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "risk", 6);
  return json(await buyerRiskNote(biz, params.id));
});
