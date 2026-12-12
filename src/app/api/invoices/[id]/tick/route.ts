import { json, route } from "@/lib/api";
import { HttpError, invoiceDetail, tickInvoice } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Run this invoice's ladder steps that have come due, then return the full view. */
export const POST = route<{ id: string }>(async (_req, { biz, params }) => {
  const { ran } = await tickInvoice(biz, params.id);
  const d = await invoiceDetail(biz, params.id);
  if (!d) throw new HttpError(404, "Invoice not found");
  return json({ ran, ...d });
});
