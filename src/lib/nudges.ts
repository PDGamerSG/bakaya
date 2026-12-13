/**
 * Deadline nudges. The fixed ladder (lib/ladder.ts) runs on the supplier's
 * clock: days after the due date. These run on the buyer's clock: the dates
 * when staying unpaid starts to cost the buyer with the tax and corporate
 * regulators. A short, factual message a few days before each date gives the
 * buyer's accounts team a reason of their own to pay now.
 *
 * Pure functions: no database, no model. Amounts and dates are written by code,
 * never by a model, and the wording is fixed so the legal claims stay exact.
 */
import { settlement } from "./legal";
import { buyerDeadlines, buyerCost, type DeadlineId } from "./insights";
import { taxReference } from "./legal-wording";
import type { Lang } from "./templates";

/** Days before each deadline that the nudge goes out. `due` is the ladder's job. */
export const NUDGE_WINDOW: Partial<Record<DeadlineId, number>> = {
  day45: 7,
  form_i: 14,
  gst_180: 14,
  fy_end: 21,
};

type Inv = Parameters<typeof buyerDeadlines>[0] & { payments?: { amount: number; date?: string }[] | null };

export type Nudge = { id: DeadlineId; date: string; in_days: number; label: string; amount: number | null };

/**
 * The deadline nudge due today for one invoice, or null. At most one per tick:
 * the nearest deadline inside its window that has not been nudged yet.
 *
 * Rules:
 * - Only for an open invoice already past its s.15 due date (before that, the
 *   ordinary reminders apply and no regulator cost exists yet).
 * - Not while a promise to pay is still within its date.
 * - The deduction rule, Form I and the day-45 notice apply only when the supplier is an
 *   eligible micro or small enterprise; the GST rule applies to any supplier
 *   but only when the invoice carries GST.
 */
export function pickNudge(
  inv: Inv,
  buyerName: string,
  today: string,
  supplierEligible: boolean,
  alreadySent: Set<string>,
): Nudge | null {
  if (inv.status === "paid" || inv.status === "stopped") return null;
  if (!(today > inv.due_date)) return null;
  if (inv.status === "promised" && inv.promise_date && today <= inv.promise_date) return null;
  const cost = buyerCost(inv, buyerName, today, supplierEligible);
  const amountOf = (id: string) => cost.items.find((i) => i.id === id)?.amount ?? null;
  const candidates = buyerDeadlines(inv, buyerName, today).filter((d) => {
    const window = NUDGE_WINDOW[d.id];
    if (window === undefined || d.in_days > window) return false;
    if (alreadySent.has(nudgeKey(d.id, d.date))) return false;
    if (d.id === "gst_180") return inv.gst_amount > 0;
    return supplierEligible;
  });
  const d = candidates[0];
  if (!d) return null;
  const amount = d.id === "fy_end" ? amountOf("s43bh") : d.id === "gst_180" ? amountOf("gst_r37") : null;
  return { id: d.id, date: d.date, in_days: d.in_days, label: d.label, amount };
}

/** Stored as the message stage, so the same deadline is never nudged twice. */
export function nudgeKey(id: DeadlineId, date: string): string {
  return `deadline:${id}:${date}`;
}

type Vars = { reference: string; buyer: string; supplier: string; number: string; balance: string; date: string; amount: string; link: string };

