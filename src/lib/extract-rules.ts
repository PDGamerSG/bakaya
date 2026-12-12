import type { Extracted } from "./agent";
import { addDays } from "./legal";

/**
 * Deterministic fallback for voice-note extraction, used when no model key is
 * configured or every model call fails. It reads only the simple shapes people
 * actually say ("40 sarees at 6400 each to X, GST 5%, 30 days credit"); anything
 * it cannot read it leaves empty and asks about, so the owner fills it in.
 */

type Input = {
  transcript: string;
  language: string | null;
  today: string;
  buyers: { id: string; name: string }[];
  defaultGst: number;
};

const SCRIPT_DIGITS = ["०१२३४५६७८९", "୦୧୨୩୪୫୬୭୮୯", "০১২৩৪৫৬৭৮৯"];
const GST_RATES = new Set([0, 5, 12, 18, 28]);
const MULTIPLIER: Record<string, number> = { lakh: 100000, lac: 100000, lakhs: 100000, thousand: 1000, hazaar: 1000, hazar: 1000, k: 1000 };

/** Odia, Devanagari and Bengali digits to ASCII. */
export function asciiDigits(s: string): string {
  let out = s;
  for (const set of SCRIPT_DIGITS) {
    for (let d = 0; d < 10; d++) out = out.split(set[d]).join(String(d));
  }
  return out;
}

function num(raw: string, mult?: string): number {
  const n = Number(raw.replace(/,/g, ""));
  return mult ? Math.round(n * (MULTIPLIER[mult.toLowerCase()] ?? 1)) : n;
}

function unitOf(raw: string | undefined): string {
  const u = (raw ?? "").toLowerCase();
  if (/^(m|mtrs?|metres?|meters?)$/.test(u)) return "m";
  if (/^kgs?$/.test(u)) return "kg";
  return "pcs";
}

// Hindi/Hinglish number words, 1 to 99, as people say amounts and quantities.
const HI_UNITS: Record<string, number> = Object.fromEntries(
  (
    "ek 1|do 2|teen 3|tin 3|chaar 4|char 4|paanch 5|panch 5|chhe 6|chhah 6|chah 6|saat 7|aath 8|nau 9|das 10|gyaarah 11|gyarah 11|baarah 12|barah 12|" +
    "terah 13|chaudah 14|pandrah 15|solah 16|satrah 17|atharah 18|unnees 19|unnis 19|bees 20|bis 20|ikkees 21|baaees 22|baais 22|teyees 23|chaubees 24|" +
    "pachees 25|pachchis 25|chhabbees 26|sattaees 27|atthaees 28|untees 29|tees 30|tis 30|ikattees 31|battees 32|taintees 33|chauntees 34|paintees 35|" +
    "chhattees 36|saintees 37|adtees 38|untaalees 39|chaalis 40|chalis 40|iktaalees 41|bayaalees 42|taintaalees 43|chavaalees 44|paintaalees 45|" +
    "chhiyaalees 46|saintaalees 47|adtaalees 48|unchaas 49|pachaas 50|pachas 50|ikyaavan 51|baavan 52|tirpan 53|chauvan 54|pachpan 55|chhappan 56|" +
    "sattaavan 57|atthaavan 58|unsath 59|saath 60|sath 60|iksath 61|baasath 62|tirsath 63|chausath 64|painsath 65|chhiyaasath 66|sadsath 67|adsath 68|" +
    "unhattar 69|sattar 70|ikhattar 71|bahattar 72|tihattar 73|chauhattar 74|pachhattar 75|chhihattar 76|satattar 77|athattar 78|unaasi 79|assi 80|" +
    "ikyaasi 81|bayaasi 82|tiraasi 83|chauraasi 84|pachaasi 85|chhiyaasi 86|sattaasi 87|atthaasi 88|nawaasi 89|nabbe 90|ikyaanave 91|baanave 92|" +
    "tiraanave 93|chauraanave 94|pachaanave 95|chhiyaanave 96|sattaanave 97|atthaanave 98|ninyaanave 99"
  )
    .split("|")
    .map((p) => p.split(" "))
    .map(([w, n]) => [w, Number(n)]),
);
const HI_FRACTION: Record<string, number> = { dedh: 1.5, dhaai: 2.5, dhai: 2.5, adhai: 2.5 };
const HI_MOD: Record<string, number> = { saadhe: 0.5, sadhe: 0.5, sava: 0.25, savaa: 0.25, paune: -0.25 };
const HI_MULT: Record<string, number> = { sau: 100, hazaar: 1000, hazar: 1000, hajaar: 1000, lakh: 100000, lac: 100000 };
// A lone number word counts only before one of these, so "do" and "saath" in ordinary speech stay words.
const COUNTED = /^(?:piece|pieces|pcs|peace|kilo|kg|kgs|rupaye|rupaiye|rupees?|rs|taka|tanka|din|dina|diner|metre|meter|mtr|percent|pratishat)$/i;

