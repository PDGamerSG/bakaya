import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { portalPay } from "@/lib/portal";
import { PortalPayBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Test-mode payment of the chosen invoices (or all payable ones) in full. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "portal-pay", 10);
  const input = await body(req, PortalPayBody);
  return json(await portalPay(params.token, input.invoices ?? null));
});
