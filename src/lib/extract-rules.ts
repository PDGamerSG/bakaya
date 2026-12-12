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

export function extractByRules(input: Input): Extracted {
  const text = asciiDigits(input.transcript).replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();

  const matched = matchBuyer(text, input.buyers);
  const buyerName = matched?.name ?? newBuyerName(text) ?? "";

  const items: Extracted["items"] = [];
  for (const m of text.matchAll(ITEM_RE)) {
    const qty = num(m[1]);
    const rate = num(m[4], m[5]);
    const description = m[3].trim().replace(/\s+(each|per|of)$/i, "");
    if (qty > 0 && rate > 0 && description) items.push({ description, qty, unit: unitOf(m[2]), rate });
  }

  const gstMatch = /gst\s*(?:@|of|at)?\s*(\d{1,2})\s*(?:%|percent)?/i.exec(text) ?? /(\d{1,2})\s*(?:%|percent)\s*gst/i.exec(text);
  const gst = gstMatch ? Number(gstMatch[1]) : null;

  const credit = /(\d{1,3})\s*(?:days?|din)\b/i.exec(text);

  const total =
    /total\s*(?:of|is|:)?\s*(?:rs\.?|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\b/i.exec(text) ??
    /(\d[\d,]*(?:\.\d+)?)\s*(lakh|lac|thousand|hazaar|k)?\s+total\b/i.exec(text);

  const delivery = /\b(yesterday|kal)\b/.test(lower) ? addDays(input.today, -1) : /\b(today|aaj)\b/.test(lower) ? input.today : null;

  const question = !buyerName
    ? "Who bought these goods?"
    : items.length === 0
      ? "What was the quantity and the rate per unit for each item?"
      : null;

  const lang = input.language && ["hi-IN", "od-IN", "bn-IN", "en-IN"].includes(input.language) ? input.language : "en-IN";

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