/** "saadhe atharah hazaar" → 18500, "dhaai sau" → 250, "chaar piece" → "4 piece". Romanised Hindi only. */
export function spokenNumbers(text: string): string {
  const words = text.split(/(\s+)/);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const w = (k: number) => (words[k] ?? "").toLowerCase().replace(/[.,]$/, "");
    let j = i;
    let total = 0;
    let cur: number | null = null;
    let mod = 0;
    let strong = false;
    let used = 0;
    while (j < words.length) {
      const t = w(j);
      if (t in HI_MOD && cur === null) {
        mod = HI_MOD[t];
        strong = true;
      } else if (t in HI_FRACTION && cur === null) {
        cur = HI_FRACTION[t] + mod;
        mod = 0;
        strong = true;
      } else if (t in HI_UNITS && cur === null) {
        cur = HI_UNITS[t] + mod;
        mod = 0;
      } else if (t in HI_MULT) {
        // A bare "sau piece" is a hundred; it needs a counted word after it, like a lone number word.
        if (cur !== null || used > 0) strong = true;
        total += (cur ?? 1) * HI_MULT[t];
        cur = null;
      } else break;
      used++;
      j += 2; // skip the whitespace token
    }
    const value = total + (cur ?? 0);
    const trailingPunct = /[.,]$/.test(words[j - 2] ?? "") ? (words[j - 2] as string).slice(-1) : "";
    if (used > 0 && value > 0 && mod === 0 && (strong || COUNTED.test(w(j)))) {
      out.push(String(Math.round(value * 100) / 100) + trailingPunct);
      i = j - 1; // keep the whitespace before the next word
      continue;
    }
    out.push(words[i]);
    i++;
  }
  return out.join("");
}

// Relative delivery dates, as said in each language and script.
const RELATIVE: [RegExp, number][] = [
  [/(?<![\p{L}\p{M}])(?:today|aaj|aaji|aj|ajke|আজ|আজকে|आज|ଆଜି)(?![\p{L}\p{M}])/iu, 0],
  [/(?<![\p{L}\p{M}])(?:yesterday|kal|kali|kalke|gotokal|গতকাল|কাল|कल|କାଲି)(?![\p{L}\p{M}])/iu, 1],
  [/(?<![\p{L}\p{M}])(?:day before yesterday|parso|parson|পরশু|परसों)(?![\p{L}\p{M}])/iu, 2],
  [/(?<![\p{L}\p{M}])(?:last week|pichhle hafte|pichle hafte|pichhle hafta|gata saptaha|gata saptahare|goto shoptahe|goto saptahe|গত সপ্তাহে|গত সপ্তাহ|पिछले हफ्ते|पिछले हफ़्ते|पिछले सप्ताह|ଗତ ସପ୍ତାହ(?:ରେ)?)(?![\p{L}\p{M}])/iu, 7],
];
const WORD_DAYS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, dui: 2, tini: 3, du: 2, দুই: 2, তিন: 3, दो: 2, तीन: 3, ଦୁଇ: 2, ତିନି: 3 };
const AGO = new RegExp(
  `(?<![\\p{L}\\p{M}])(\\d{1,2}|${Object.keys(WORD_DAYS).join("|")})\\s*(?:days?\\s+ago|din\\s+pehle|din\\s+pahle|dina\\s+tale|dina\\s+agaru|din\\s+age|दिन\\s+पहले|ଦିନ\\s+ତଳେ|দিন\\s+আগে)` +
    `|(?<![\\p{L}\\p{M}])(dudin|দুদিন)\\s*(?:age|আগে)`,
  "iu",
);

