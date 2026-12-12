import { conversations } from "@/lib/activity-repo";
import { body, json, route } from "@/lib/api";
import { listBuyerProfiles } from "@/lib/buyer-workspace";
import { createBuyer } from "@/lib/repo";
import { BuyerBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (req, { biz }) => {
  if (req.nextUrl.searchParams.get("inbox") === "1") return json({ buyers: await conversations(biz.id) });
  return json({ buyers: await listBuyerProfiles(biz) });
});

export const POST = route(async (req, { biz }) => {
  const input = await body(req, BuyerBody);
  return json({ buyer: await createBuyer(biz.id, input) }, 201);
});
