/**
 * Settlement offers. The owner offers to waive some s.16 interest if the buyer
 * pays by a date (the bands come from insights.settlementBand). Until accepted
 * it is only an offer: if the date passes unpaid, the full claim stands and the
 * ladder resumes. Pure helpers and fixed wording; amounts written by code.
 */
import type { Lang } from "./templates";

export type Offer = {
  option: "fast" | "middle";
  principal: number;
  interest_included: number;
  interest_waived: number;
  amount: number;
  pay_by: string;
  made_on: string;
  status: "open" | "accepted" | "expired" | "withdrawn";
  closed_on?: string;
};

export function offerOpen(offer: Offer | null | undefined, today: string, balance = offer?.principal): boolean {
  return Boolean(offer && offer.status === "open" && today <= offer.pay_by && offer.principal === balance);
}

export function offerExpired(offer: Offer | null | undefined, today: string): boolean {
  return Boolean(offer && offer.status === "open" && today > offer.pay_by);
}

/** Splits an offer payment: principal first, the rest is interest received. */
export function splitOfferPayment(offer: Offer, balance: number, paid: number) {
  if (paid !== offer.amount || balance !== offer.principal) return null;
  const principal = Math.min(balance, paid);
  const interest = Math.max(0, Math.round((paid - principal) * 100) / 100);
  return { principal: Math.round(principal * 100) / 100, interest_received: interest };
}

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function offerMessage(lang: Lang, v: { buyer: string; supplier: string; number: string; amount: number; waived: number; payBy: string; link: string }): string {
  const a = fmt(v.amount);
  const w = fmt(v.waived);
  switch (lang) {
    case "hi-IN":
      return `${v.buyer} जी, ${v.supplier} का प्रस्ताव: invoice ${v.number} के लिए ${v.payBy} तक ₹${a} भुगतान करें, तो ₹${w} का ब्याज माफ़ होगा। तारीख के बाद पूरा दावा ब्याज सहित लागू रहेगा। भुगतान करें: ${v.link}`;
    case "od-IN":
      return `${v.buyer}, ${v.supplier} ଙ୍କ ପ୍ରସ୍ତାବ: invoice ${v.number} ପାଇଁ ${v.payBy} ସୁଦ୍ଧା ₹${a} ଦେୟ କଲେ ₹${w} ସୁଧ ଛାଡ଼ ହେବ। ତାରିଖ ପରେ ପୂରା ଦାବି ସୁଧ ସହ ଲାଗୁ ରହିବ। ଦେୟ କରନ୍ତୁ: ${v.link}`;
    case "bn-IN":
      return `${v.buyer}, ${v.supplier}-এর প্রস্তাব: invoice ${v.number}-এর জন্য ${v.payBy}-এর মধ্যে ₹${a} পেমেন্ট করলে ₹${w} সুদ মকুব হবে। তারিখের পরে সুদসহ পুরো দাবি বহাল থাকবে। পেমেন্ট করুন: ${v.link}`;
    default:
      return `${v.buyer}, an offer from ${v.supplier}: pay ₹${a} for invoice ${v.number} by ${v.payBy} and ₹${w} of statutory interest is waived. After that date the full claim with interest stands. Pay here: ${v.link}`;
  }
}
