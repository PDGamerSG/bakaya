import { body, json, route } from "@/lib/api";
import { createBuyer, listBuyers } from "@/lib/repo";
import { BuyerBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { biz }) => json({ buyers: await listBuyers(biz.id) }));

export const POST = route(async (req, { biz }) => {
  const input = await body(req, BuyerBody);
  return json({ buyer: await createBuyer(biz.id, input) }, 201);
});
