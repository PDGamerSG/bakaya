/**
 * Personal data minimisation before any model call: phone numbers, email
 * addresses, UPI IDs, PAN and Aadhaar-like numbers are swapped for
 * placeholders, and put back into the model's answer by code. Business names,
 * GSTINs, amounts and invoice numbers are left alone because the task needs
 * them. Pure so it can be tested.
 */
const RULES: { kind: string; re: RegExp }[] = [
  { kind: "EMAIL", re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
  { kind: "UPI", re: /\b[\w.-]{2,}@[A-Za-z]{2,}\b/g },
  { kind: "PHONE", re: /(?<!\d)(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g },
  { kind: "AADHAAR", re: /(?<![\d₹,])\d{4}\s\d{4}\s\d{4}(?!\d)/g },
  { kind: "PAN", re: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
];

export type Redaction = { text: string; map: Map<string, string>; counts: Record<string, number> };

export function redact(input: string): Redaction {
  const map = new Map<string, string>();
  const counts: Record<string, number> = {};
  let text = input;
  for (const { kind, re } of RULES) {
    text = text.replace(re, (match) => {
      for (const [ph, v] of map) if (v === match) return ph;
      counts[kind] = (counts[kind] ?? 0) + 1;
      const ph = `[[${kind}_${counts[kind]}]]`;
      map.set(ph, match);
      return ph;
    });
  }
  return { text, map, counts };
}

/** Put the original values back into every string in a model's answer. */
export function restore<T>(value: T, map: Map<string, string>): T {
  if (!map.size) return value;
  const fix = (s: string) => s.replace(/\[\[[A-Z]+_\d+\]\]/g, (ph) => map.get(ph) ?? ph);
  const walk = (v: unknown): unknown =>
    typeof v === "string" ? fix(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  return walk(value) as T;
}
