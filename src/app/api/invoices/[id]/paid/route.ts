import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { businessToday, invoiceDetail, recordPayment } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Owner records a payment received outside the link (cash, NEFT). Omit amount for the full balance; a smaller amount is a part payment. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { amount } = await body(req, z.object({ amount: z.number().positive().max(1e10).nullish() }));
  await recordPayment(biz.id, params.id, amount ?? null, "owner", businessToday(biz), "recorded_by_owner");
  return json(await invoiceDetail(biz, params.id));
});
