import { json, publicRoute, rateLimit } from "@/lib/api";
import { requestErasure } from "@/lib/privacy";

export const dynamic = "force-dynamic";

/** The buyer asks for erasure: automated contact stops and contact details are removed. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "erase", 5);
  return json(await requestErasure(params.token));
});
