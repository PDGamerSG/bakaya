/**
 * Builds the Bakaya intake dataset: spoken-style sale descriptions from small
 * Indian suppliers paired with the invoice fields they should produce.
 *
 * Languages and styles: Hindi (Devanagari and romanised Hinglish), Odia (script
 * and romanised Odia-English), Bengali (script and romanised), Indian English.
 * Numbers appear as digits, Indian number words ("dedh lakh", "pandrah sau") and
 * lakh notation. Dates appear as relative phrases ("kal", "parso", "30 din ka
 * udhaar") resolved against a fixed "today".
 *
 * Output: data/intake/train.jsonl and data/intake/test.jsonl (80/20 split by a
 * seeded shuffle). Deterministic: the same seed gives the same files.
 *
 *   pnpm tsx scripts/build-intake-dataset.ts [count=1250] [seed=2026]
 */
import { mkdirSync, writeFileSync } from "node:fs";

const COUNT = Number(process.argv[2] ?? 1250);
let seed = Number(process.argv[3] ?? 2026);
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

const TODAY = "2026-12-12";
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86400000).toISOString().slice(0, 10);

type Product = { en: string; hi: string; od: string; bn: string; unit: string; units: Record<"hi" | "od" | "bn", string>; rates: number[] };
const PRODUCTS: Product[] = [
  { en: "Sambalpuri cotton sarees", hi: "संबलपुरी कॉटन साड़ी", od: "ସମ୍ବଲପୁରୀ କଟନ ଶାଢ଼ୀ", bn: "সম্বলপুরী সুতির শাড়ি", unit: "pcs", units: { hi: "पीस", od: "ଖଣ୍ଡ", bn: "পিস" }, rates: [1200, 1500, 1850, 2200] },
  { en: "handloom dupattas", hi: "हैंडलूम दुपट्टे", od: "ହ୍ୟାଣ୍ଡଲୁମ ଦୁପଟ୍ଟା", bn: "তাঁতের ওড়না", unit: "pcs", units: { hi: "पीस", od: "ଖଣ୍ଡ", bn: "পিস" }, rates: [350, 420, 500] },
  { en: "MS angle iron", hi: "एमएस एंगल", od: "ଏମଏସ ଆଙ୍ଗଲ", bn: "এমএস অ্যাঙ্গেল", unit: "kg", units: { hi: "किलो", od: "କିଲୋ", bn: "কেজি" }, rates: [62, 65, 70] },
  { en: "fabricated gate", hi: "फैब्रिकेटेड गेट", od: "ଫ୍ୟାବ୍ରିକେଟେଡ ଗେଟ", bn: "তৈরি গেট", unit: "pcs", units: { hi: "पीस", od: "ଖଣ୍ଡ", bn: "পিস" }, rates: [15000, 18500, 22000] },
  { en: "printed cartons", hi: "प्रिंटेड कार्टन", od: "ପ୍ରିଣ୍ଟେଡ କାର୍ଟନ", bn: "ছাপানো কার্টন", unit: "pcs", units: { hi: "पीस", od: "ଖଣ୍ଡ", bn: "পিস" }, rates: [12, 18, 25] },
  { en: "cashew kernels", hi: "काजू", od: "କାଜୁ", bn: "কাজু", unit: "kg", units: { hi: "किलो", od: "କିଲୋ", bn: "কেজি" }, rates: [720, 780, 850] },
  { en: "terracotta pots", hi: "टेराकोटा गमले", od: "ଟେରାକୋଟା ଗମଲା", bn: "পোড়ামাটির টব", unit: "pcs", units: { hi: "पीस", od: "ଖଣ୍ଡ", bn: "পিস" }, rates: [90, 120, 150] },
  { en: "brass utensils", hi: "पीतल के बर्तन", od: "ପିତ୍ତଳ ବାସନ", bn: "পিতলের বাসন", unit: "kg", units: { hi: "किलो", od: "କିଲୋ", bn: "কেজি" }, rates: [650, 700, 760] },
];
const QTYS = [10, 20, 25, 40, 50, 60, 80, 100, 120, 150, 200, 250, 500];
const BUYERS = ["Shree Ram Textiles", "Bharat Garments", "Puri Saree Emporium", "Eastern Steel Structures", "Maa Tarini Traders", "Kalinga Builders", "Ganguly Packaging", "Jagannath Stores", "Sai Krupa Enterprises", "Utkal Cashew Exports"];

