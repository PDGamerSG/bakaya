import { round2 } from "./legal";
import type { Lang } from "./templates";

/**
 * "Kalinga ne aaj 20 hazaar cash diya": the owner reports money received.
 * Code reads the amount and the buyer, allocates it to the buyer's oldest open
 * invoices first and shows the split for a HAAN before anything is recorded.
 */

export type PaymentDraft = {
  type: "payment";
  buyer_id: string;
  buyer_name: string;
  amount: number;
  mode: "cash" | "upi" | "bank" | "cheque";
  allocations: { invoice_id: string; number: string; amount: number; clears: boolean }[];
  unallocated: number;
  paid_on: string;
  transcript: string;
  created_at: string;
};

const DIGITS: Record<string, string> = {};
["०१२३४५६७८९", "୦୧୨୩୪୫୬୭୮୯", "০১২৩৪৫৬৭৮৯"].forEach((set) => [...set].forEach((ch, i) => (DIGITS[ch] = String(i))));
const toAscii = (s: string) => s.replace(/[०-९୦-୯০-৯]/g, (c) => DIGITS[c] ?? c);

// Money-received words: English, Hinglish, Hindi, Odia, Bengali.
const RECEIVED = /\b(paid|received|got|gave|payment|diya|diye|de diya|de diye|mila|mile|mil gaya|jama|bhej diya|bheja|transfer)\b|दिया|दिए|दी|मिला|मिले|जमा|भेजा|ଦେଲେ|ଦେଇଛନ୍ତି|ପାଇଲି|ମିଳିଲା|ଜମା|দিয়েছে|দিল|পেয়েছি|পেলাম|জমা/iu;
// A sale mentions items with a rate; keep those for the invoice path.
const SALE = /\b(each|per|rate|bheja maal|sent \d+|becha|bechi|sold)\b|प्रति|हर एक|ପ୍ରତି|প্রতি/iu;
const UNIT = /(lakh|lac|लाख|ଲକ୍ଷ|লাখ|k(?![a-z])|hazaar|hazar|hajar|thousand|हज़ार|हजार|ହଜାର|হাজার)?/iu;

export function readAmount(text: string): number | null {
  const t = toAscii(text).replace(/(\d),(?=\d)/g, "$1");
  const re = new RegExp(String.raw`(?:₹|rs\.?|inr|rupees?)?\s*(\d+(?:\.\d+)?)\s*` + UNIT.source, "giu");
  let best: number | null = null;
  for (const m of t.matchAll(re)) {
    const n = Number(m[1]);
    const unit = (m[2] ?? "").toLowerCase();
    const mult = /lakh|lac|लाख|ଲକ୍ଷ|লাখ/u.test(unit) ? 100000 : unit ? 1000 : 1;
    const value = round2(n * mult);
    // Bare small numbers are usually dates ("aaj 5 tarikh"), not rupees.
    if (mult === 1 && value < 100 && !/₹|rs|inr|rupee/i.test(m[0])) continue;
    if (best === null || value > best) best = value;
  }
  return best;
}

export function readMode(text: string): PaymentDraft["mode"] {
  if (/cheque|check|चेक|ଚେକ|চেক/iu.test(text)) return "cheque";
  if (/upi|gpay|phonepe|paytm|google pay/iu.test(text)) return "upi";
  if (/neft|rtgs|imps|bank|account|खाते|ଖାତା|অ্যাকাউন্ট/iu.test(text)) return "bank";
  return "cash";
}

export function isPaymentReport(text: string) {
  return RECEIVED.test(text) && !SALE.test(text) && readAmount(text) !== null;
}

/** Oldest due first. Amounts never exceed what is open on each invoice. */
export function allocate(amount: number, open: { invoice_id: string; number: string; due_date: string; balance: number }[]) {
  let left = round2(amount);
  const allocations: PaymentDraft["allocations"] = [];
  for (const inv of [...open].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.number.localeCompare(b.number))) {
    if (left <= 0) break;
    if (inv.balance <= 0) continue;
    const take = round2(Math.min(left, inv.balance));
    allocations.push({ invoice_id: inv.invoice_id, number: inv.number, amount: take, clears: take >= inv.balance - 0.005 });
    left = round2(left - take);
  }
  return { allocations, unallocated: Math.max(0, left) };
}

