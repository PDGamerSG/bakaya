import "server-only";
import { q } from "./db";
import { settlement } from "./legal";
import { audit, businessToday, createInvoice, getInvoice, HttpError, recordPayment, type Business } from "./repo";
import { retentionCheck, retentionNumber, type Retention } from "./retention-rules";

/**
 * Split the retained share off an invoice. The original is credited with a
 * "retention_held" entry (no interest, not cash) and a release invoice for the
 * same amount is created, due on the contract's release date. The ladder then
 * chases each part only when it is actually due.
 */
export async function holdRetention(biz: Business, invoiceId: string, input: { percent: number; release_on: string; note?: string | null }) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") throw new HttpError(409, "This invoice is already paid");
  const today = businessToday(biz);
  const { remaining_principal: balance } = settlement(inv, today);
  const check = retentionCheck({ total: inv.total, balance, percent: input.percent, release_on: input.release_on, invoice_date: inv.invoice_date, today, doc_type: inv.doc_type, existing: inv.retention });
  if (!check.ok) throw new HttpError(409, check.error);
  const amount = check.amount;
  const releaseNumber = retentionNumber(inv.number);
  const releaseId = await createInvoice(biz, {
    buyer_id: inv.buyer_id,
    items: [{ description: `Retention money held on invoice ${inv.number} (${input.percent}%), due for release`, qty: 1, unit: "lot", rate: amount }],
    gst_rate: 0,
    acceptance_date: input.release_on,
    agreed_due_date: input.release_on,
    source: "retention",
    imported: { number: releaseNumber, invoice_date: inv.invoice_date },
  });
  const release: Retention = { role: "release", percent: input.percent, amount, release_on: input.release_on, parent_invoice_id: inv.id, parent_number: inv.number };
  await q(`UPDATE invoices SET doc_type = 'retention', retention = $3 WHERE business_id = $1 AND id = $2`, [biz.id, releaseId, JSON.stringify(release)]);
  await recordPayment(biz.id, inv.id, amount, "owner", inv.due_date, "retention_held", `RET/${inv.number}`);
  const held: Retention = { role: "held", percent: input.percent, amount, release_on: input.release_on, release_invoice_id: releaseId, release_number: releaseNumber, held_on: today, note: input.note ?? null };
  await q(`UPDATE invoices SET retention = $3 WHERE business_id = $1 AND id = $2`, [biz.id, inv.id, JSON.stringify(held)]);
  await audit(biz.id, inv.id, "owner", "retention.held", { amount, percent: input.percent, release_on: input.release_on, release_number: releaseNumber, text: `₹${amount.toLocaleString("en-IN")} moved to ${releaseNumber}` });
  return { amount, release_invoice_id: releaseId, release_number: releaseNumber };
}
