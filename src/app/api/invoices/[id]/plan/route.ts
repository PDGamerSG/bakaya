import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { invoiceDetail, setPlan } from "@/lib/repo";

export const dynamic = "force-dynamic";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Agree an instalment plan with the buyer: 1–6 instalments that add up to the
 * balance. A missed instalment counts as a broken promise and resumes the ladder.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { instalments } = await body(req, z.object({ instalments: z.array(z.object({ amount: z.number().positive(), date })).min(1).max(6) }));
  await setPlan(biz, params.id, instalments);
  return json(await invoiceDetail(biz, params.id));
});
