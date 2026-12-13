import { fmt, type Payment, type Settlement } from "./legal";
import type { Stage } from "./ladder";

export type Lang = "hi-IN" | "od-IN" | "bn-IN" | "en-IN";
export const LANGS: { code: Lang; name: string }[] = [
  { code: "od-IN", name: "Odia" },
  { code: "hi-IN", name: "Hindi" },
  { code: "bn-IN", name: "Bengali" },
  { code: "en-IN", name: "English" },
];
export const langName = (c: string) => LANGS.find((l) => l.code === c)?.name ?? "English";
export const normLang = (c?: string | null): Lang => (LANGS.some((l) => l.code === c) ? (c as Lang) : "en-IN");

export type Vars = { buyer: string; supplier: string; number: string; amount: string; due: string; link: string; interest?: string };

/** The same ledger values fill both spoken and written requests for payment. */
export function collectionVars(invoice: { number: string; due_date: string }, account: Settlement, buyer: string, supplier: string) {
  return {
    buyer, supplier, number: invoice.number, due: invoice.due_date,
    amount: fmt(account.remaining_principal), interest: fmt(account.interest_so_far),
  };
}

export function paymentLines(payments: Payment[]) {
  return payments.map((p) => {
    // Both entries use the due date for interest, not a verified transaction date.
    if (p.method === "retention_held") return `Retention of ₹${fmt(p.amount)} held until its release date and moved to a separate release invoice.`;
    if (p.method === "credit_note") return `Credit note for ₹${fmt(p.amount)} applied from ${p.date} for interest calculations.`;
    if (p.method === "imported") return `Imported payment of ₹${fmt(p.amount)}. Confirm the receipt date.`;
    const label = p.method === "early_discount" ? "Early-payment discount" : "Payment received";
    return `${label} on ${p.date} for ₹${fmt(p.amount)}.`;
  });
}

/** Keep the statutory wording with the same code that supplies the interest amount. */
export function interestNotice(lang: Lang, v: Vars) {
  return {
    "en-IN": `Under the MSMED Act (s.15–16), compound interest at three times the RBI bank rate now applies${v.interest ? ` (₹${v.interest} so far)` : ""}.`,
    "hi-IN": `MSMED Act धारा 15–16 के तहत RBI bank rate के तीन गुना पर चक्रवृद्धि ब्याज लागू है${v.interest ? ` (अब तक ₹${v.interest})` : ""}।`,
    "od-IN": `MSMED Act ଧାରା 15–16 ଅନୁଯାୟୀ RBI bank rate ର ତିନି ଗୁଣ ସୁଧ ଲାଗୁ${v.interest ? ` (ଏପର୍ଯ୍ୟନ୍ତ ₹${v.interest})` : ""}।`,
    "bn-IN": `MSMED Act ধারা 15–16 অনুযায়ী RBI bank rate-এর তিনগুণ চক্রবৃদ্ধি সুদ প্রযোজ্য${v.interest ? ` (এখন পর্যন্ত ₹${v.interest})` : ""}।`,
  }[lang];
}

/**
 * Deterministic fallback wording, used when no model key is configured or a
 * model call fails. See the wording guard in lib/wording-guard.ts.
 */
