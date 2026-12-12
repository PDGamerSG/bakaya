import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { businessToday, invoiceDetail, markPaid } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Owner records a payment received outside the payment link (cash, NEFT). */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { amount } = await body(req, z.object({ amount: z.number().positive().max(1e10).nullish() }));
  await markPaid(biz.id, params.id, amount ?? null, "owner", businessToday(biz));
  return json(await invoiceDetail(biz, params.id));
});
