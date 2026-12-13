import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { portalRemittance } from "@/lib/portal";
import { PortalRemittanceBody } from "@/lib/schemas";

export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "portal-remittance", 20);
  const { invoice_id, ...advice } = await body(req, PortalRemittanceBody);
  return json(await portalRemittance(params.token, invoice_id, advice));
});
