import { addDays, round2, statutoryDueDate } from "./legal";
import type { Lang } from "./templates";

/**
 * Pure parts of the owner's chat with Bakaya: reading "yes"/"no" in four
 * languages and turning extracted sale fields into a draft the owner confirms.
 * Money and the s.15 due date come from code.
 */

const YES = /^(?:haan|haa|ha|han|ji haan|yes|y|ok|okay|confirm|send|1|हाँ|हां|हा|जी|ଜୀ|ହଁ|ହଁ|হ্যাঁ|হ্যা|হাঁ)[\s.!।]*$/iu;
const NO = /^(?:nahi|nahin|na|no|n|cancel|stop|2|नहीं|नही|ना|ନା|ନାହିଁ|না|নাহ)[\s.!।]*$/iu;

export function readConfirm(text: string): "yes" | "no" | null {
  const t = text.trim().toLowerCase();
  if (YES.test(t)) return "yes";
  if (NO.test(t)) return "no";
  return null;
}

export type OwnerDraft = {
  buyer_id: string | null;
  buyer_name: string;
  buyer_language: string;
  items: { description: string; qty: number; unit: string; rate: number }[];
  gst_rate: number;
  acceptance_date: string;
  agreed_due_date: string | null;
  subtotal: number;
  total: number;
  due_date: string;
  transcript: string;
  created_at: string;
};

export function buildDraft(x: {
  buyer_name: string;
  buyer_match_id: string | null;
  buyer_language: string;
  items: { description: string; qty: number; unit: string; rate: number }[];
  gst_rate: number | null;
  delivery_date: string | null;
  agreed_due_date: string | null;
  agreed_credit_days: number | null;
}, opts: { today: string; hasGstin: boolean; transcript: string }): OwnerDraft | null {
  const items = x.items.filter((i) => i.qty > 0 && i.rate > 0 && i.description);
  if (!items.length || !x.buyer_name) return null;
  const gst = opts.hasGstin ? (x.gst_rate ?? 5) : 0;
  const subtotal = round2(items.reduce((s, i) => s + i.qty * i.rate, 0));
  const total = round2(subtotal + (subtotal * gst) / 100);
  const acceptance = x.delivery_date ?? opts.today;
  const agreed = x.agreed_due_date ?? (x.agreed_credit_days ? addDays(acceptance, x.agreed_credit_days) : null);
  return {
    buyer_id: x.buyer_match_id,
    buyer_name: x.buyer_name,
    buyer_language: x.buyer_language,
    items,
    gst_rate: gst,
    acceptance_date: acceptance,
    agreed_due_date: agreed,
    subtotal,
    total,
    due_date: statutoryDueDate(acceptance, agreed).dueDate,
    transcript: opts.transcript,
    created_at: opts.today,
  };
}

const r = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** The confirmation card, in the owner's language. Values are filled by code. */
export function draftText(d: OwnerDraft, lang: Lang): string {
  const lines = d.items.map((i) => `${i.qty} ${i.unit === "pcs" ? "" : i.unit + " "}${i.description} × ${r(i.rate)}`).join(", ");
  const gst = d.gst_rate ? ` + GST ${d.gst_rate}%` : "";
  switch (lang) {
    case "hi-IN":
      return `${d.buyer_name} के लिए invoice: ${lines}${gst} = ${r(d.total)}। देय तारीख ${d.due_date}${d.buyer_id ? "" : " (नया खरीदार)"}। भेजने के लिए HAAN, रद्द करने के लिए NAHI लिखें।`;
    case "od-IN":
      return `${d.buyer_name} ପାଇଁ invoice: ${lines}${gst} = ${r(d.total)}। ଦେୟ ତାରିଖ ${d.due_date}${d.buyer_id ? "" : " (ନୂଆ କ୍ରେତା)"}। ପଠାଇବାକୁ HAAN, ବାତିଲ ପାଇଁ NAHI ଲେଖନ୍ତୁ।`;
    case "bn-IN":
      return `${d.buyer_name}-এর জন্য invoice: ${lines}${gst} = ${r(d.total)}। শেষ তারিখ ${d.due_date}${d.buyer_id ? "" : " (নতুন ক্রেতা)"}। পাঠাতে HAAN, বাতিল করতে NAHI লিখুন।`;
    default:
      return `Invoice for ${d.buyer_name}: ${lines}${gst} = ${r(d.total)}, due ${d.due_date}${d.buyer_id ? "" : " (new buyer)"}. Reply HAAN to send it, NAHI to cancel.`;
  }
}

export function createdText(o: { number: string; total: number; due_date: string; buyer: string }, lang: Lang): string {
  switch (lang) {
    case "hi-IN":
      return `Invoice ${o.number} (${r(o.total)}) ${o.buyer} को भेज दिया। देय तारीख ${o.due_date}; याद दिलाना Bakaya खुद करेगा।`;
    case "od-IN":
      return `Invoice ${o.number} (${r(o.total)}) ${o.buyer} ଙ୍କୁ ପଠାଗଲା। ଦେୟ ତାରିଖ ${o.due_date}; ମନେ ପକାଇବା Bakaya ନିଜେ କରିବ।`;
    case "bn-IN":
      return `Invoice ${o.number} (${r(o.total)}) ${o.buyer}-কে পাঠানো হয়েছে। শেষ তারিখ ${o.due_date}; মনে করানোর কাজ Bakaya নিজেই করবে।`;
    default:
      return `Sent invoice ${o.number} (${r(o.total)}) to ${o.buyer}, due ${o.due_date}. Bakaya will send the reminders.`;
  }
}

export function cancelledText(lang: Lang): string {
  return { "hi-IN": "ठीक है, यह invoice रद्द कर दिया।", "od-IN": "ଠିକ୍ ଅଛି, ଏହି invoice ବାତିଲ କଲୁ।", "bn-IN": "ঠিক আছে, এই invoice বাতিল করা হলো।", "en-IN": "Okay, that invoice is cancelled." }[lang];
}

/** "Same as last time" in English, Hinglish, Hindi, Odia or Bengali. */
const REPEAT = /\b(same as (last|before|previous)|repeat (the )?(last|order)|pichh?li baar (jaisa|wala|jaise)|pichle (order|bill) (jaisa|jaise)|wahi order|wohi order|phir se wahi)\b|पिछली बार (जैसा|वाला)|वही ऑर्डर|फिर से वही|ଆଗ ଥର ପରି|ପୂର୍ବ ପରି|আগের বারের মতো|আগের মতো/iu;

export function isRepeatRequest(text: string) {
  return REPEAT.test(text);
}

/** The buyer named in the message, by the longest name match. */
export function namedBuyer(text: string, buyers: { id: string; name: string; language: string }[]) {
  const lower = text.toLowerCase();
  const hits = buyers.filter((b) => {
    const name = b.name.toLowerCase();
    if (lower.includes(name)) return true;
    const words = name.split(/\s+/).filter((w) => w.length > 2 && !["pvt", "ltd", "the", "and"].includes(w));
    return words.length >= 2 ? lower.includes(words.slice(0, 2).join(" ")) : words.length === 1 && lower.includes(words[0]);
  });
  return hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}
