/**
 * Negotiation within limits the owner sets. The model only reads what the
 * buyer asked for (how many parts, how much now, by when). Code builds the
 * instalment plan inside the owner's limits and reports every clamp, so the
 * agent can never promise more than the owner allowed. Pure.
 */
import type { Lang } from "./templates";

export type Limits = { max_instalments: number; latest_days: number; min_today_pct: number };
export const DEFAULT_LIMITS: Limits = { max_instalments: 3, latest_days: 60, min_today_pct: 25 };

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
  };
}
