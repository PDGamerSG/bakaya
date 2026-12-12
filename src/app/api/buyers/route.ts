import { body, json, route } from "@/lib/api";
import { listBuyerProfiles } from "@/lib/buyer-workspace";
import { createBuyer } from "@/lib/repo";
import { BuyerBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { biz }) => json({ buyers: await listBuyerProfiles(biz) }));

export const POST = route(async (req, { biz }) => {
  const input = await body(req, BuyerBody);
  return json({ buyer: await createBuyer(biz.id, input) }, 201);
});