// Indian number words for amounts that occur in the data (romanised Hindi).
const HI_WORDS: Record<number, string> = {
  1: "ek", 2: "do", 3: "teen", 4: "chaar", 6: "chhe", 10: "das", 12: "baarah", 18: "atharah", 20: "bees", 25: "pachees", 40: "chaalis", 50: "pachaas", 60: "saath", 62: "baasath", 65: "painsath", 70: "sattar", 80: "assi",
  90: "nabbe", 100: "sau", 120: "ek sau bees", 150: "dedh sau", 200: "do sau", 250: "dhaai sau", 350: "saadhe teen sau", 420: "chaar sau bees", 500: "paanch sau",
  650: "saadhe chhe sau", 700: "saat sau", 720: "saat sau bees", 760: "saat sau saath", 780: "saat sau assi", 850: "aath sau pachaas", 1200: "baarah sau",
  1500: "pandrah sau", 1850: "atharah sau pachaas", 2200: "baaees sau", 15000: "pandrah hazaar", 18500: "saadhe atharah hazaar", 22000: "baaees hazaar",
};

type Lang = "hi-IN" | "od-IN" | "bn-IN" | "en-IN";
type Style = "native" | "romanised" | "english";

function relDate(lang: Lang, style: Style, daysAgo: number): string {
  const map: Record<string, Record<number, string>> = {
    "hi-native": { 0: "आज", 1: "कल", 2: "दो दिन पहले", 7: "पिछले हफ्ते" },
    "hi-romanised": { 0: "aaj", 1: "kal", 2: "do din pehle", 7: "pichhle hafte" },
    "od-native": { 0: "ଆଜି", 1: "କାଲି", 2: "ଦୁଇ ଦିନ ତଳେ", 7: "ଗତ ସପ୍ତାହ" },
    "od-romanised": { 0: "aaji", 1: "kali", 2: "dui dina tale", 7: "gata saptaha" },
    "bn-native": { 0: "আজ", 1: "গতকাল", 2: "দুদিন আগে", 7: "গত সপ্তাহে" },
    "bn-romanised": { 0: "aaj", 1: "kal", 2: "dudin age", 7: "goto shoptahe" },
    "en-english": { 0: "today", 1: "yesterday", 2: "two days ago", 7: "last week" },
  };
  return map[`${lang.slice(0, 2)}-${style}`][daysAgo];
}

function credit(lang: Lang, style: Style, days: number | null): string {
  if (days === null) return "";
  const k = `${lang.slice(0, 2)}-${style}`;
  const t: Record<string, string> = {
    "hi-native": `${days} दिन का उधार है।`,
    "hi-romanised": `${days} din ka udhaar hai.`,
    "od-native": `${days} ଦିନ ଧାର।`,
    "od-romanised": `${days} dina dhaara.`,
    "bn-native": `${days} দিনের ধার।`,
    "bn-romanised": `${days} diner dhaar.`,
    "en-english": `Credit of ${days} days.`,
  };
  return " " + t[k];
}

function num(n: number, lang: Lang, style: Style): string {
  if (style === "romanised" && lang === "hi-IN" && HI_WORDS[n] && rnd() < 0.5) return HI_WORDS[n];
  if (n >= 100000 && rnd() < 0.5) return `${(n / 100000).toString()} lakh`;
  return n.toLocaleString("en-IN");
}

