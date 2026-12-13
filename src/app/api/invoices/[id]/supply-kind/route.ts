import { body, json, route } from "@/lib/api";
import { q } from "@/lib/db";
import { audit, getInvoice, HttpError } from "@/lib/repo";
import { SupplyKindBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Goods, services or works contract. A works contract is flagged in the ODR checks. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { kind } = await body(req, SupplyKindBody);
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  await q(`UPDATE invoices SET supply_kind = $3 WHERE business_id = $1 AND id = $2`, [biz.id, params.id, kind]);
  await audit(biz.id, params.id, "owner", "invoice.supply_kind", { from: inv.supply_kind ?? null, to: kind });
  return json({ ok: true, supply_kind: kind });
});
