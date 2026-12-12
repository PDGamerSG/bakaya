import { paymentTiming } from "./insights";
import { addDays } from "./legal";

export type CreditCheck = {
  exposure: number;
  limit: number | null;
  headroom: number | null;
  avgDaysLate: number;
  onTimeShare: number | null;
  worstOpenDaysOverdue: number;
  verdict: "ok" | "caution" | "ask_advance" | "stop";
  suggestedAdvancePct: 0 | 25 | 50 | 100;
  reasons: string[];
};

export function agreedDate(acceptance: string, explicit: string | null, creditDays: number | null) {
  return explicit ?? (creditDays == null ? null : addDays(acceptance, creditDays));
}

const paise = (amount: number) => Math.round(amount * 100);

/** Exposure and headroom are before this sale. Only the verdict includes the proposed amount. */
export function creditCheck(
  buyer: { credit_limit: number | string | null },
  openInvoices: { balance: number; due_date: string }[],
  history: { due_date: string; paid_at: string | null }[],
  newAmount: number,
  today: string,
): CreditCheck {
  const limit = buyer.credit_limit == null ? null : Number(buyer.credit_limit);
  const outstanding = openInvoices.reduce((sum, i) => sum + paise(i.balance), 0);
  const available = limit == null ? null : paise(limit) - outstanding;
  const sale = paise(newAmount);
  const { paid, onTime, avgLate, worstOpenDaysOverdue } = paymentTiming([
    ...history.map(({ due_date, paid_at }) => ({ due_date, paid_at, status: "paid" })),
    ...openInvoices.map(({ due_date }) => ({ due_date, status: "open", paid_at: null })),
  ], today);
  const onTimeShare = paid ? onTime / paid : null;
  const reasons: string[] = [];
  let advance: CreditCheck["suggestedAdvancePct"] = 0;
  if (onTimeShare != null && onTimeShare < 0.5) {
    reasons.push(`Only ${onTime} of ${paid} settled invoices were paid on time.`);
    advance = 25;
  }
  if (avgLate > 30) {
    reasons.push("Payments and overdue invoices average more than 30 days late.");
    advance = 50;
  }
  if (available != null && sale > available) {
    reasons.push(available < 0 ? "The open balance already exceeds the credit limit." : "This sale would exceed the credit limit.");
    // Round up to an advance that actually keeps the unpaid portion within the limit.
    if (sale - available > sale / 2) advance = 100;
    else if (sale - available > sale / 4) advance = 50;
    else if (!advance) advance = 25;
  }
  if (worstOpenDaysOverdue > 0) {
    reasons.push(`The oldest overdue invoice is ${worstOpenDaysOverdue} ${worstOpenDaysOverdue === 1 ? "day" : "days"} late.`);
    if (worstOpenDaysOverdue > 90) advance = 100;
  }
  const atLimit = available === sale;
  if (atLimit) reasons.push(sale ? "This sale uses all remaining credit." : "The open balance is at the credit limit.");
  if (!paid) reasons.push("No settled invoices yet to judge on-time payments.");
  if (!reasons.length) reasons.push(`Paid on time on ${onTime} of ${paid} settled invoices.`);
  return {
    exposure: outstanding / 100, limit, headroom: available == null ? null : available / 100,
    avgDaysLate: Math.round(avgLate), onTimeShare, worstOpenDaysOverdue,
    verdict: advance === 100 ? "stop" : advance ? "ask_advance" : atLimit ? "caution" : "ok",
    suggestedAdvancePct: advance, reasons,
  };
}
