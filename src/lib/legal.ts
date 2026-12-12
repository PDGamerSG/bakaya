/**
 * Legal engine for the MSMED Act, 2006, Chapter V (delayed payments).
 * These are rules in code, never model output.
 *
 * - s.15: pay by the agreed date, never later than 45 days from acceptance;
 *         15 days from acceptance when nothing is agreed in writing.
 * - s.16: compound interest with monthly rests at three times the bank rate
 *         notified by the RBI, notwithstanding any agreement.
 * - s.17-18: reference to the Micro and Small Enterprises Facilitation Council
 *         (now filed through the MSME ODR portal).
 */

export const BANK_RATE_PCT = Number(process.env.RBI_BANK_RATE_PCT ?? 6.25);
export const BANK_RATE_AS_OF = process.env.RBI_BANK_RATE_AS_OF ?? "2026-12-01";
export const BANK_RATE_SOURCE = "RBI bank rate (configurable; verify on rbi.org.in before filing)";

const DAY = 86_400_000;

export function toDate(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}
export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(isoDate: string, days: number): string {
  return iso(new Date(toDate(isoDate).getTime() + days * DAY));
}
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toDate(toIso).getTime() - toDate(fromIso).getTime()) / DAY);
}

/** Statutory due date under s.15. */
export function statutoryDueDate(acceptanceDate: string, agreedDueDate?: string | null): {
  dueDate: string;
  rule: string;
  capped: boolean;
} {
  const cap = addDays(acceptanceDate, 45);
  if (agreedDueDate) {
    if (agreedDueDate > cap) {
      return { dueDate: cap, rule: "Agreed date is later than 45 days from acceptance; capped at 45 days (s.15).", capped: true };
    }
    return { dueDate: agreedDueDate, rule: "Agreed in writing, within 45 days of acceptance (s.15).", capped: false };
  }
  return { dueDate: addDays(acceptanceDate, 15), rule: "No written agreement; due 15 days from acceptance (s.15 read with s.2(b)).", capped: false };
}

/** Full calendar months elapsed between two dates (a monthly rest falls on each). */
export function monthsBetween(fromIso: string, toIso: string): { months: number; extraDays: number } {
  const a = toDate(fromIso);
  const b = toDate(toIso);
  if (b <= a) return { months: 0, extraDays: 0 };
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  // A rest that falls on the 29th-31st lands on the month's last day when the month is shorter.
  const anchorAt = (m: number) => {
    const lastDay = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + m, Math.min(a.getUTCDate(), lastDay)));
  };
  while (months > 0 && anchorAt(months) > b) months -= 1;
  const anchor = anchorAt(months);
  const extraDays = Math.round((b.getTime() - anchor.getTime()) / DAY);
  return { months: Math.max(0, months), extraDays: Math.max(0, extraDays) };
}

export type InterestResult = {
  principal: number;
  dueDate: string;
  asOf: string;
  daysOverdue: number;
  bankRatePct: number;
  annualRatePct: number;
  monthlyRatePct: number;
  monthlyRests: number;
  extraDays: number;
  interest: number;
  totalDue: number;
  formula: string;
  workings: string;
  note: string;
};

/**
 * s.16 interest. Amount = P * (1 + 3*bankRate/12)^months.
 * Part months after the last rest accrue simple interest at the monthly rate pro rata
 * (shown separately so the owner can drop it if the council prefers whole rests).
 */
export function statutoryInterest(principal: number, dueDate: string, asOf: string, bankRatePct = BANK_RATE_PCT): InterestResult {
  const annual = 3 * bankRatePct;
  const monthly = annual / 12 / 100;
  const daysOverdue = Math.max(0, daysBetween(dueDate, asOf));
  // Interest runs from the day immediately following the due date.
  const start = addDays(dueDate, 1);
  const { months, extraDays } = daysOverdue > 0 ? monthsBetween(start, addDays(asOf, 1)) : { months: 0, extraDays: 0 };
  const compounded = principal * Math.pow(1 + monthly, months);
  const partial = compounded * monthly * (extraDays / 30);
  const interest = round2(compounded - principal + partial);
  return {
    principal: round2(principal),
    dueDate,
    asOf,
    daysOverdue,
    bankRatePct,
    annualRatePct: round2(annual),
    monthlyRatePct: round4(annual / 12),
    monthlyRests: months,
    extraDays,
    interest,
    totalDue: round2(principal + interest),
    formula: "A = P × (1 + 3r/12)^m  (+ pro-rata for days after the last monthly rest)",
    workings: `P = ₹${fmt(principal)}, r = ${bankRatePct}% (bank rate), 3r = ${round2(annual)}% p.a., m = ${months} monthly rest(s) + ${extraDays} day(s) since ${start}`,
    note: "Statutory upper bound under MSMED Act s.16; councils may award less. Not legal advice.",
  };
}

export type Eligibility = {
  eligible: boolean;
  checks: { id: string; label: string; pass: boolean | null; detail: string }[];
  flags: string[];
};

const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
/** GSTIN format plus the mod-36 check character (15th) used by GSTN. */
export function gstinChecksumOk(g: string): boolean {
  const CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const s = g.toUpperCase();
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CH.indexOf(s[i]);
    if (v < 0) return false;
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CH[(36 - (sum % 36)) % 36] === s[14];
}
export const isValidGstin = (g?: string | null) => !!g && GSTIN_RE.test(g.toUpperCase()) && gstinChecksumOk(g);
export const isValidUdyam = (u?: string | null) => !!u && UDYAM_RE.test(u.toUpperCase());

/** Pre-check before the owner relies on the statute or files on the ODR portal. */
export function checkEligibility(b: { udyam_no?: string | null; category?: string | null; nic_code?: string | null }): Eligibility {
  const nic2 = (b.nic_code ?? "").slice(0, 2);
  const trader = ["45", "46", "47"].includes(nic2);
  const checks = [
    {
      id: "udyam",
      label: "Udyam registration number present and well-formed",
      pass: isValidUdyam(b.udyam_no),
      detail: b.udyam_no ? `${b.udyam_no} (format check only; verify on udyamregistration.gov.in)` : "Missing Udyam number",
    },
    {
      id: "category",
      label: "Micro or small enterprise",
      pass: ["micro", "small"].includes((b.category ?? "").toLowerCase()),
      detail: b.category ? `Category: ${b.category}` : "Category unknown",
    },
    {
      id: "nic",
      label: "Manufacturing or services (not a trader, NIC 45/46/47)",
      pass: b.nic_code ? !trader : null,
      detail: b.nic_code ? `NIC ${b.nic_code}${trader ? " is a trading code; Chapter V does not cover traders" : ""}` : "NIC code unknown",
    },
  ];
  const eligible = checks.every((c) => c.pass === true);
  return {
    eligible,
    checks,
    flags: [
      "Whether Udyam registration must pre-date the contract is pending before a larger Supreme Court bench. Bakaya flags this and does not decide it.",
    ],
  };
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}
export function fmt(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
