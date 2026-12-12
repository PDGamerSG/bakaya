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
  const ko = new RegExp(`${CAP_RUN}\\s+ko\\b`).exec(text);
  return ko ? ko[1] : null;
}

const ITEM_RE =
  /(\d[\d,]*(?:\.\d+)?)\s*(pcs|pieces?|nos|units?|kgs?|mtrs?|metres?|meters?|m)?\s+([A-Za-z][A-Za-z\s-]*?)(?:\s+to\s+.+?)?\s+(?:at|@|rate|for)\s*(?:rs\.?|₹|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\b/gi;

// Indian-script and Hinglish shapes: "Shree Ram Textiles ko 120 saree 1850 rate pe",
// "श्री राम टेक्सटाइल्स को 120 साड़ी 1850 रुपये प्रति साड़ी", "ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ଶାଢ଼ୀ, ପ୍ରତି ଶାଢ଼ୀ ୧୮୫୦ ଟଙ୍କା".
// JavaScript's \b does not see Indian letters as word characters, so these use lookarounds.
const DAY_WORDS = "(?:days?\\b|din\\b|दिन|ଦିନ|দিন)";
const GST_WORD = "(?:gst|जीएसटी|ଜିଏସଟି|জিএসটি)";
const CLASSIFIER = /^\s*(?:ଟି|ଟା|টি|টা|टा|ta\b|ti\b|nos\b|pcs\b|pieces?\b)\s*/iu;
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

/** One item from a sentence the English pattern cannot read: first plain number is the quantity, next the rate. */
function indicItem(text: string): Extracted["items"][number] | null {
  const nums: { n: number; at: number; end: number }[] = [];
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const at = m.index ?? 0;
    const end = at + m[0].length;
    const after = text.slice(end, end + 14);
    const before = text.slice(Math.max(0, at - 12), at);
    if (/^\s*(?:%|percent|प्रतिशत)/iu.test(after)) continue;
    if (new RegExp(`^\\s*${DAY_WORDS}`, "iu").test(after)) continue;
    if (new RegExp(`${GST_WORD}\\s*(?:@|of|at)?\\s*$`, "iu").test(before)) continue;
    nums.push({ n: num(m[0]), at, end });
  }
  if (nums.length < 2) return null;
  const [q, r] = nums;
  let rest = text.slice(q.end);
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
  if (!description || q.n <= 0 || r.n <= 0) return null;
  return { description, qty: q.n, unit, rate: r.n };
}

function indicBuyer(text: string): string | null {
  const marked = BUYER_MARK.exec(text);
  if (marked) return marked[1].trim();
  const first = text.split(/[,।]/)[0].trim();
  return first && first.length <= 60 && !/\d/.test(first) && scriptLanguage(first) ? first : null;
}

export function extractByRules(input: Input): Extracted {
  const text = asciiDigits(input.transcript).replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();

  const matched = matchBuyer(text, input.buyers);
  const buyerName = matched?.name ?? newBuyerName(text) ?? indicBuyer(text) ?? "";

  const items: Extracted["items"] = [];
  for (const m of text.matchAll(ITEM_RE)) {
    const qty = num(m[1]);
    const rate = num(m[4], m[5]);
    const description = m[3].trim().replace(/\s+(each|per|of)$/i, "");
    if (qty > 0 && rate > 0 && description) items.push({ description, qty, unit: unitOf(m[2]), rate });
  }
  if (items.length === 0) {
    const one = indicItem(text);
    if (one) items.push(one);
  }

  const gstMatch =
    new RegExp(`${GST_WORD}\\s*(?:@|of|at)?\\s*(\\d{1,2})\\s*(?:%|percent)?`, "iu").exec(text) ??
    new RegExp(`(\\d{1,2})\\s*(?:%|percent)\\s*${GST_WORD}`, "iu").exec(text);
  const gst = gstMatch ? Number(gstMatch[1]) : null;

  const credit = new RegExp(`(\\d{1,3})\\s*${DAY_WORDS}`, "iu").exec(text);

  const total =
    /total\s*(?:of|is|:)?\s*(?:rs\.?|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\b/i.exec(text) ??
    /(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\s+total\b/i.exec(text);

  const delivery = /\b(yesterday|kal)\b/.test(lower) ? addDays(input.today, -1) : /\b(today|aaj)\b/.test(lower) ? input.today : null;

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
