import { buyerThread } from "@/lib/activity-repo";
import { json, route } from "@/lib/api";
import { getBuyer, HttpError } from "@/lib/repo";

export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  const buyer = await getBuyer(biz.id, params.id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  return json(await buyerThread(biz.id, buyer.id));
});
