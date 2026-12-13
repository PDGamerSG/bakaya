/**
 * Retention money on works and supply contracts. Government departments and
 * contractors often hold back a share of each bill (commonly 5 to 10 percent)
 * until a defect liability period ends. That share is not late before the
 * release date in the contract, so chasing it with the rest of the bill, or
 * adding interest to it, would be wrong.
 *
 * Bakaya moves the held share off the original invoice and onto a separate
 * release invoice that falls due on the contract's release date. The original
 * invoice is then chased only for what is actually due. Whether MSMED s.16
 * interest runs on retention after the release date is argued both ways, so
 * the owner sees that caveat before acting.
 */
import { round2 } from "./legal";

export const RETENTION_MAX_PERCENT = 20;
export const RETENTION_CAVEAT =
  "Whether MSMED Act s.16 interest applies to retention money after its release date is argued both ways before councils and courts. Bakaya counts days from the release date only; check with your CA before claiming interest on it.";

export type Retention =
  | { role: "held"; percent: number; amount: number; release_on: string; release_invoice_id: string; release_number: string; held_on: string; note: string | null }
  | { role: "release"; percent: number; amount: number; release_on: string; parent_invoice_id: string; parent_number: string };

export function retentionNumber(number: string) {
  return `${number}-RET`;
}

export function retentionCheck(input: { total: number; balance: number; percent: number; release_on: string; invoice_date: string; today: string; doc_type?: string; existing?: unknown }) {
  if (input.doc_type === "retention") return { ok: false as const, error: "This is already a retention release invoice" };
  if (input.existing) return { ok: false as const, error: "Retention is already recorded on this invoice" };
  if (!(input.percent > 0) || input.percent > RETENTION_MAX_PERCENT) return { ok: false as const, error: `Retention must be between 0 and ${RETENTION_MAX_PERCENT} percent` };
  if (input.release_on <= input.invoice_date) return { ok: false as const, error: "The release date must be after the invoice date" };
  const amount = round2((input.total * input.percent) / 100);
  if (amount > input.balance + 0.005) return { ok: false as const, error: "Retention is more than the balance still open on this invoice" };
  return { ok: true as const, amount };
}

/** One plain line for the owner and the buyer page. */
export function retentionLine(r: Retention, fmt: (n: number) => string, date: (d: string) => string) {
  return r.role === "held"
    ? `₹${fmt(r.amount)} (${r.percent}%) held as retention until ${date(r.release_on)}, moved to ${r.release_number}. Not chased or charged interest before then.`
    : `Retention of ₹${fmt(r.amount)} (${r.percent}%) held on ${r.parent_number}, due for release on ${date(r.release_on)}.`;
}
