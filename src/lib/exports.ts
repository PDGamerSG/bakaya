import "server-only";
import { cell } from "./csv-export";
import { q } from "./db";
import { gstr1, gstr1Csv, type Gstr1Invoice } from "./gstr1";
import { HttpError, listInvoices, type Business } from "./repo";
import { tallyXml, type TallyInvoice } from "./tally";

/** Accountant exports, shared by the owner's routes and the read-only CA link. */

export async function ledgerCsv(biz: Business) {
  const rows = await listInvoices(biz);
  const head = ["invoice", "buyer", "invoice_date", "acceptance_date", "due_date", "status", "total", "days_overdue", "statutory_interest", "total_due_now", "promise_date", "paid_at", "paid_amount", "ai_cost_usd"];
  const lines = rows.map((r) => [r.number, r.buyer_name, r.invoice_date, r.acceptance_date, r.due_date, r.status, r.total, r.days_overdue, r.interest_accrued, r.total_due_now, r.promise_date, r.paid_at, r.paid_amount, r.ai_cost_usd.toFixed(4)].map(cell).join(","));
  return [head.join(","), ...lines].join("\n") + "\n";
}

export async function tallyFor(biz: Business, from: string, to: string) {
  const invoices = await q<TallyInvoice>(
    `SELECT i.number, i.invoice_date, i.subtotal, i.gst_amount, i.total, i.payments, i.doc_type,
            b.name AS buyer_name, b.gstin AS buyer_gstin
       FROM invoices i JOIN buyers b ON b.id = i.buyer_id AND b.business_id = i.business_id
      WHERE i.business_id = $1 AND (i.invoice_date BETWEEN $2 AND $3 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(i.payments) p WHERE p->>'date' BETWEEN $2 AND $3
      ))
      ORDER BY i.invoice_date, i.number`,
    [biz.id, from, to],
  );
  return tallyXml(biz, invoices, from, to);
}

export async function gstr1For(biz: Business, period: string, format: "json" | "csv") {
  if (!biz.gstin) throw new HttpError(400, "A supplier GSTIN is required to prepare GSTR-1.");
  const invoices = await q<Gstr1Invoice>(
    `SELECT i.number, i.invoice_date, i.subtotal, i.gst_rate, i.gst_amount, i.total,
            b.gstin AS buyer_gstin, b.address AS buyer_address
       FROM invoices i JOIN buyers b ON b.business_id = i.business_id AND b.id = i.buyer_id
      WHERE i.business_id = $1 AND i.invoice_date LIKE $2 AND i.doc_type <> 'retention'
      ORDER BY i.invoice_date, i.number`,
    [biz.id, `${period}-%`],
  );
  const data = gstr1({ gstin: biz.gstin }, invoices, period);
  return format === "csv" ? gstr1Csv(data) : JSON.stringify(data);
}

export function download(body: string, type: string, filename: string) {
  return new Response(body, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
}
