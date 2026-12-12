import { body, json, rateLimit, route } from "@/lib/api";
import { invoiceDetail } from "@/lib/repo";
import { OfferBody } from "@/lib/schemas";
import { makeOffer, withdrawOffer } from "@/lib/settlement";

export const dynamic = "force-dynamic";

/**
 * Owner sends a settlement offer from the bands in invoice detail
 * (`settlement.options`): `fast` = principal within 7 days, `middle` = principal
 * plus half the interest within 15 days. Or `{ action: "withdraw" }`.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "offer", 20);
  const input = await body(req, OfferBody);
  if ("action" in input) await withdrawOffer(biz, params.id);
  else await makeOffer(biz, params.id, input.option);
  return json(await invoiceDetail(biz, params.id));
});
