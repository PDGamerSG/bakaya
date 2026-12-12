/**
 * Accepts model-written reminder wording only if it uses every placeholder
 * and contains no money or long numbers of its own. Amounts, invoice numbers
 * and dates are filled in by code afterwards, so a model can never state a
 * figure. Pure.
 */
export function acceptModelWording(message: string, required: string[]): { ok: boolean; reason: string | null } {
  const missing = required.filter((p) => !message.includes(p));
  if (missing.length) return { ok: false, reason: `missing ${missing.join(", ")}` };
  const stripped = required.reduce((s, p) => s.replaceAll(p, ""), message);
  if (/[₹]\s*\d|\b(rs\.?|inr)\s*\d/i.test(stripped)) return { ok: false, reason: "wrote its own rupee amount" };
  if (/\d{3,}/.test(stripped.replace(/\b(?:s\.?|section)\s*\d+[a-z]?(?:\(\w+\))?/gi, ""))) return { ok: false, reason: "wrote its own number" };
  return { ok: true, reason: null };
}
