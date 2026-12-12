import { body, json, route } from "@/lib/api";
import { portalLink, rotatePortalLink } from "@/lib/portal";
import { PortalLinkBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** The buyer's portal link (created on first use). */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => json(await portalLink(biz, params.id)));

/** `{ rotate: true }` replaces the link; the old one stops working. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const input = await body(req, PortalLinkBody);
  return json(input.rotate ? await rotatePortalLink(biz, params.id) : await portalLink(biz, params.id));
});
