import { daysBetween, isCredit, type Payment } from "./legal";

/**
 * Limitation clock for a claim on an invoice. The Supreme Court held in Silpi
 * Industries v Kerala SRTC (2021) that the Limitation Act, 1963 applies to
 * MSMED Act s.18 arbitration. For goods sold, the three years run from the end
 * of the credit period (here: the s.15 due date). A written acknowledgement
 * signed by the buyer (s.18) or a part payment (s.19) made before the period
 * ends starts a fresh three years; the s.19 proviso asks for the buyer's
 * written acknowledgement of that payment, so cash with no receipt is not counted.
 * An estimate to act on early, not advice.
 */
export function addYears(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y + n, m - 1, d));
  // 29 Feb rolls to 28 Feb in a non-leap year.
  if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

export type LimitationEvent = { date: string; kind: "part_payment" | "acknowledgement"; via?: string };

export function limitationClock(dueDate: string, events: LimitationEvent[], today: string, unwritten: string[] = []) {
  let bar = addYears(dueDate, 3);
  let basis = `3 years from the due date ${dueDate}`;
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.date > dueDate && e.date <= bar) {
      bar = addYears(e.date, 3);
      basis = e.kind === "part_payment" ? `3 years from the part payment${e.via ? ` by ${e.via}` : ""} on ${e.date} (s.19)` : `3 years from the written acknowledgement on ${e.date} (s.18)`;
    }
  }
  // A cash or unrecorded-mode payment would have restarted the clock only with
  // the buyer's written acknowledgement of it (s.19 proviso), so it is shown,
  // not counted. Counting it would push the bar later than it may really be.
  const skipped = unwritten.filter((d) => d > dueDate && d <= bar).sort();
  const note = skipped.length
    ? `Not counted: payment on ${skipped.join(", ")} with no written trail. Under the s.19 proviso a part payment restarts the clock only if the buyer acknowledges it in writing, so get a signed receipt or a balance confirmation.`
    : null;
  const daysLeft = daysBetween(today, bar);
  return { time_bar: bar, basis, note, days_left: daysLeft, expired: daysLeft < 0, warn: daysLeft >= 0 && daysLeft <= 180 };
}

function receipts(payments: Payment[] | null | undefined) {
  return (payments ?? []).filter((p) => !isCredit(p) && p.method !== "imported" && p.method !== "tds");
}

/** How the buyer paid, when the record leaves a writing from the buyer's side (cheque, bank or UPI transfer). Null for cash or an unknown mode. */
export function writtenVia(p: Payment): string | null {
  const m = p.method ?? "";
  if (m === "bank") return "bank transfer";
  if (m === "cheque") return "cheque";
  if (m.startsWith("upi") || m.startsWith("razorpay")) return "UPI";
  if (m === "recorded_by_owner") {
    const mode = (p.reference ?? "").toLowerCase().match(/^(upi|bank|cheque)\b/)?.[1];
    if (mode) return mode === "bank" ? "bank transfer" : mode === "upi" ? "UPI" : "cheque";
  }
  return null;
}

/** Part payments that count under s.19: money received with a written trail from the buyer's side. */
export function paymentEvents(payments: Payment[] | null | undefined): LimitationEvent[] {
  return receipts(payments).flatMap((p) => {
    const via = writtenVia(p);
    return via ? [{ date: p.date, kind: "part_payment" as const, via }] : [];
  });
}

/** Dates of money received with no written trail (cash, or a mode never recorded). */
export function unwrittenPayments(payments: Payment[] | null | undefined): string[] {
  return receipts(payments).filter((p) => !writtenVia(p)).map((p) => p.date);
}
