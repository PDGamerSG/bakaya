import { cell } from "./csv-export";
import { addDays, round2, settlement } from "./legal";
import type { Invoice } from "./repo";

export type Remittance = { reference: string; amount: number; date: string };
export const referencePattern = /^(?=.*[0-9])[A-Za-z0-9][A-Za-z0-9./_-]{4,62}[A-Za-z0-9]$/;

export function promiseInRange(date: string, today: string) {
  return date >= today && date <= addDays(today, 60);
}

// Calendar validity and paise precision are checked by the request schemas.
export function validAdvice(advice: Remittance, today: string, balance: number, interest: number) {
  return advice.date <= today && balance > 0 && advice.amount > 0 && advice.amount <= round2(balance + interest);
}

type LedgerRow = Pick<Invoice, "number" | "invoice_date" | "due_date" | "total" | "payments" | "status" | "paid_at" | "paid_amount">;

export function portalCsv(invoices: LedgerRow[], today: string) {
  const rows = invoices.map((i) => {
    const account = settlement(i, i.status === "paid" && i.paid_at ? i.paid_at : today);
    return [i.number, i.invoice_date, i.due_date, i.total, account.cash_received, account.remaining_principal, account.interest_so_far];
  });
  const header = ["Number", "Date", "Due", "Total", "Paid", "Balance", "Interest so far"];
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