const T: Record<Lang, Record<Exclude<DeadlineId, "due">, (v: Vars) => string>> = {
  "en-IN": {
    day45: (v) => `${v.buyer}, ${v.supplier} invoice ${v.number} (₹${v.balance} unpaid) reaches 45 days from acceptance on ${v.date}. The s.15 due date has already passed. Please pay here: ${v.link}`,
    form_i: (v) => `${v.buyer}, please check MSME-1 reporting for ${v.supplier} invoice ${v.number} (₹${v.balance} unpaid beyond 45 days). The usual filing date for specified companies is ${v.date}. ${v.link}`,
    gst_180: (v) => `${v.buyer}, invoice ${v.number} from ${v.supplier} reaches 180 days on ${v.date}. If it is still unpaid, CGST rule 37 requires you to reverse the input tax credit of ₹${v.amount}, with interest. Pay before ${v.date} to keep the credit: ${v.link}`,
    fy_end: (v) => `${v.buyer}, ${v.supplier} invoice ${v.number} (₹${v.balance} unpaid) is past the s.15 deadline. At year end on ${v.date}, check whether any otherwise allowable deduction is deferred to the year of actual payment (${v.reference}). ${v.link}`,
  },
  "hi-IN": {
    day45: (v) => `${v.buyer} जी, ${v.supplier} के invoice ${v.number} (₹${v.balance} बकाया) की स्वीकृति को ${v.date} पर 45 दिन होंगे। धारा 15 की भुगतान तिथि बीत चुकी है। ${v.link}`,
    form_i: (v) => `${v.buyer} जी, ${v.supplier} के invoice ${v.number} (₹${v.balance} बकाया) को 45 दिन से अधिक हो गए हैं। कृपया MSME-1 की जाँच करें। निर्दिष्ट कंपनियों के लिए सामान्य दाखिल तिथि ${v.date} है। ${v.link}`,
    gst_180: (v) => `${v.buyer} जी, ${v.supplier} का invoice ${v.number} ${v.date} को 180 दिन का हो जाएगा। तब तक भुगतान न होने पर CGST rule 37 के तहत ₹${v.amount} का input tax credit ब्याज सहित reverse करना होगा। ${v.date} से पहले भुगतान करें: ${v.link}`,
    fy_end: (v) => `${v.buyer} जी, ${v.supplier} के invoice ${v.number} (₹${v.balance} बकाया) की धारा 15 की समय सीमा बीत गई है। वर्ष के अंत ${v.date} पर जाँचें कि क्या इस खर्च की पात्र कटौती वास्तविक भुगतान के वर्ष तक टलेगी (${v.reference})। ${v.link}`,
  },
  "od-IN": {
    day45: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance} ବାକି) ସ୍ୱୀକୃତିର 45 ଦିନ ${v.date} ରେ ପୂରିବ। ଧାରା 15 ର ସମୟସୀମା ବିତିଛି। ${v.link}`,
    form_i: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance} ବାକି) 45 ଦିନ ପାର କରିଛି। MSME-1 ଯାଞ୍ଚ କରନ୍ତୁ। ନିର୍ଦ୍ଦିଷ୍ଟ କମ୍ପାନୀଙ୍କ ସାଧାରଣ ଦାଖଲ ତାରିଖ ${v.date}। ${v.link}`,
    gst_180: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} ${v.date} ରେ 180 ଦିନ ହେବ। ସେତେବେଳେ ବି ବାକି ରହିଲେ CGST rule 37 ଅନୁଯାୟୀ ₹${v.amount} input tax credit ସୁଧ ସହ reverse କରିବାକୁ ପଡ଼ିବ। ${v.date} ପୂର୍ବରୁ ଦେୟ କରନ୍ତୁ: ${v.link}`,
    fy_end: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance} ବାକି) ଧାରା 15 ର ସମୟସୀମା ପାର କରିଛି। ବର୍ଷ ଶେଷରେ ${v.date} ରେ ଯାଞ୍ଚ କରନ୍ତୁ ଯେ ଏହି ଖର୍ଚ୍ଚର ଯୋଗ୍ୟ କଟୌତି ପ୍ରକୃତ ଦେୟ ବର୍ଷ ପର୍ଯ୍ୟନ୍ତ ଘୁଞ୍ଚିବ କି ନାହିଁ (${v.reference})। ${v.link}`,
  },
  "bn-IN": {
    day45: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} (₹${v.balance} বাকি) গ্রহণের 45 দিন পূর্ণ হবে ${v.date}। ধারা 15-এর সময়সীমা পেরিয়েছে। ${v.link}`,
    form_i: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} (₹${v.balance} বাকি) 45 দিন পেরিয়েছে। MSME-1 যাচাই করুন। নির্দিষ্ট কোম্পানির জন্য সাধারণ জমার তারিখ ${v.date}। ${v.link}`,
    gst_180: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} ${v.date} তারিখে 180 দিন হবে। তখনও বাকি থাকলে CGST rule 37 অনুযায়ী ₹${v.amount} input tax credit সুদসহ reverse করতে হবে। ${v.date}-এর আগে পেমেন্ট করুন: ${v.link}`,
    fy_end: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} (₹${v.balance} বাকি) ধারা 15-এর সময়সীমা পেরিয়েছে। বছরের শেষে ${v.date} তারিখে দেখুন এই খরচের প্রাপ্য ছাড় প্রকৃত অর্থপ্রদানের বছর পর্যন্ত পিছোবে কি না (${v.reference})। ${v.link}`,
  },
};

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function nudgeMessage(
  nudge: Nudge,
  lang: Lang,
  v: { buyer: string; supplier: string; number: string; link: string },
  inv: Inv,
  today?: string,
): { body: string; english: string } {
  if (nudge.id === "due") throw new Error("due-date reminders belong to the ladder");
  const payments = inv.payments?.map((p) => ({ ...p, date: p.date ?? inv.due_date }));
  const balance = settlement({ ...inv, payments }, today).remaining_principal;
  const vars: Vars = { ...v, reference: taxReference(nudge.date), balance: fmt(balance), date: nudge.date, amount: nudge.amount === null ? "-" : fmt(Math.round(nudge.amount)) };
  const english = T["en-IN"][nudge.id](vars);
  const body = (T[lang] ?? T["en-IN"])[nudge.id](vars);
  return { body, english };
}
