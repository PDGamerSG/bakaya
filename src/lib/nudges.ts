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
 * - s.43B(h), Form I and the day-45 notice apply only when the supplier is an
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

type Vars = { buyer: string; supplier: string; number: string; balance: string; date: string; amount: string; link: string };

const T: Record<Lang, Record<Exclude<DeadlineId, "due">, (v: Vars) => string>> = {
  "en-IN": {
    day45: (v) => `${v.buyer}, invoice ${v.number} from ${v.supplier} (₹${v.balance} unpaid) crosses 45 days on ${v.date}. After that date the amount is not deductible for your business this year under Income-tax s.43B(h) until paid, and company buyers must report it in MSME Form I. Paying before ${v.date} avoids both: ${v.link}`,
    form_i: (v) => `${v.buyer}, MSME Form I is due on ${v.date}. Invoice ${v.number} from ${v.supplier} (₹${v.balance}) is unpaid beyond 45 days, so the company must list it with the reason for delay. Paying before the period closes keeps it off the return: ${v.link}`,
    gst_180: (v) => `${v.buyer}, invoice ${v.number} from ${v.supplier} reaches 180 days on ${v.date}. If it is still unpaid, CGST rule 37 requires you to reverse the input tax credit of ₹${v.amount}, with interest. Pay before ${v.date} to keep the credit: ${v.link}`,
    fy_end: (v) => `${v.buyer}, the financial year ends on ${v.date}. Invoice ${v.number} from ${v.supplier} (₹${v.balance}) is past the MSMED Act time limit; if it is unpaid on ${v.date}, s.43B(h) disallows the expense for this year (about ₹${v.amount} of extra tax). Pay here: ${v.link}`,
  },
  "hi-IN": {
    day45: (v) => `${v.buyer} जी, ${v.supplier} का invoice ${v.number} (₹${v.balance} बकाया) ${v.date} को 45 दिन पार कर लेगा। उसके बाद Income-tax धारा 43B(h) के तहत यह खर्च भुगतान होने तक इस साल deductible नहीं रहेगा, और company buyers को इसे MSME Form I में दिखाना होगा। ${v.date} से पहले भुगतान करें: ${v.link}`,
    form_i: (v) => `${v.buyer} जी, MSME Form I की तारीख ${v.date} है। ${v.supplier} का invoice ${v.number} (₹${v.balance}) 45 दिन से ज़्यादा बकाया है, इसलिए company को इसे देरी के कारण के साथ दिखाना होगा। भुगतान करें: ${v.link}`,
    gst_180: (v) => `${v.buyer} जी, ${v.supplier} का invoice ${v.number} ${v.date} को 180 दिन का हो जाएगा। तब तक भुगतान न होने पर CGST rule 37 के तहत ₹${v.amount} का input tax credit ब्याज सहित reverse करना होगा। ${v.date} से पहले भुगतान करें: ${v.link}`,
    fy_end: (v) => `${v.buyer} जी, वित्त वर्ष ${v.date} को समाप्त हो रहा है। ${v.supplier} का invoice ${v.number} (₹${v.balance}) MSMED Act की समय-सीमा पार कर चुका है; ${v.date} तक भुगतान न होने पर धारा 43B(h) के तहत यह खर्च इस साल disallow होगा (लगभग ₹${v.amount} अतिरिक्त tax)। भुगतान करें: ${v.link}`,
  },
  "od-IN": {
    day45: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance} ବାକି) ${v.date} ରେ 45 ଦିନ ପାର କରିବ। ତା’ପରେ Income-tax ଧାରା 43B(h) ଅନୁଯାୟୀ ଦେୟ ନହେବା ପର୍ଯ୍ୟନ୍ତ ଏହି ଖର୍ଚ୍ଚ ଏ ବର୍ଷ deductible ହେବ ନାହିଁ, ଏବଂ company buyer ଙ୍କୁ MSME Form I ରେ ଦେଖାଇବାକୁ ପଡ଼ିବ। ${v.date} ପୂର୍ବରୁ ଦେୟ କରନ୍ତୁ: ${v.link}`,
    form_i: (v) => `${v.buyer}, MSME Form I ର ତାରିଖ ${v.date}। ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance}) 45 ଦିନରୁ ଅଧିକ ବାକି ଅଛି, ତେଣୁ company ଏହାକୁ ବିଳମ୍ବର କାରଣ ସହ ଦେଖାଇବା ଆବଶ୍ୟକ। ଦେୟ କରନ୍ତୁ: ${v.link}`,
    gst_180: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} ${v.date} ରେ 180 ଦିନ ହେବ। ସେତେବେଳେ ବି ବାକି ରହିଲେ CGST rule 37 ଅନୁଯାୟୀ ₹${v.amount} input tax credit ସୁଧ ସହ reverse କରିବାକୁ ପଡ଼ିବ। ${v.date} ପୂର୍ବରୁ ଦେୟ କରନ୍ତୁ: ${v.link}`,
    fy_end: (v) => `${v.buyer}, ଆର୍ଥିକ ବର୍ଷ ${v.date} ରେ ଶେଷ ହେଉଛି। ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.balance}) MSMED Act ସମୟସୀମା ପାର କରିଛି; ${v.date} ସୁଦ୍ଧା ଦେୟ ନହେଲେ ଧାରା 43B(h) ଅନୁଯାୟୀ ଏ ବର୍ଷ ଖର୍ଚ୍ଚ disallow ହେବ (ପ୍ରାୟ ₹${v.amount} ଅତିରିକ୍ତ tax)। ଦେୟ କରନ୍ତୁ: ${v.link}`,
  },
  "bn-IN": {
    day45: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} (₹${v.balance} বাকি) ${v.date} তারিখে 45 দিন পার করবে। তারপর Income-tax ধারা 43B(h) অনুযায়ী পেমেন্ট না হওয়া পর্যন্ত এই খরচ এ বছর deductible থাকবে না, এবং company buyer-দের MSME Form I-এ দেখাতে হবে। ${v.date}-এর আগে পেমেন্ট করুন: ${v.link}`,
    form_i: (v) => `${v.buyer}, MSME Form I-এর শেষ তারিখ ${v.date}। ${v.supplier}-এর invoice ${v.number} (₹${v.balance}) 45 দিনের বেশি বাকি, তাই company-কে দেরির কারণসহ এটি দেখাতে হবে। পেমেন্ট করুন: ${v.link}`,
    gst_180: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} ${v.date} তারিখে 180 দিন হবে। তখনও বাকি থাকলে CGST rule 37 অনুযায়ী ₹${v.amount} input tax credit সুদসহ reverse করতে হবে। ${v.date}-এর আগে পেমেন্ট করুন: ${v.link}`,
    fy_end: (v) => `${v.buyer}, আর্থিক বছর ${v.date} তারিখে শেষ হচ্ছে। ${v.supplier}-এর invoice ${v.number} (₹${v.balance}) MSMED Act-এর সময়সীমা পার করেছে; ${v.date}-এর মধ্যে পেমেন্ট না হলে ধারা 43B(h) অনুযায়ী এ বছর খরচ disallow হবে (প্রায় ₹${v.amount} অতিরিক্ত tax)। পেমেন্ট করুন: ${v.link}`,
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
  const vars: Vars = { ...v, balance: fmt(balance), date: nudge.date, amount: nudge.amount === null ? "-" : fmt(Math.round(nudge.amount)) };
  const english = T["en-IN"][nudge.id](vars);
  const body = (T[lang] ?? T["en-IN"])[nudge.id](vars);
  return { body, english };
}