const r = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const MODE: Record<Lang, Record<PaymentDraft["mode"], string>> = {
  "en-IN": { cash: "cash", upi: "UPI", bank: "bank transfer", cheque: "cheque" },
  "hi-IN": { cash: "नकद", upi: "UPI", bank: "बैंक", cheque: "चेक" },
  "od-IN": { cash: "ନଗଦ", upi: "UPI", bank: "ବ୍ୟାଙ୍କ", cheque: "ଚେକ" },
  "bn-IN": { cash: "নগদ", upi: "UPI", bank: "ব্যাংক", cheque: "চেক" },
};

export function paymentDraftText(d: PaymentDraft, lang: Lang): string {
  const split = d.allocations.map((a) => `${a.number} ${r(a.amount)}${a.clears ? " ✓" : ""}`).join(", ");
  const extra = d.unallocated > 0 ? { "en-IN": ` ${r(d.unallocated)} is more than what is open and will not be recorded.`, "hi-IN": ` ${r(d.unallocated)} बकाया से ज़्यादा है, दर्ज नहीं होगा।`, "od-IN": ` ${r(d.unallocated)} ବାକିଠାରୁ ଅଧିକ, ଲେଖାଯିବ ନାହିଁ।`, "bn-IN": ` ${r(d.unallocated)} বকেয়ার বেশি, লেখা হবে না।` }[lang] : "";
  const mode = MODE[lang][d.mode];
  switch (lang) {
    case "hi-IN":
      return `${d.buyer_name} से ${r(d.amount)} ${mode}: ${split}.${extra} दर्ज करने के लिए HAAN, रद्द करने के लिए NAHI लिखें।`;
    case "od-IN":
      return `${d.buyer_name} ଙ୍କଠାରୁ ${r(d.amount)} ${mode}: ${split}.${extra} ଲେଖିବାକୁ HAAN, ବାତିଲ ପାଇଁ NAHI ଲେଖନ୍ତୁ।`;
    case "bn-IN":
      return `${d.buyer_name}-এর থেকে ${r(d.amount)} ${mode}: ${split}.${extra} লিখতে HAAN, বাতিল করতে NAHI লিখুন।`;
    default:
      return `${r(d.amount)} ${mode} from ${d.buyer_name}, oldest invoice first: ${split}.${extra} Reply HAAN to record it, NAHI to cancel.`;
  }
}

export function paymentRecordedText(d: PaymentDraft, lang: Lang): string {
  const total = r(round2(d.amount - d.unallocated));
  const nums = d.allocations.map((a) => a.number).join(", ");
  const cleared = d.allocations.filter((a) => a.clears).length;
  switch (lang) {
    case "hi-IN":
      return `${d.buyer_name} का ${total} दर्ज हो गया (${nums})।${cleared ? ` ${cleared} invoice पूरे चुकता।` : ""} बाकी पर ब्याज नए balance से गिना जाएगा।`;
    case "od-IN":
      return `${d.buyer_name} ଙ୍କ ${total} ଲେଖାଗଲା (${nums})।${cleared ? ` ${cleared}ଟି invoice ପୂରା ଶୁଝିଲା।` : ""} ବାକି ଉପରେ ସୁଧ ନୂଆ balance ରୁ ଗଣାଯିବ।`;
    case "bn-IN":
      return `${d.buyer_name}-এর ${total} লেখা হলো (${nums})।${cleared ? ` ${cleared}টি invoice পুরো শোধ।` : ""} বাকির সুদ নতুন balance থেকে গোনা হবে।`;
    default:
      return `Recorded ${total} from ${d.buyer_name} (${nums}).${cleared ? ` ${cleared} invoice${cleared === 1 ? "" : "s"} now fully paid.` : ""} Interest on the rest runs on the new balance.`;
  }
}

export function noOpenText(buyer: string, lang: Lang) {
  return { "en-IN": `${buyer} has no open invoice to record this against.`, "hi-IN": `${buyer} का कोई खुला invoice नहीं है।`, "od-IN": `${buyer} ଙ୍କ କୌଣସି ଖୋଲା invoice ନାହିଁ।`, "bn-IN": `${buyer}-এর কোনো খোলা invoice নেই।` }[lang];
}
