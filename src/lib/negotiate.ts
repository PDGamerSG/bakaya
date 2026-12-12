/**
 * Negotiation within limits the owner sets. The model only reads what the
 * buyer asked for (how many parts, how much now, by when). Code builds the
 * instalment plan inside the owner's limits and reports every clamp, so the
 * agent can never promise more than the owner allowed. Pure.
 */
import type { Lang } from "./templates";

export type Limits = { max_instalments: number; latest_days: number; min_today_pct: number; early_discount_pct: number; early_days: number };
export const DEFAULT_LIMITS: Limits = { max_instalments: 3, latest_days: 60, min_today_pct: 25, early_discount_pct: 0, early_days: 10 };

export type Ask = { parts?: number | null; first_amount?: number | null; by_date?: string | null };
export type Proposal = { instalments: { amount: number; date: string }[]; clamped: string[] };

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const r0 = (n: number) => Math.round(n);

export function proposePlan(balance: number, today: string, limits: Limits, ask: Ask = {}): Proposal | null {
  if (!(balance > 0) || limits.max_instalments < 2) return null;
  const clamped: string[] = [];
  let parts = ask.parts && ask.parts >= 2 ? Math.round(ask.parts) : limits.max_instalments;
  if (parts > limits.max_instalments) {
    clamped.push(`asked for ${parts} parts; your limit is ${limits.max_instalments}`);
    parts = limits.max_instalments;
  }
  const floor = r0((balance * limits.min_today_pct) / 100);
  let first = ask.first_amount && ask.first_amount > 0 ? r0(ask.first_amount) : floor;
  if (first < floor) {
    clamped.push(`offered ₹${first.toLocaleString("en-IN")} now; your minimum today is ${limits.min_today_pct}% (₹${floor.toLocaleString("en-IN")})`);
    first = floor;
  }
  first = Math.min(first, r0(balance));
  const latest = addDays(today, limits.latest_days);
  let end = ask.by_date && ask.by_date > today ? ask.by_date : latest;
  if (end > latest) {
    clamped.push(`asked to finish by ${end}; your latest date is ${latest}`);
    end = latest;
  }
  if (days(today, end) < 7) end = addDays(today, 7);
  const rest = r0(balance) - first;
  if (rest <= 0) return { instalments: [{ amount: r0(balance), date: today }], clamped };
  const n = parts - 1;
  const step = Math.max(1, Math.floor(days(today, end) / n));
  const each = Math.floor(rest / n);
  const instalments = [{ amount: first, date: today }];
  for (let i = 1; i <= n; i++) instalments.push({ amount: i === n ? rest - each * (n - 1) : each, date: i === n ? end : addDays(today, step * i) });
  // Exact to the paisa: the last part absorbs rounding against the real balance.
  const diff = Math.round((balance - instalments.reduce((s, x) => s + x.amount, 0)) * 100) / 100;
  instalments[instalments.length - 1].amount = Math.round((instalments[instalments.length - 1].amount + diff) * 100) / 100;
  return { instalments, clamped };
}

const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function planOfferText(lang: Lang, p: Proposal): string {
  const [first, ...rest] = p.instalments;
  const later = rest.map((x) => `${fmt(x.amount)} (${x.date})`).join(", ");
  switch (lang) {
    case "hi-IN":
      return `हम बाकी रकम किस्तों में ले सकते हैं: आज ${fmt(first.amount)}, फिर ${later}। क्या यह plan ठीक है? हाँ कहें तो मैं इसे दर्ज कर दूँगी।`;
    case "od-IN":
      return `ଆମେ ବାକି ଟଙ୍କା କିସ୍ତିରେ ନେଇପାରିବା: ଆଜି ${fmt(first.amount)}, ତା’ପରେ ${later}। ଏହି plan ଠିକ୍ କି? ହଁ କହିଲେ ମୁଁ ଲେଖିଦେବି।`;
    case "bn-IN":
      return `আমরা বাকিটা কিস্তিতে নিতে পারি: আজ ${fmt(first.amount)}, তারপর ${later}। এই plan কি ঠিক আছে? হ্যাঁ বললে আমি লিখে রাখব।`;
    default:
      return `We can take the balance in parts: ${fmt(first.amount)} today, then ${later}. Shall I note this plan? Say yes to confirm.`;
  }
}

