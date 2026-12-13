import { body, json, route } from "@/lib/api";
import { businessToday, invoiceDetail, recordPayment } from "@/lib/repo";
import { PaidBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Owner records a payment received outside the link (cash, NEFT), optionally with TDS the buyer deducted. Omit amount for the full balance; a smaller amount is a part payment. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { amount, tds } = await body(req, PaidBody);
  const today = businessToday(biz);
  // TDS the buyer deducted settles that part of the invoice like cash: record it first,
  // then the money received (empty amount = the rest of the balance).
  if (tds) await recordPayment(biz.id, params.id, tds.amount, "owner", today, "tds", tds.kind);
  await recordPayment(biz.id, params.id, amount ?? null, "owner", today, "recorded_by_owner");
  return json(await invoiceDetail(biz, params.id));
});
