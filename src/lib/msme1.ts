import { cell } from "./csv-export";
import { formIPeriod } from "./insights";
import { addDays, daysBetween, round2, splitPayments, statutoryDueDate, type Payment } from "./legal";
import { esc, shell } from "./print";

export function periodFor(date: string) {
  const { period: label, ends: end, filing_due: fileBy } = formIPeriod(date);
  const year = Number(end.slice(0, 4));
  const start = end.endsWith("09-30") ? `${year}-04-01` : `${year - 1}-10-01`;
  return { label, start, end, fileBy };
}

export function statementEnd(today: string, period?: string) {
  if (!period) return addDays(periodFor(today).start, -1);
  const [year, half] = period.split("-");
  return half === "H1" ? `${year}-09-30` : `${Number(year) + 1}-03-31`;
}

type Supplier = { name: string; udyam_no: string | null; today: string };
export type StatementInvoice = {
  buyer_id: string;
  number: string;
  invoice_date: string;
  acceptance_date: string;
  agreed_due_date: string | null;
  total: number;
  payments: Payment[];
  paid_at: string | null;
};

export function msme1Statement(business: Supplier, buyer: { id: string; name: string }, invoices: StatementInvoice[], asOf = statementEnd(business.today)) {
  const period = periodFor(asOf);
  const rows = [];
  for (const inv of invoices) {
    if (inv.buyer_id !== buyer.id || inv.invoice_date > period.end) continue;
    const day45 = addDays(inv.acceptance_date, 45);
    if (day45 >= period.end) continue;

    // A payment recorded after the cutoff must not erase a historical balance.
    const paidDate = inv.paid_at && inv.paid_at <= period.end ? inv.paid_at : null;
    if (paidDate && (paidDate < period.start || paidDate <= day45)) continue;
    const entries = inv.payments.filter((p) => p.date <= period.end);
    const { cash, credited } = splitPayments(entries);
    const amountDue = paidDate ? 0 : Math.max(0, round2(inv.total - cash - credited));
    const late = entries.filter((p) => p.date >= period.start && p.date > day45 && p.method !== "imported");
    // Older fully paid invoices can have a paid date but no payment history.
    const paidLate = paidDate && !inv.payments.length ? inv.total : splitPayments(late).cash;
    if (!amountDue && !paidLate) continue;
    rows.push({
      number: inv.number,
      invoiceDate: inv.invoice_date,
      acceptanceDate: inv.acceptance_date,
      amountDue,
      dueDate: statutoryDueDate(inv.acceptance_date, inv.agreed_due_date).dueDate,
      daysOutstanding: daysBetween(inv.acceptance_date, paidDate ?? period.end),
      paidDate,
      paidLate,
    });
  }
  const totalDue = round2(rows.reduce((sum, r) => sum + r.amountDue, 0));
  const totalPaidLate = round2(rows.reduce((sum, r) => sum + r.paidLate, 0));
  return { business, buyer, period, rows, totalDue, totalPaidLate };
}

type Statement = ReturnType<typeof msme1Statement>;

export function msme1Csv({ business, buyer, period, rows, totalDue, totalPaidLate }: Statement) {
  const context = [business.name, business.udyam_no, buyer.name, period.label, period.end, period.fileBy, business.today < period.end ? "Projection" : "Completed"];
  const lines = [
    ["invoice", "invoice_date", "acceptance_date", "amount_due", "due_date_s15", "days_outstanding", "paid_date", "paid_late", "supplier", "udyam", "buyer", "period", "period_end", "file_by", "period_status"],
    ...rows.map((r) => [r.number, r.invoiceDate, r.acceptanceDate, r.amountDue.toFixed(2), r.dueDate, r.daysOutstanding, r.paidDate, r.paidLate.toFixed(2), ...context]),
    ["Total", "", "", totalDue.toFixed(2), "", "", "", totalPaidLate.toFixed(2), ...context],
  ];
  return lines.map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function msme1Html({ business, buyer, period, rows, totalDue, totalPaidLate }: Statement) {
  const key = period.start.slice(0, 4) + (period.start.endsWith("04-01") ? "-H1" : "-H2");
  const body = `<div class="head"><div><h1>MSME-1 statement</h1>
<div>Supplier · ${esc(business.name)}</div>
${business.udyam_no ? `<div>Udyam · ${esc(business.udyam_no)}</div>` : ""}
<div>Buyer · ${esc(buyer.name)}</div></div>
<div><b>${esc(period.label)}</b><br>File by ${esc(period.fileBy)}
<div class="noprint"><a href="?period=${esc(key)}&amp;format=csv">Download CSV</a></div></div></div>
<p>Under the 2019 Order, specified companies file Form MSME-1 with the Registrar of Companies every half-year to report payments to micro and small suppliers. This statement lists invoices still unpaid more than 45 days after acceptance and payments received after day 45 during this period.</p>
<div class="terms">Only companies that meet the Order's conditions file MSME-1; check with your company secretary.</div>
${business.today < period.end ? `<div class="box"><b>Projection.</b> This period has not ended. Figures assume no further payments after ${esc(business.today)}.</div>` : ""}
<h2>From ${esc(period.start)} to ${esc(period.end)}</h2>
<table class="small"><thead><tr><th>Invoice</th><th>Invoice date</th><th>Accepted</th><th>Amount due</th><th>Due date (s.15)</th><th>Days outstanding</th><th>Paid in full</th><th>Paid late</th></tr></thead>
<tbody>${rows.map((r) => `<tr>
<td style="overflow-wrap:anywhere">${esc(r.number)}</td>
<td>${esc(r.invoiceDate)}</td><td>${esc(r.acceptanceDate)}</td>
<td class="n">${money(r.amountDue)}</td><td>${esc(r.dueDate)}</td>
<td class="n">${r.daysOutstanding}</td><td>${esc(r.paidDate ?? "—")}</td>
<td class="n">${money(r.paidLate)}</td>
</tr>`).join("") || '<tr><td colspan="8">No invoices met the 45-day condition in this period.</td></tr>'}
<tr><th colspan="3">Total</th><th class="n">${money(totalDue)}</th><th colspan="3"></th><th class="n">${money(totalPaidLate)}</th></tr></tbody></table>
<p class="small muted">Amount due is the unpaid principal at period end. Days run from acceptance to full payment or period end, whichever came first. Paid late includes part payments received after day 45 during this period.</p>`;
  return shell(`MSME-1 statement · ${buyer.name} · ${period.label}`, body);
}