const T: Record<Lang, Partial<Record<Stage, (v: Vars) => string>>> = {
  "en-IN": {
    invoice_sent: (v) => `Namaste ${v.buyer}, ${v.supplier} has sent invoice ${v.number} for ₹${v.amount}, due on ${v.due}. Pay by UPI here: ${v.link}. Reply STOP to stop reminders.`,
    pre_due_reminder: (v) => `Gentle reminder from ${v.supplier}: invoice ${v.number} for ₹${v.amount} is due on ${v.due}. Pay here: ${v.link}`,
    due_day_reminder: (v) => `${v.buyer}, invoice ${v.number} (₹${v.amount}) from ${v.supplier} is due today. Please pay here: ${v.link}`,
    firm_reminder: (v) => `${v.buyer}, ₹${v.amount} remains due on invoice ${v.number}, due ${v.due}. ${interestNotice("en-IN", v)} Please pay: ${v.link}`,
  },
  "hi-IN": {
    invoice_sent: (v) => `नमस्ते ${v.buyer} जी, ${v.supplier} ने ₹${v.amount} का invoice ${v.number} भेजा है, भुगतान की तारीख ${v.due} है। UPI से भुगतान करें: ${v.link}. Reminder बंद करने के लिए STOP लिखें।`,
    pre_due_reminder: (v) => `${v.supplier} की ओर से याद दिलाना: invoice ${v.number} (₹${v.amount}) की तारीख ${v.due} है। भुगतान करें: ${v.link}`,
    due_day_reminder: (v) => `${v.buyer} जी, ${v.supplier} का invoice ${v.number} (₹${v.amount}) आज देय है। कृपया भुगतान करें: ${v.link}`,
    firm_reminder: (v) => `${v.buyer} जी, invoice ${v.number} की देय तारीख ${v.due} थी। ₹${v.amount} अभी बकाया हैं। ${interestNotice("hi-IN", v)} कृपया भुगतान करें: ${v.link}`,
  },
  "od-IN": {
    invoice_sent: (v) => `ନମସ୍କାର ${v.buyer}, ${v.supplier} ₹${v.amount} ର invoice ${v.number} ପଠାଇଛନ୍ତି, ଦେୟ ତାରିଖ ${v.due}। UPI ରେ ଦେୟ କରନ୍ତୁ: ${v.link}`,
    pre_due_reminder: (v) => `${v.supplier} ଙ୍କ ତରଫରୁ ମନେ ପକାଇବା: invoice ${v.number} (₹${v.amount}) ର ଦେୟ ତାରିଖ ${v.due}। ଦେୟ କରନ୍ତୁ: ${v.link}`,
    due_day_reminder: (v) => `${v.buyer}, ${v.supplier} ଙ୍କ invoice ${v.number} (₹${v.amount}) ଆଜି ଦେୟ। ଦୟାକରି ଦେୟ କରନ୍ତୁ: ${v.link}`,
    firm_reminder: (v) => `${v.buyer}, invoice ${v.number} (₹${v.amount}) ${v.due} ରେ ଦେୟ ଥିଲା, ଏବେ ବି ବାକି ଅଛି। ${interestNotice("od-IN", v)} ଦେୟ କରନ୍ତୁ: ${v.link}`,
  },
  "bn-IN": {
    invoice_sent: (v) => `নমস্কার ${v.buyer}, ${v.supplier} ₹${v.amount}-এর invoice ${v.number} পাঠিয়েছেন, শেষ তারিখ ${v.due}। UPI-তে পেমেন্ট করুন: ${v.link}`,
    pre_due_reminder: (v) => `${v.supplier}-এর পক্ষ থেকে মনে করিয়ে দেওয়া: invoice ${v.number} (₹${v.amount}) শেষ তারিখ ${v.due}। পেমেন্ট: ${v.link}`,
    due_day_reminder: (v) => `${v.buyer}, ${v.supplier}-এর invoice ${v.number} (₹${v.amount}) আজ দেয়। অনুগ্রহ করে পেমেন্ট করুন: ${v.link}`,
    firm_reminder: (v) => `${v.buyer}, invoice ${v.number} (₹${v.amount}) ${v.due} তারিখে দেয় ছিল, এখনও বাকি। ${interestNotice("bn-IN", v)} পেমেন্ট করুন: ${v.link}`,
  },
};

const INTL: Record<Lang, string> = { "en-IN": "en-IN", "hi-IN": "hi-IN", "od-IN": "or-IN", "bn-IN": "bn-IN" };

/** "8 December 2026" in the buyer's language; anything that is not a yyyy-mm-dd date passes through. */
export function spokenDate(value: string, lang: Lang): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat(INTL[lang] ?? "en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

export function templateMessage(stage: Stage, lang: Lang, vars: Vars): string {
  const v = { ...vars, due: spokenDate(vars.due, lang) };
  const f = T[lang]?.[stage] ?? T["en-IN"][stage];
  return f ? f(v) : `${v.supplier}: invoice ${v.number} for ₹${v.amount}. ${v.link}`;
}

/** Opening line of the AI call. Discloses it is automated (consent + telecom rules). */
export function callOpening(lang: Lang, vars: { buyer: string; supplier: string; number: string; amount: string; due: string; owner?: string }): string {
  const v = { ...vars, due: spokenDate(vars.due, lang) };
  switch (lang) {
    case "hi-IN":
      return `नमस्ते ${v.buyer} जी, मैं ${v.supplier} की ओर से एक automated assistant${v.owner ? `, ${v.owner} की आवाज़ में` : ""} बोल रही हूँ। Invoice ${v.number} की देय तारीख ${v.due} थी और ₹${v.amount} अभी बकाया हैं। क्या आप बता सकते हैं कि भुगतान कब तक हो जाएगा? अगर आप किसी इंसान से बात करना चाहें, तो बताइए।`;
    case "od-IN":
      return `ନମସ୍କାର ${v.buyer}, ମୁଁ ${v.supplier} ଙ୍କ ତରଫରୁ ଏକ automated assistant କହୁଛି। Invoice ${v.number} ର ଦେୟ ତାରିଖ ${v.due} ଥିଲା। ଏବେ ₹${v.amount} ବାକି ଅଛି। ଆପଣ କେବେ ଦେୟ କରିବେ କହିପାରିବେ କି?`;
    case "bn-IN":
      return `নমস্কার ${v.buyer}, আমি ${v.supplier}-এর পক্ষ থেকে একজন automated assistant${v.owner ? `, ${v.owner}-এর কণ্ঠে` : ""} বলছি। Invoice ${v.number} এর শেষ তারিখ ছিল ${v.due}। এখন ₹${v.amount} বাকি আছে। কবে পেমেন্ট করবেন জানাতে পারবেন?`;
    default:
      return `Hello ${v.buyer}, this is an automated assistant${v.owner ? ` speaking in ${v.owner}’s voice` : ""} calling on behalf of ${v.supplier}. The balance on invoice ${v.number}, due ${v.due}, is ₹${v.amount}. Could you tell me when the payment will be made? If you would like a call back from a person, just say so.`;
  }
}
