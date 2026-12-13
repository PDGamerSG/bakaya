import { body, json, route } from "@/lib/api";
import { caLinkStatus, createCaLink, revokeCaLink } from "@/lib/ca-share";
import { CaLinkBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { biz }) => json(await caLinkStatus(biz)));

/** Create (or replace) and revoke the accountant's read-only link. */
export const POST = route(async (req, { biz }) => {
  const { action } = await body(req, CaLinkBody);
  return json(action === "create" ? await createCaLink(biz) : await revokeCaLink(biz));
});
