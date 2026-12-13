import { addDays, round2 } from "./legal";

/**
 * UPI AutoPay for an agreed instalment plan, in test mode. The buyer approves
 * one mandate; each instalment is debited on its date after a pre-debit
 * notice the day before. Under NPCI rules a debit above ₹15,000 (for most
 * merchant categories) also needs the buyer's approval in their UPI app, so
 * those are marked as needing approval. Pure so it can be tested.
 */
export const NO_APPROVAL_LIMIT = 15000;

export type Mandate = { status: "active" | "revoked"; id: string; created_at: string; notified: string[]; revoked_at?: string | null };
type Item = { amount: number; date: string; paid_target: number };

/** Instalments whose date has come and that the paid total has not yet covered. */
export function dueDebits(plan: Item[], paid: number, today: string, balance: number) {
  const out: { date: string; amount: number; needs_approval: boolean }[] = [];
  let covered = paid;
  let left = balance;
  for (const it of [...plan].sort((a, b) => a.date.localeCompare(b.date))) {
    if (it.date > today || left <= 0) break;
    const amount = round2(Math.min(it.paid_target - covered, left));
    if (amount > 0) {
      out.push({ date: it.date, amount, needs_approval: amount > NO_APPROVAL_LIMIT });
      covered = round2(covered + amount);
      left = round2(left - amount);
    }
  }
  return out;
}

/** The instalment that needs a pre-debit notice today (due tomorrow), if not already sent. */
export function noticeDue(plan: Item[], paid: number, today: string, notified: string[]) {
  const tomorrow = addDays(today, 1);
  const it = plan.find((x) => x.date === tomorrow && x.paid_target > paid);
  return it && !notified.includes(it.date) ? it : null;
}
