import { daysBetween, isCredit, type Payment } from "./legal";

/**
 * Limitation clock for a claim on an invoice. The Supreme Court held in Silpi
 * Industries v Kerala SRTC (2021) that the Limitation Act, 1963 applies to
 * MSMED Act s.18 arbitration. For goods sold, the three years run from the end
 * of the credit period (here: the s.15 due date). A written acknowledgement
 * signed by the buyer (s.18) or a part payment (s.19) made before the period
 * ends starts a fresh three years. An estimate to act on early, not advice.
 */
export function addYears(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y + n, m - 1, d));
  // 29 Feb rolls to 28 Feb in a non-leap year.
  if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

export type LimitationEvent = { date: string; kind: "part_payment" | "acknowledgement" };

export function limitationClock(dueDate: string, events: LimitationEvent[], today: string) {
  let bar = addYears(dueDate, 3);
  let basis = `3 years from the due date ${dueDate}`;
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.date > dueDate && e.date <= bar) {
      bar = addYears(e.date, 3);
      basis = e.kind === "part_payment" ? `3 years from the part payment on ${e.date} (s.19)` : `3 years from the written acknowledgement on ${e.date} (s.18)`;
    }
  }
  const daysLeft = daysBetween(today, bar);
  return { time_bar: bar, basis, days_left: daysLeft, expired: daysLeft < 0, warn: daysLeft >= 0 && daysLeft <= 180 };
}

/** Part payments that count: money actually received (not credit notes or discounts). */
export function paymentEvents(payments: Payment[] | null | undefined): LimitationEvent[] {
  return (payments ?? []).filter((p) => !isCredit(p) && p.method !== "imported" && p.method !== "tds").map((p) => ({ date: p.date, kind: "part_payment" as const }));
}
