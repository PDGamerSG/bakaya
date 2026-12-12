import { json, route } from "@/lib/api";
import { HttpError, invoiceDetail } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Full invoice view: ladder, messages, calls, letter, interest, eligibility, cost, audit. */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  const d = await invoiceDetail(biz, params.id);
  if (!d) throw new HttpError(404, "Invoice not found");
  return json(d);
});
