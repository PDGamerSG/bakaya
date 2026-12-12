/** Dispute categories and the text heuristic. Pure. */

export const DISPUTE_CATEGORIES = ["quality", "short_supply", "price_mismatch", "not_received", "duplicate_invoice", "other"] as const;
export type DisputeCategory = (typeof DISPUTE_CATEGORIES)[number];

/** Rough category from free text, for disputes raised on a call or in a reply. */
export function guessCategory(reason: string | null | undefined): DisputeCategory {
  const t = (reason ?? "").toLowerCase();
  if (/quality|defect|damag|torn|faulty|kharab|खराब|ଖରାପ|খারাপ/.test(t)) return "quality";
  if (/short|less|missing|kam |कम|କମ|কম/.test(t)) return "short_supply";
  if (/price|rate|amount|wrong bill|overcharg|दाम|ରେଟ|দাম/.test(t)) return "price_mismatch";
  if (/not (received|delivered)|never got|nahi mila|नहीं मिला|ପାଇନି|পাইনি/.test(t)) return "not_received";
  if (/duplicate|twice|already billed/.test(t)) return "duplicate_invoice";
  return "other";
}
