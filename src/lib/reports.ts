import { addDays, isCredit, round2, type Payment } from "./legal";

/**
 * Collection reports from the ledger: what was invoiced and collected each
 * month, receivables at month end, DSO, the Collection Effectiveness Index and
 * on-time share. Pure arithmetic over invoices and their payments; no model.
 */

export type ReportInvoice = {
  id: string;
  buyer_id: string;
  buyer_name: string;
  invoice_date: string;
  due_date: string;
  total: number;
  status: string;
  paid_at?: string | null;
  paid_amount?: number | null;
  payments?: Payment[] | null;
  doc_type?: string;
  interest_settled?: { received: number; waived: number; on: string } | null;
};

export type MonthRow = {
  month: string; // yyyy-mm
  label: string; // "Sep 26"
  invoiced: number;
  collected: number;
  credited: number;
  receivables_end: number;
  overdue_end: number;
  dso: number | null;
  cei: number | null;
  on_time_pct: number | null;
  settled: number;
  partial: boolean;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function entries(inv: ReportInvoice): Payment[] {
  const list = inv.payments ?? [];
  // Invoices settled before the payment ledger existed carry only paid_at/paid_amount.
  if (!list.length && inv.status === "paid") return [{ amount: Number(inv.paid_amount ?? inv.total), date: inv.paid_at ?? inv.due_date }];
  return list;
}

/** Principal still owed on `date` (0 before the invoice exists). */
export function outstandingAt(inv: ReportInvoice, date: string): number {
  if (inv.invoice_date > date) return 0;
  const paid = entries(inv)
    .filter((p) => p.date <= date || p.method === "credit_note" || p.method === "retention_held" || p.method === "imported")
    .reduce((s, p) => s + Number(p.amount), 0);
  return Math.max(0, round2(Number(inv.total) - paid));
}

/** Date the invoice was fully settled, or null. */
export function settledOn(inv: ReportInvoice): string | null {
  let paid = 0;
  const sorted = [...entries(inv)].sort((a, b) => a.date.localeCompare(b.date));
  for (const p of sorted) {
    paid += Number(p.amount);
    if (paid >= Number(inv.total) - 0.5) return p.date;
  }
  return null;
}

function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function monthsBack(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  const out: string[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export function collectionReport(invoices: ReportInvoice[], today: string, months = 12) {
  const keys = monthsBack(today, months);
  const ar = (date: string) => invoices.reduce((s, inv) => s + outstandingAt(inv, date), 0);
  const notYetDue = (date: string) => invoices.filter((i) => i.due_date > date).reduce((s, inv) => s + outstandingAt(inv, date), 0);

  const rows: MonthRow[] = keys.map((month) => {
    const start = `${month}-01`;
    const endFull = monthEnd(month);
    const end = endFull > today ? today : endFull;
    const opening = ar(addDays(start, -1));
    const invoiced = invoices.filter((i) => i.doc_type !== "retention" && i.invoice_date >= start && i.invoice_date <= end).reduce((s, i) => s + Number(i.total), 0);
    let collected = 0;
    let credited = 0;
    for (const inv of invoices) {
      for (const p of entries(inv)) {
        if (p.date < start || p.date > end || p.method === "imported" || p.method === "retention_held") continue;
        if (isCredit(p)) credited += Number(p.amount);
        else collected += Number(p.amount);
      }
    }
    const closing = ar(end);
    const overdue = invoices.filter((i) => i.due_date < end).reduce((s, inv) => s + outstandingAt(inv, end), 0);
    const sales90 = invoices.filter((i) => i.doc_type !== "retention" && i.invoice_date > addDays(end, -90) && i.invoice_date <= end).reduce((s, i) => s + Number(i.total), 0);
    // CEI = (opening + sales - closing) / (opening + sales - closing current) x 100
    const denom = opening + invoiced - notYetDue(end);
    const cei = denom > 0 ? Math.max(0, Math.min(100, ((opening + invoiced - closing) / denom) * 100)) : null;
    const settledHere = invoices
      .map((inv) => ({ inv, on: settledOn(inv) }))
      .filter((x) => x.on && x.on >= start && x.on <= end);
    const onTime = settledHere.filter((x) => (x.on as string) <= x.inv.due_date).length;
    const [y, m] = month.split("-").map(Number);
    return {
      month,
      label: `${MONTHS[m - 1]} ${String(y).slice(2)}${endFull > today ? " (to date)" : ""}`,
      invoiced: round2(invoiced),
      collected: round2(collected),
      credited: round2(credited),
      receivables_end: round2(closing),
      overdue_end: round2(overdue),
      dso: sales90 > 0 ? Math.round((closing / sales90) * 90) : null,
      cei: cei === null ? null : Math.round(cei),
      on_time_pct: settledHere.length ? Math.round((onTime / settledHere.length) * 100) : null,
      settled: settledHere.length,
      partial: endFull > today,
    };
  });

  // Concentration of today's open principal.
  const byBuyer = new Map<string, { buyer_id: string; name: string; open: number }>();
  for (const inv of invoices) {
    const open = outstandingAt(inv, today);
    if (open <= 0) continue;
    const cur = byBuyer.get(inv.buyer_id) ?? { buyer_id: inv.buyer_id, name: inv.buyer_name, open: 0 };
    cur.open = round2(cur.open + open);
    byBuyer.set(inv.buyer_id, cur);
  }
  const openTotal = round2([...byBuyer.values()].reduce((s, b) => s + b.open, 0));
  const top = [...byBuyer.values()].sort((a, b) => b.open - a.open).slice(0, 5).map((b) => ({ ...b, share_pct: openTotal ? Math.round((b.open / openTotal) * 100) : 0 }));

  const windowStart = `${keys[0]}-01`;
  const interestRecovered = round2(
    invoices.reduce((s, i) => s + (i.interest_settled && i.interest_settled.on >= windowStart ? Number(i.interest_settled.received || 0) : 0), 0),
  );
  const settledAll = rows.reduce((s, r) => s + r.settled, 0);
  const onTimeAll = rows.reduce((s, r) => s + (r.on_time_pct === null ? 0 : (r.on_time_pct / 100) * r.settled), 0);
  const last = rows[rows.length - 1];
  const first = rows.find((r) => r.dso !== null);

  return {
    today,
    months: rows,
    totals: {
      invoiced: round2(rows.reduce((s, r) => s + r.invoiced, 0)),
      collected: round2(rows.reduce((s, r) => s + r.collected, 0)),
      credited: round2(rows.reduce((s, r) => s + r.credited, 0)),
      open_now: openTotal,
      dso_now: last?.dso ?? null,
      dso_start: first?.dso ?? null,
      on_time_pct: settledAll ? Math.round((onTimeAll / settledAll) * 100) : null,
      interest_recovered: interestRecovered,
      top3_share_pct: top.slice(0, 3).reduce((s, b) => s + b.share_pct, 0),
    },
    top_buyers: top,
    notes: [
      "DSO = receivables at month end ÷ sales in the 90 days before × 90.",
      "Collection Effectiveness Index = (opening receivables + sales − closing receivables) ÷ (opening receivables + sales − closing receivables not yet due) × 100.",
      "Collected counts cash only; credit notes and early-payment discounts are shown separately.",
    ],
  };
}

export type CollectionReport = ReturnType<typeof collectionReport>;
