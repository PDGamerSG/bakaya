import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { openDisputeByToken } from "@/lib/disputes";
import { BuyerDisputeBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Buyer raises a dispute from the pay page (category + reason). Pauses reminders until the supplier responds. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay-dispute", 5);
  const input = await body(req, BuyerDisputeBody);
  return json(await openDisputeByToken(params.token, input));
});
