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

import { RATE_NOTE } from "./legal-wording";

// https://dcmsme.gov.in/MSMED2006.pdf ss.2(b),15: "before the appointed day"
// (after "fifteen days") or written terms that cannot "exceed forty-five days".
// s.16: "compound interest with monthly rests" at "three times of the bank rate".
// RBI MPC, 4 Dec 2026, para 2: "the Bank Rate at 6.25 per cent".
// https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116
// RBI/2026-27/324 para 2: "from 5.75 per cent to 6.25 per cent with immediate effect".
// https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13777&Mode=0
export const BANK_RATE_PCT = Number(process.env.RBI_BANK_RATE_PCT ?? 6.25);
export const BANK_RATE_AS_OF = process.env.RBI_BANK_RATE_AS_OF || (BANK_RATE_PCT === 6.25 ? "2026-12-04" : "unverified");
export const BANK_RATE_SOURCE = BANK_RATE_PCT === 6.25 && BANK_RATE_AS_OF === "2026-12-04"
  ? "RBI Monetary Policy Statement, 4 December 2026, para 2 (6.25%) https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116"
  : "Configured Bank Rate. Verify the rate and date with RBI before filing.";

const DAY = 86_400_000;

/** Today's date in India (IST, UTC+5:30), which is the date the law and the owner use. */
export function todayIso(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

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
    note: RATE_NOTE,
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

export type Payment = { amount: number; date: string; method?: string; reference?: string };

export function isCredit(p: Payment) {
  return p.method === "credit_note" || p.method === "early_discount" || p.method === "retention_held";
}

/**
 * Splits recorded entries into money actually received and credit notes. A
 * credit note is stored as an entry dated on the due date, so it reduces the
 * principal from the start and never earns s.16 interest, but it is not cash
 * recovered.
 */
export function splitPayments(payments: Payment[] | null | undefined): { cash: number; credited: number } {
  let cash = 0;
  let credited = 0;
  for (const p of payments ?? []) {
    if (isCredit(p)) credited += Number(p.amount);
    else cash += Number(p.amount);
  }
  return { cash: round2(cash), credited: round2(credited) };
}

export type InterestWithPayments = InterestResult & {
  invoice_total: number;
  paid: number;
  outstanding_principal: number;
  tranches: { amount: number; until: string; interest: number }[];
};

/**
 * s.16 interest when the buyer pays in parts. Each rupee accrues interest from
 * the day after the due date until the day it is paid: a payment of p on date d
 * is a tranche that stops accruing on d; the unpaid remainder accrues to asOf.
 * Payments go to principal first; the interest earned stays owed.
 */
export function interestWithPayments(total: number, dueDate: string, asOf: string, payments: Payment[] = [], bankRatePct = BANK_RATE_PCT): InterestWithPayments {
  let remaining = total;
  let interest = 0;
  let paid = 0;
  const tranches: InterestWithPayments["tranches"] = [];
  for (const p of [...payments].filter((p) => p.date <= asOf).sort((a, b) => a.date.localeCompare(b.date))) {
    const portion = Math.min(p.amount, remaining);
    if (portion <= 0) continue;
    const i = statutoryInterest(portion, dueDate, p.date, bankRatePct).interest;
    tranches.push({ amount: round2(portion), until: p.date, interest: i });
    interest += i;
    remaining -= portion;
    paid += p.amount;
  }
  const rest = statutoryInterest(Math.max(0, remaining), dueDate, asOf, bankRatePct);
  if (remaining > 0) tranches.push({ amount: round2(remaining), until: asOf, interest: rest.interest });
  interest = round2(interest + rest.interest);
  const outstanding = round2(Math.max(0, remaining));
  return {
    ...rest,
    principal: outstanding,
    interest,
    totalDue: round2(outstanding + interest),
    invoice_total: round2(total),
    paid: round2(paid),
    outstanding_principal: outstanding,
    tranches,
    workings: payments.length
      ? `${tranches.length} tranche(s): each part of ₹${fmt(total)} accrues at ${rest.annualRatePct}% p.a. (3 × ${bankRatePct}% bank rate), compounded monthly from ${addDays(dueDate, 1)} until payment or the calculation date. Credits reduce the principal used for interest.`
      : rest.workings,
  };
}

type Ledger = {
  total: number;
  due_date: string;
  payments?: Payment[] | null;
  status?: string;
  paid_at?: string | null;
  paid_amount?: number | null;
};

/** Pass the business date for a sandbox or a historical statement. */
export function settlement(invoice: Ledger, asOf = todayIso()) {
  const { total, due_date: due } = invoice;
  let entries = invoice.payments ?? [];
  // Invoices settled before the payment ledger was introduced have only these fields.
  if (!entries.length && invoice.status === "paid") {
    entries = [{ amount: invoice.paid_amount ?? total, date: invoice.paid_at ?? due }];
  }
  // Imported receipts and credit notes are posted on the due date to avoid
  // charging interest. They already reduce the balance before that date.
  const payments = entries.filter((p) => p.date <= asOf || p.method === "credit_note" || p.method === "retention_held" || p.method === "imported");
  const { cash, credited } = splitPayments(payments);
  const interest = interestWithPayments(total, due, asOf, payments.map((p) => p.date > asOf ? { ...p, date: asOf } : p));
  let last: Payment | null = null;
  for (const p of payments) {
    if (!isCredit(p) && (!last || p.date >= last.date)) last = p;
  }
  return {
    total,
    cash_received: cash,
    credited,
    remaining_principal: interest.outstanding_principal,
    interest_so_far: interest.interest,
    last_payment: last && { amount: last.amount, date: last.date },
    payments,
    interest,
  };
}

export type Settlement = ReturnType<typeof settlement>;

export function invoiceInterest(inv: Ledger, asOf: string) {
  return settlement(inv, asOf).interest;
}

export function invoicePrincipal(inv: Ledger, asOf?: string) {
  const { cash_received, credited, remaining_principal } = settlement(inv, asOf);
  return { amountPaid: cash_received, credited, balance: remaining_principal };
}

export function summarizeInvoice(inv: Ledger, today: string, account = settlement(inv, today)) {
  const open = inv.status !== "paid" && account.remaining_principal > 0;
  return {
    amount_paid: account.cash_received,
    credited: account.credited,
    balance: account.remaining_principal,
    days_overdue: open ? account.interest.daysOverdue : 0,
    days_to_due: daysBetween(today, inv.due_date),
    interest_accrued: open ? account.interest_so_far : 0,
    total_due_now: open ? account.interest.totalDue : 0,
  };
}

/**
 * Invoices dated before the supplier's Udyam registration. Whether such supplies
 * are covered is pending before a larger Supreme Court bench, so Bakaya flags
 * them for the owner and does not decide it.
 */
export function supplyBeforeUdyam(registeredOn: string | null | undefined, invoices: { number: string; invoice_date: string }[]) {
  if (!registeredOn) return { known: false, before: [] as string[] };
  return { known: true, before: invoices.filter((i) => i.invoice_date < registeredOn).map((i) => i.number) };
}