export function planAgreedText(lang: Lang, p: Proposal): string {
  const n = p.instalments.length;
  switch (lang) {
    case "hi-IN":
      return `धन्यवाद। ${n} किस्तों का plan दर्ज हो गया है, पहली किस्त आज ${fmt(p.instalments[0].amount)}। हर किस्त से पहले याद दिलाया जाएगा।`;
    case "od-IN":
      return `ଧନ୍ୟବାଦ। ${n} କିସ୍ତିର plan ଲେଖାହେଲା, ପ୍ରଥମ କିସ୍ତି ଆଜି ${fmt(p.instalments[0].amount)}। ପ୍ରତି କିସ୍ତି ପୂର୍ବରୁ ମନେ ପକାଇଦିଆଯିବ।`;
    case "bn-IN":
      return `ধন্যবাদ। ${n} কিস্তির plan লেখা হল, প্রথম কিস্তি আজ ${fmt(p.instalments[0].amount)}। প্রতিটি কিস্তির আগে মনে করিয়ে দেওয়া হবে।`;
    default:
      return `Thank you. The ${n}-part plan is noted, first part ${fmt(p.instalments[0].amount)} today. You will get a reminder before each part.`;
  }
}

/** A short yes, in the four languages. Exact-ish match only, so "yes but…" is not consent. */
export function isAgreement(text: string): boolean {
  return /^\s*(yes|yes please|ok|okay|agreed|agree|done|fine|sure|haan|haan ji|ha|theek hai|thik hai|ठीक है|हाँ|हां|जी हाँ|ହଁ|ଠିକ୍ ଅଛି|ଠିକ ଅଛି|হ্যাঁ|ঠিক আছে)\s*[.!]?\s*$/i.test(text);
}

export function validLimits(l: Partial<Limits>): Limits {
  const c = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
  return {
    max_instalments: c(l.max_instalments, 1, 6, DEFAULT_LIMITS.max_instalments),
    latest_days: c(l.latest_days, 7, 180, DEFAULT_LIMITS.latest_days),
    min_today_pct: c(l.min_today_pct, 0, 100, DEFAULT_LIMITS.min_today_pct),
    // Whole and half percents only; capped at 3% so a typo cannot give the invoice away.
    early_discount_pct: typeof l.early_discount_pct === "number" && Number.isFinite(l.early_discount_pct) ? Math.min(3, Math.max(0, Math.round(l.early_discount_pct * 2) / 2)) : DEFAULT_LIMITS.early_discount_pct,
    early_days: c(l.early_days, 1, 30, DEFAULT_LIMITS.early_days),
  };
}

/* ---------------------------------------------------------------- Early-payment discount */

export type EarlyDiscount = { pct: number; days_before_due: number };

/**
 * Optional discount for paying early. Returns the offer while it is open and
 * what it costs the supplier as an annual rate, to compare with the 18.75%
 * statutory interest and invoice-discounting rates. Null when off, closed, or
 * the invoice is part paid.
 */
export function earlyDiscountOffer(inv: { total: number; due_date: string; status: string; paid_so_far: number }, today: string, d: EarlyDiscount | null) {
  if (!d || !(d.pct > 0) || inv.status === "paid" || inv.paid_so_far > 0) return null;
  const payBy = addDays(inv.due_date, -d.days_before_due);
  if (today > payBy) return null;
  const amountOff = Math.round((inv.total * d.pct) / 100);
  const annual = Math.round((d.pct / (100 - d.pct)) * (365 / Math.max(1, d.days_before_due)) * 10000) / 100;
  return { pct: d.pct, pay_by: payBy, amount_off: amountOff, pay_amount: Math.round((inv.total - amountOff) * 100) / 100, annualised_cost_pct: annual };
}

export function earlyDiscountLine(lang: Lang, o: { pct: number; pay_by: string; amount_off: number }): string {
  const off = `₹${o.amount_off.toLocaleString("en-IN")}`;
  switch (lang) {
    case "hi-IN":
      return `${o.pay_by} तक भुगतान करें तो ${o.pct}% (${off}) की छूट।`;
    case "od-IN":
      return `${o.pay_by} ସୁଦ୍ଧା ଦେୟ କଲେ ${o.pct}% (${off}) ଛାଡ଼।`;
    case "bn-IN":
      return `${o.pay_by}-এর মধ্যে পেমেন্ট করলে ${o.pct}% (${off}) ছাড়।`;
    default:
      return `Pay by ${o.pay_by} and take ${o.pct}% (${off}) off.`;
  }
}