/** Days before "today" that the goods were delivered, and the sentence with that phrase removed. */
export function relativeDelivery(text: string): { daysAgo: number | null; rest: string } {
  const ago = AGO.exec(text);
  if (ago) {
    const n = ago[2] ? 2 : /^\d+$/.test(ago[1]) ? Number(ago[1]) : WORD_DAYS[ago[1].toLowerCase()];
    if (n != null) return { daysAgo: n, rest: (text.slice(0, ago.index) + text.slice(ago.index + ago[0].length)).replace(/\s+/g, " ").trim() };
  }
  for (const [re, n] of RELATIVE) {
    const m = re.exec(text);
    if (m) return { daysAgo: n, rest: (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim() };
  }
  return { daysAgo: null, rest: text };
}

function matchBuyer(text: string, buyers: Input["buyers"]) {
  const lower = text.toLowerCase();
  for (const b of buyers) {
    const name = b.name.toLowerCase();
    if (lower.includes(name)) return b;
    const words = name.split(/\s+/).filter(Boolean);
    if (words.length >= 3 && lower.includes(words.slice(0, 2).join(" "))) return b;
  }
  return null;
}

// "to Eastern Steel Structures" or "Eastern Steel Structures ko": a run of capitalised words.
const CAP_RUN = "([A-Z][\\w&.'-]*(?:\\s+(?:&\\s+)?[A-Z][\\w&.'-]*)*)";

function newBuyerName(text: string): string | null {
  const to = new RegExp(`\\bto\\s+${CAP_RUN}`).exec(text);
  if (to) return to[1];
  const ko = new RegExp(`${CAP_RUN}(?:\\s+|-)(?:ko|ku|ke|kay)\\b`).exec(text);
  return ko ? ko[1] : null;
}

const ITEM_RE =
  /(\d[\d,]*(?:\.\d+)?)\s*(pcs|pieces?|nos|units?|kgs?|mtrs?|metres?|meters?|m)?\s+([A-Za-z][A-Za-z\s-]*?)(?:\s+to\s+.+?)?\s+(?:at|@|rate|for)\s*(?:rs\.?|₹|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\b/gi;

// Indian-script and Hinglish shapes: "Shree Ram Textiles ko 120 saree 1850 rate pe",
// "श्री राम टेक्सटाइल्स को 120 साड़ी 1850 रुपये प्रति साड़ी", "ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ଶାଢ଼ୀ, ପ୍ରତି ଶାଢ଼ୀ ୧୮୫୦ ଟଙ୍କା".
// JavaScript's \b does not see Indian letters as word characters, so these use lookarounds.
const DAY_WORDS = "(?:days?\\b|din\\b|dina\\b|diner\\b|dinera\\b|दिन|ଦିନ|দিন)";
const GST_WORD = "(?:gst|जीएसटी|ଜିଏସଟି|জিএসটি)";
const PERCENT_WORD = "(?:percent|pratishat|प्रतिशत|ପ୍ରତିଶତ|শতাংশ)";
const CLASSIFIER = /^\s*(?:ଟି|ଟା|টি|টা|टा|ta\b|ti\b|nos\b|pcs\b|pieces?\b|khanda\b|ଖଣ୍ଡ|পিস|पीस)\s*/iu;
const UNIT_WORD: [RegExp, string][] = [
  [/^\s*(?:kgs?\b|kilo\b|किलो|କିଲୋ|কেজি)\s*/iu, "kg"],
  [/^\s*(?:mtrs?\b|metres?\b|meters?\b|मीटर|ମିଟର|মিটার)\s*/iu, "m"],
];
const ITEM_STOP = /[,।|]|\d|\s(?:at|@|rate|per|each|pe|par)(?=\s|$)|प्रति|ପ୍ରତି|প্রতি|रुपये|रुपए|ଟଙ୍କା|টাকা/iu;
const BUYER_MARK = /^([^\d,।]{2,60}?)\s*(?:\sko(?=\s)|\s?को(?=\s|$)|କୁ(?=\s|,|$)|\s?কে(?=\s|,|$))/u;

/** Script of the transcript, for when the speech language is not given. */
export function scriptLanguage(text: string): "hi-IN" | "od-IN" | "bn-IN" | null {
  if (/[\u0B00-\u0B7F]/.test(text)) return "od-IN";
  if (/[\u0980-\u09FF]/.test(text)) return "bn-IN";
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  return null;
}

/**
 * Items from a sentence the English pattern cannot read. Plain numbers are read
 * in pairs: quantity, then rate ("10 किलो काजू, 650 रुपये किलो", "20 କିଲୋ କାଜୁ, କିଲୋ ପିଛା 780 ଟଙ୍କା, 100 ଖଣ୍ଡ …").
 * Percentages, credit days, GST rates and spoken totals are skipped.
 */
function indicItems(text: string): Extracted["items"] {
  const nums: { n: number; at: number; end: number }[] = [];
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const at = m.index ?? 0;
    const end = at + m[0].length;
    const after = text.slice(end, end + 14);
    const before = text.slice(Math.max(0, at - 12), at);
    if (new RegExp(`^\\s*(?:%|percent|${PERCENT_WORD})`, "iu").test(after)) continue;
    if (new RegExp(`^\\s*${DAY_WORDS}`, "iu").test(after)) continue;
    if (new RegExp(`${GST_WORD}\\s*(?:@|of|at)?\\s*$`, "iu").test(before)) continue;
    if (/total\s*(?:of|is|:)?\s*(?:rs\.?|₹)?\s*$/i.test(before)) continue;
    nums.push({ n: num(m[0]), at, end });
  }
  const items: Extracted["items"] = [];
  for (let k = 0; k + 1 < nums.length; k += 2) {
    const [q, r] = [nums[k], nums[k + 1]];
    let rest = text.slice(q.end, r.at);
    let unit = "pcs";
    for (const [re, u] of UNIT_WORD) {
      if (re.test(rest)) {
        unit = u;
        rest = rest.replace(re, "");
      }
    }
    rest = rest.replace(CLASSIFIER, "");
    const stop = ITEM_STOP.exec(rest);
    const description = (stop ? rest.slice(0, stop.index) : rest).trim().replace(/\s+(?:each|per|of|ka|ki|ke)$/i, "");
    // A pair with no item word between the numbers is not an item; stop rather than misread the rest.
    if (!description || q.n <= 0 || r.n <= 0) break;
    items.push({ description, qty: q.n, unit, rate: r.n });
  }
  return items;
}

function indicBuyer(text: string): string | null {
  const marked = BUYER_MARK.exec(text);
  if (marked) return marked[1].trim();
  const first = text.split(/[,।]/)[0].trim();
  return first && first.length <= 60 && !/\d/.test(first) && scriptLanguage(first) ? first : null;
}

export function extractByRules(input: Input): Extracted {
  const full = spokenNumbers(asciiDigits(input.transcript).replace(/\s+/g, " ").trim());
  // The date phrase is read, then cut out, so it is never taken as part of a buyer's name.
  const { daysAgo, rest: text } = relativeDelivery(full);

  const matched = matchBuyer(text, input.buyers);
  const buyerName = (matched?.name ?? newBuyerName(text) ?? indicBuyer(text) ?? "").replace(/[-\s]+$/, "");

  const items: Extracted["items"] = [];
  for (const m of text.matchAll(ITEM_RE)) {
    const qty = num(m[1]);
    const rate = num(m[4], m[5]);
    const description = m[3].trim().replace(/\s+(each|per|of)$/i, "");
    if (qty > 0 && rate > 0 && description) items.push({ description, qty, unit: unitOf(m[2]), rate });
  }
  if (items.length === 0) items.push(...indicItems(text));

  const gstMatch =
    new RegExp(`${GST_WORD}\\s*(?:@|of|at)?\\s*(\\d{1,2})\\s*(?:%|percent)?`, "iu").exec(text) ??
    new RegExp(`(\\d{1,2})\\s*(?:%|${PERCENT_WORD})\\s*${GST_WORD}`, "iu").exec(text);
  const gst = gstMatch ? Number(gstMatch[1]) : null;

  const credit = new RegExp(`(\\d{1,3})\\s*${DAY_WORDS}`, "iu").exec(text);

  const total =
    /total\s*(?:of|is|:)?\s*(?:rs\.?|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\b/i.exec(text) ??
    /(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\s+total\b/i.exec(text);

  const delivery = daysAgo === null ? null : addDays(input.today, -daysAgo);

  const question = !buyerName
    ? "Who bought these goods?"
    : items.length === 0
      ? "What was the quantity and the rate per unit for each item?"
      : null;

  const lang = input.language && ["hi-IN", "od-IN", "bn-IN", "en-IN"].includes(input.language) ? input.language : (scriptLanguage(text) ?? "en-IN");

  return {
    buyer_name: buyerName,
    buyer_contact_name: null,
    buyer_match_id: matched?.id ?? null,
    buyer_language: lang as Extracted["buyer_language"],
    items,
    stated_total: total ? num(total[1], total[2]) : null,
    gst_rate: gst !== null && GST_RATES.has(gst) ? gst : null,
    delivery_date: delivery,
    agreed_due_date: null,
    agreed_credit_days: credit ? Number(credit[1]) : null,
    english_summary: items.length
      ? `${items.map((i) => `${i.qty} ${i.unit === "pcs" ? "" : `${i.unit} `}${i.description} at ₹${i.rate}`).join(", ")}${buyerName ? ` to ${buyerName}` : ""}`
      : text.slice(0, 160),
    clarifying_question: question,
  };
}

const TAX_WORD = /(?:gst|igst|cgst|sgst|tax|जीएसटी|ଜିଏସଟି|জিএসটি|कर(?![\p{L}\p{M}]))/iu;

/**
 * Checks a model's extraction against what the deterministic reader can be sure
 * of, and fixes two things models get wrong on spoken notes:
 * - a GST rate when the speaker never mentioned tax (the schema asks for a
 *   stated rate; the supplier's default is applied later, in code)
 * - an empty delivery date or credit period when the note plainly said one
 *   ("kal", "do din pehle", "30 din ka udhaar")
 * Quantities, rates and the buyer stay the model's. Returns what was changed.
 */
export function reconcileWithRules(model: Extracted, transcript: string, rules: Extracted): { value: Extracted; adjusted: string[] } {
  const value = { ...model };
  const adjusted: string[] = [];
  if (value.gst_rate !== null && !TAX_WORD.test(asciiDigits(transcript))) {
    value.gst_rate = null;
    adjusted.push("gst_rate");
  }
  if (!value.delivery_date && rules.delivery_date) {
    value.delivery_date = rules.delivery_date;
    adjusted.push("delivery_date");
  }
  if (value.agreed_credit_days === null && !value.agreed_due_date && rules.agreed_credit_days !== null) {
    value.agreed_credit_days = rules.agreed_credit_days;
    adjusted.push("agreed_credit_days");
  }
  return { value, adjusted };
}
