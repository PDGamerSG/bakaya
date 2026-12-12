import "server-only";
import { validateRows, parseCsv, type ImportRow } from "./csv-import";
import { q } from "./db";
import { daysBetween, interestWithPayments, statutoryDueDate } from "./legal";
import { audit, businessToday, createBuyer, createInvoice, listBuyers, recordPayment, tickAll, type Business } from "./repo";

const MAX_ROWS = 500;

type Planned = ImportRow & { buyer_id: string | null; buyer_status: "existing" | "new"; duplicate: boolean; due_date: string; total: number; balance: number; days_overdue: number; interest: number };

async function plan(biz: Business, csv: string) {
  const today = businessToday(biz);
  const parsed = parseCsv(csv);
  if (parsed.length - 1 > MAX_ROWS) return { today, planned: [] as Planned[], errors: [{ line: 1, errors: [`At most ${MAX_ROWS} invoices per import`] }], columns: [] as string[] };
  const { rows, errors, columns } = validateRows(parsed, today);
  const buyers = await listBuyers(biz.id);
  const existingNumbers = new Set((await q<{ number: string }>(`SELECT number FROM invoices WHERE business_id = $1`, [biz.id])).map((r) => r.number.toLowerCase()));
  const seen = new Set<string>();
  const planned: Planned[] = rows.map((r) => {
    const match = (r.gstin && buyers.find((b) => b.gstin === r.gstin)) || buyers.find((b) => b.name.trim().toLowerCase() === r.buyer.trim().toLowerCase());
    const key = r.number?.toLowerCase() ?? null;
    const duplicate = Boolean(key && (existingNumbers.has(key) || seen.has(key)));
    if (key) seen.add(key);
    const { dueDate } = statutoryDueDate(r.acceptance_date, r.agreed_due_date);
    const total = biz.gstin ? Math.round(r.taxable * (1 + r.gst_rate / 100) * 100) / 100 : r.taxable;
    const payments = r.paid > 0 ? [{ amount: r.paid, date: dueDate, method: "imported" }] : [];
    const interest = interestWithPayments(total, dueDate, today, payments);
    return {
      ...r,
      buyer_id: match?.id ?? null,
      buyer_status: match ? "existing" : "new",
      duplicate,
      due_date: dueDate,
      total,
      balance: Math.max(0, Math.round((total - r.paid) * 100) / 100),
      days_overdue: Math.max(0, daysBetween(dueDate, today)),
      interest: interest.interest,
    };
  });
  return { today, planned, errors, columns };
}

function summary(planned: Planned[]) {
  const live = planned.filter((p) => !p.duplicate && p.balance > 0);
  return {
    invoices: live.length,
    duplicates: planned.filter((p) => p.duplicate).length,
    fully_paid_skipped: planned.filter((p) => !p.duplicate && p.balance <= 0).length,
    new_buyers: new Set(live.filter((p) => p.buyer_status === "new").map((p) => p.buyer.toLowerCase())).size,
    outstanding: Math.round(live.reduce((s, p) => s + p.balance, 0) * 100) / 100,
    overdue: Math.round(live.filter((p) => p.days_overdue > 0).reduce((s, p) => s + p.balance, 0) * 100) / 100,
    interest_accrued: Math.round(live.reduce((s, p) => s + p.interest, 0) * 100) / 100,
  };
}

/** Dry run: what the import would create, with due dates and interest, and every row error. */
export async function previewImport(biz: Business, csv: string) {
  const { today, planned, errors, columns } = await plan(biz, csv);
  return { as_of: today, columns, summary: summary(planned), rows: planned, errors };
}

/**
 * Creates the buyers and invoices. Fully paid rows and invoice numbers already
 * on file are skipped, so running the same file twice is safe. Amounts already
 * received are recorded on the due date (no interest on them). Ends with one
 * ladder run so each buyer gets at most one message.
 */
export async function runImport(biz: Business, csv: string) {
  const { today, planned, errors } = await plan(biz, csv);
  if (errors.length) return { imported: 0, as_of: today, summary: summary(planned), errors, ran: {} };
  const newBuyers = new Map<string, string>();
  let imported = 0;
  for (const p of planned) {
    if (p.duplicate || p.balance <= 0) continue;
    let buyerId = p.buyer_id ?? newBuyers.get(p.buyer.toLowerCase()) ?? null;
    if (!buyerId) {
      buyerId = (await createBuyer(biz.id, { name: p.buyer, phone: p.phone, gstin: p.gstin, language: p.language })).id;
      newBuyers.set(p.buyer.toLowerCase(), buyerId);
    }
    const invId = await createInvoice(biz, {
      buyer_id: buyerId,
      items: [{ description: p.description, qty: 1, unit: "lot", rate: p.taxable }],
      gst_rate: p.gst_rate,
      acceptance_date: p.acceptance_date,
      agreed_due_date: p.agreed_due_date,
      source: "import",
      imported: { number: p.number, invoice_date: p.invoice_date },
    });
    if (p.paid > 0) await recordPayment(biz.id, invId, p.paid, "owner", p.due_date, "imported", `import line ${p.line}`);
    imported++;
  }
  await audit(biz.id, null, "owner", "invoices.imported", { imported, new_buyers: newBuyers.size, skipped: planned.length - imported });
  const ran = await tickAll(biz);
  return { imported, as_of: today, summary: summary(planned), errors: [], ran };
}
