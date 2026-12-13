import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { portalPromise } from "@/lib/portal";
import { PortalPromiseBody } from "@/lib/schemas";

export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "portal-promise", 10);
  const { invoice_ids, date } = await body(req, PortalPromiseBody);
  return json(await portalPromise(params.token, invoice_ids, date));
});
