import { rateLimit, route } from "@/lib/api";
import { listInvoices } from "@/lib/repo";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Quote every cell and neutralise spreadsheet formulas (CSV injection).
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};

/** Receivables ledger as CSV for the owner's accountant. */
export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export", 20);
  const rows = await listInvoices(biz);
  const head = ["invoice", "buyer", "invoice_date", "acceptance_date", "due_date", "status", "total", "days_overdue", "statutory_interest", "total_due_now", "promise_date", "paid_at", "paid_amount", "ai_cost_usd"];
  const lines = rows.map((r) => [r.number, r.buyer_name, r.invoice_date, r.acceptance_date, r.due_date, r.status, r.total, r.days_overdue, r.interest_accrued, r.total_due_now, r.promise_date, r.paid_at, r.paid_amount, r.ai_cost_usd.toFixed(4)].map(cell).join(","));
  return new Response([head.join(","), ...lines].join("\n") + "\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bakaya-receivables-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
});
