import { body, json, route } from "@/lib/api";
import { invoiceDetail, setPlan } from "@/lib/repo";
import { PlanBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";


/**
 * Agree an instalment plan with the buyer: 1–6 instalments that add up to the
 * balance. A missed instalment counts as a broken promise and resumes the ladder.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { instalments } = await body(req, PlanBody);
  await setPlan(biz, params.id, instalments);
  return json(await invoiceDetail(biz, params.id));
});