function utter(lang: Lang, style: Style, buyer: string, items: { p: Product; qty: number; rate: number }[], daysAgo: number, creditDays: number | null, gst: number | null, sayTotal: number | null) {
  const when = relDate(lang, style, daysAgo);
  const L = lang.slice(0, 2) as "hi" | "od" | "bn" | "en";
  const parts = items.map(({ p, qty, rate }) => {
    const q = num(qty, lang, style);
    const r = num(rate, lang, style);
    if (L === "en") return `${q} ${p.unit === "kg" ? "kg" : ""} ${p.en} at ${r} rupees ${p.unit === "kg" ? "a kg" : "each"}`.replace(/\s+/g, " ");
    if (style === "native") {
      const name = p[L];
      const unit = p.units[L];
      if (L === "hi") return `${q} ${unit} ${name}, ${r} रुपये ${p.unit === "kg" ? "किलो" : "पीस"} के भाव से`;
      if (L === "od") return `${q} ${unit} ${name}, ${p.unit === "kg" ? "କିଲୋ" : "ଖଣ୍ଡ"} ପିଛା ${r} ଟଙ୍କା`;
      return `${q} ${unit} ${name}, ${p.unit === "kg" ? "কেজি" : "পিস"} প্রতি ${r} টাকা`;
    }
    if (L === "hi") return `${q} ${p.unit === "kg" ? "kilo" : "piece"} ${p.en}, ${r} rupaye ${p.unit === "kg" ? "kilo" : "piece"}`;
    if (L === "od") return `${q} ${p.unit === "kg" ? "kilo" : "khanda"} ${p.en}, ${p.unit === "kg" ? "kilo" : "khanda"} pichha ${r} tanka`;
    return `${q} ${p.unit === "kg" ? "kg" : "piece"} ${p.en}, ${p.unit === "kg" ? "kg" : "piece"} proti ${r} taka`;
  });
  const list = parts.join(L === "en" ? " and " : ", ");
  const gstTxt = gst === null ? "" : L === "en" ? ` Plus ${gst} percent GST.` : style === "native" && L === "hi" ? ` ${gst} प्रतिशत GST अलग से।` : ` GST ${gst} percent.`;
  const totalTxt = sayTotal === null ? "" : L === "en" ? ` Total comes to ${num(sayTotal, lang, style)}.` : ` Total ${num(sayTotal, lang, style)}.`;
  const tpl: Record<string, string> = {
    "hi-native": `${when} ${buyer} को ${list} भेजा।${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "hi-romanised": `${when} ${buyer} ko ${list} bheja.${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "od-native": `${when} ${buyer} କୁ ${list} ପଠାଇଲି।${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "od-romanised": `${when} ${buyer} ku ${list} pathaili.${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "bn-native": `${when} ${buyer}-কে ${list} পাঠিয়েছি।${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "bn-romanised": `${when} ${buyer} ke ${list} pathiyechi.${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
    "en-english": `Delivered ${list} to ${buyer} ${when}.${gstTxt}${credit(lang, style, creditDays)}${totalTxt}`,
  };
  return tpl[`${L}-${style}`].replace(/\s+/g, " ").trim();
}

const combos: [Lang, Style][] = [
  ["hi-IN", "native"], ["hi-IN", "romanised"], ["od-IN", "native"], ["od-IN", "romanised"], ["bn-IN", "native"], ["bn-IN", "romanised"], ["en-IN", "english"],
];

const records = [];
for (let i = 0; i < COUNT; i++) {
  const [lang, style] = combos[i % combos.length];
  const n = rnd() < 0.75 ? 1 : 2;
  const first = pick(PRODUCTS);
  const second = PRODUCTS.filter((x) => x !== first);
  const items = (n === 1 ? [first] : [first, pick(second)]).map((p) => {
    const rate = pick(p.rates);
    // Big-ticket goods come in small quantities.
    const qty = rate >= 10000 ? pick([1, 2, 3, 4, 6]) : pick(QTYS);
    return { p, qty, rate };
  });
  const buyer = pick(BUYERS);
  const daysAgo = pick([0, 1, 2, 7]);
  const creditDays = pick([null, 15, 30, 45, 60]);
  const gst = pick([null, 5, 12, 18]);
  const subtotal = items.reduce((s, it) => s + it.qty * it.rate, 0);
  const sayTotal = rnd() < 0.3 ? subtotal : null;
  const delivery = addDays(TODAY, -daysAgo);
  records.push({
    id: `intake-${String(i + 1).padStart(4, "0")}`,
    language: lang,
    style,
    today: TODAY,
    utterance: utter(lang, style, buyer, items, daysAgo, creditDays, gst, sayTotal),
    target: {
      buyer_name: buyer,
      items: items.map(({ p, qty, rate }) => ({ description: p.en, qty, unit: p.unit, rate })),
      gst_rate: gst,
      delivery_date: delivery,
      agreed_credit_days: creditDays,
      agreed_due_date: creditDays === null ? null : addDays(delivery, creditDays),
      subtotal,
    },
  });
}

// Seeded shuffle, then 80/20 split.
for (let i = records.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [records[i], records[j]] = [records[j], records[i]];
}
const cut = Math.floor(records.length * 0.8);
mkdirSync("data/intake", { recursive: true });
const toJsonl = (rs: unknown[]) => rs.map((r) => JSON.stringify(r)).join("\n") + "\n";
writeFileSync("data/intake/train.jsonl", toJsonl(records.slice(0, cut)));
writeFileSync("data/intake/test.jsonl", toJsonl(records.slice(cut)));
// Chat-format training file for fine-tuning platforms (Adaption, OpenAI-style JSONL).
const SYSTEM = "Extract invoice fields from a small Indian supplier's spoken sale description. Reply with JSON only.";
writeFileSync(
  "data/intake/train.chat.jsonl",
  records
    .slice(0, cut)
    .map((r) => JSON.stringify({ messages: [{ role: "system", content: SYSTEM }, { role: "user", content: `Today is ${r.today}.\n${r.utterance}` }, { role: "assistant", content: JSON.stringify(r.target) }] }))
    .join("\n") + "\n",
);
// Adaption: one "chat" column per row (column_mapping: { chat: "chat" }).
writeFileSync(
  "data/intake/train.adaption.jsonl",
  records
    .slice(0, cut)
    .map((r) => JSON.stringify({ chat: [{ role: "system", content: SYSTEM }, { role: "user", content: `Today is ${r.today}.\n${r.utterance}` }, { role: "assistant", content: JSON.stringify(r.target) }] }))
    .join("\n") + "\n",
);
console.log(`wrote ${cut} train, ${records.length - cut} test records to data/intake/`);
