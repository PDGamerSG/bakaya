import { isCredit, round2, summarizeInvoice, type Settlement } from "./legal";
import type { Invoice } from "./repo";

/** Public amounts only. An accepted offer records its interest outside the principal ledger. */
export function buyerBalance(inv: Pick<Invoice, "total" | "due_date" | "status" | "interest_settled">, account: Settlement) {
  const as_of = account.interest.asOf;
  const { balance, amount_paid, credited, total_due_now } = summarizeInvoice(inv, as_of, account);
  // Use the final transfer posted, never a credit or an imported opening balance
  // with a synthetic due date that can be later than the payment itself.
  const last = account.payments.findLast((p) => !isCredit(p) && p.method !== "imported");
  const closed = inv.status === "paid" || balance === 0;
  return {
    total: account.total, balance, amount_paid, credited, as_of,
    interest_so_far: account.interest_so_far,
    total_due_now,
    minimum_payment: Math.min(100, balance),
    receipt: closed && last ? {
      amount: round2(last.amount + (inv.interest_settled?.received ?? 0)),
      date: last.date,
      reference: last.reference ?? null,
    } : null,
  };
}

export function selectedPrincipal(rows: { balance: number }[]) {
  return round2(rows.reduce((sum, row) => sum + row.balance, 0));
}
