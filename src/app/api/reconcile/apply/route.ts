import { body, json, rateLimit, route } from "@/lib/api";
import { q } from "@/lib/db";
import { audit, HttpError, recordPayment } from "@/lib/repo";
import { ReconcileApplyBody } from "@/lib/schemas";

export const maxDuration = 300;

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "reconcile-apply", 20);
  const { matches } = await body(req, ReconcileApplyBody);
  // Validate the entire batch's ownership before making the first change.
  const ids = [...new Set(matches.map((m) => m.invoice_id))];
  const owned = await q("SELECT id FROM invoices WHERE business_id = $1 AND id = ANY($2::text[])", [biz.id, ids]);
  if (owned.length !== ids.length) throw new HttpError(404, "Invoice not found");

  let applied = 0;
  const skipped: { invoice_id: string; reason: string }[] = [];
  // Statements can be newest first. Record the final payment on the later date.
  matches.sort((a, b) => a.date.localeCompare(b.date));
  for (const { invoice_id, amount, date, reference, tds } of matches) {
    try {
      await recordPayment(biz.id, invoice_id, amount, "owner", date, "bank", reference);
      if (tds) await recordPayment(biz.id, invoice_id, tds.amount, "owner", date, "tds", tds.kind);
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 409)) throw err;
      skipped.push({ invoice_id, reason: err.message });
      continue;
    }
    await audit(biz.id, invoice_id, "owner", "payment.reconciled", { amount, date, reference });
    applied++;
  }
  return json({ applied, skipped });
});
