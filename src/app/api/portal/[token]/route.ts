import { json, publicRoute, rateLimit } from "@/lib/api";
import { portalView } from "@/lib/portal";

export const dynamic = "force-dynamic";

/** Buyer portal: every open invoice from this supplier in one place (the token is the capability). */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "portal-view", 60);
  return json(await portalView(params.token));
});
