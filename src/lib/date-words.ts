import { addDays } from "./legal";

/**
 * Relative promise dates in buyer replies: "agle shukravar tak de dunga",
 * "kal bhej denge", "10 din mein", "month end". English, Hinglish, Hindi,
 * Odia and Bengali. Only used when the reply also talks about paying, so
 * "kal" in a complaint is not read as a promise.
 */
const WEEKDAYS: [number, RegExp][] = [
  [1, /\bmonday\b|\bsom ?v?aa?r\b|सोमवार|ସୋମବାର|সোমবার/u],
  [2, /\btuesday\b|\bmangal ?v?aa?r\b|मंगलवार|ମଙ୍ଗଳବାର|মঙ্গলবার/u],
  [3, /\bwednesday\b|\bbudh ?v?aa?r\b|बुधवार|ବୁଧବାର|বুধবার/u],
  [4, /\bthursday\b|\b(?:guru|brihaspati) ?v?aa?r\b|गुरुवार|बृहस्पतिवार|ଗୁରୁବାର|বৃহস্পতিবার/u],
  [5, /\bfriday\b|\bshukra ?v?aa?r\b|शुक्रवार|ଶୁକ୍ରବାର|শুক্রবার/u],
  [6, /\bsaturday\b|\bshani ?v?aa?r\b|शनिवार|ଶନିବାର|শনিবার/u],
  [0, /\bsunday\b|\bravi ?v?aa?r\b|रविवार|ରବିବାର|রবিবার/u],
];
const PAY = /\bpay\b|paid|payment|paisa|paise|dunga|dungi|denge|de denge|de dunga|bhej|transfer|clear|दूंगा|दूँगा|देंगे|दे दूंगा|भेज|ପଇସା|ଦେବି|ଦେବୁ|ଦେଇଦେବି|দেব|দিয়ে দেব|টাকা|পাঠাব|ଟଙ୍କା|पैसा|भुगतान/u;

export function relativeDate(text: string, today: string): string | null {
  const u = text.toLowerCase();
  if (!PAY.test(u)) return null;
  const n = u.match(/(\d{1,3})\s*(?:days?\b|din\b|दिन|ଦିନ|দিন)/u);
  if (n) return addDays(today, Number(n[1]));
  if (/\bday after tomorrow\b|\bparso\b|परसों|ପରଦିନ|পরশু/u.test(u)) return addDays(today, 2);
  if (/\btomorrow\b|\bkal\b|कल|ଆସନ୍ତାକାଲି|କାଲି|আগামীকাল|কাল/u.test(u)) return addDays(today, 1);
  if (/month[- ]?end|end of (?:the|this) month|mahine ke (?:ant|end|aakhir)|महीने के (?:अंत|आखिर)|ମାସ ଶେଷ|মাসের শেষ/u.test(u)) {
    const [y, m] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  for (const [day, re] of WEEKDAYS) {
    if (!re.test(u)) continue;
    const now = new Date(`${today}T00:00:00Z`).getUTCDay();
    return addDays(today, ((day - now + 7) % 7) || 7);
  }
  return null;
}
