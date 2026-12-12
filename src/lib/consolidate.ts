/**
 * One message per buyer per run. When a buyer has several invoices with a
 * reminder due on the same run, or one invoice with several steps due at once
 * (after a gap), Bakaya sends one message instead of a burst. Pure helpers and
 * fixed wording; amounts written by code.
 */
import type { Lang } from "./templates";

export type Due = { invoiceId: string; buyerId: string; stepId: string; seq: number; stage: string };

/**
 * Groups due message steps by buyer. Per invoice, only the latest step is
 * sent; earlier ones are superseded (marked done without a message).
 */
export function planMessages(due: Due[]) {
  const byBuyer = new Map<string, Map<string, Due[]>>();
  for (const d of due) {
    const inv = byBuyer.get(d.buyerId) ?? new Map<string, Due[]>();
    inv.set(d.invoiceId, [...(inv.get(d.invoiceId) ?? []), d]);
    byBuyer.set(d.buyerId, inv);
  }
  return [...byBuyer.entries()].map(([buyerId, invs]) => {
    const send: Due[] = [];
    const superseded: { step: Due; by: Due }[] = [];
    for (const steps of invs.values()) {
      const sorted = [...steps].sort((a, b) => a.seq - b.seq);
      const last = sorted[sorted.length - 1];
      send.push(last);
      for (const s of sorted.slice(0, -1)) superseded.push({ step: s, by: last });
    }
    return { buyerId, send, superseded, combined: send.length > 1 };
  });
}

export type Line = { number: string; balance: number; due: string; daysLate: number; link: string };

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function combinedMessage(lang: Lang, v: { buyer: string; supplier: string; lines: Line[]; portal?: string }): string {
  const total = fmt(v.lines.reduce((s, l) => s + l.balance, 0));
  const anyLate = v.lines.some((l) => l.daysLate > 0);
  const n = v.lines.length;
  const all = v.portal ? `\n${{ "hi-IN": "सभी invoices एक जगह", "od-IN": "ସବୁ invoice ଗୋଟିଏ ସ୍ଥାନରେ", "bn-IN": "সব invoice এক জায়গায়", "en-IN": "All invoices in one place" }[lang]}: ${v.portal}` : "";
  const list = (late: (d: number) => string, due: string) => v.lines.map((l) => `• ${l.number}: ₹${fmt(l.balance)}, ${due} ${l.due}${l.daysLate > 0 ? ` (${late(l.daysLate)})` : ""} ${l.link}`).join("\n");
  switch (lang) {
    case "hi-IN":
      return `${v.buyer} जी, ${v.supplier} के ${n} invoices बकाया हैं, कुल ₹${total}:\n${list((d) => `${d} दिन देर`, "तारीख")}${anyLate ? "\nदेर वाली रकम पर MSMED Act धारा 15–16 के तहत ब्याज लागू है।" : ""}${all}\nReminder बंद करने के लिए STOP लिखें।`;
    case "od-IN":
      return `${v.buyer}, ${v.supplier} ଙ୍କ ${n} ଟି invoice ବାକି, ମୋଟ ₹${total}:\n${list((d) => `${d} ଦିନ ବିଳମ୍ବ`, "ତାରିଖ")}${anyLate ? "\nବିଳମ୍ବିତ ରାଶି ଉପରେ MSMED Act ଧାରା 15–16 ଅନୁଯାୟୀ ସୁଧ ଲାଗୁ।" : ""}${all}\nବନ୍ଦ କରିବାକୁ STOP ଲେଖନ୍ତୁ।`;
    case "bn-IN":
      return `${v.buyer}, ${v.supplier}-এর ${n}টি invoice বাকি, মোট ₹${total}:\n${list((d) => `${d} দিন দেরি`, "শেষ তারিখ")}${anyLate ? "\nদেরির অঙ্কে MSMED Act ধারা 15–16 অনুযায়ী সুদ প্রযোজ্য।" : ""}${all}\nবন্ধ করতে STOP লিখুন।`;
    default:
      return `${v.buyer}, ${n} invoices from ${v.supplier} are open, ₹${total} in all:\n${list((d) => `${d} days late`, "due")}${anyLate ? "\nInterest under MSMED Act s.15–16 applies to the overdue amounts." : ""}${all}\nReply STOP to stop reminders.`;
  }
}
