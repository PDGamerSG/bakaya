import { round2 } from "./legal";

/**
 * Tax deducted at source by the buyer. The buyer pays this part to the
 * government on the supplier's behalf, so it settles the invoice like cash
 * (no s.16 interest runs on it) and the supplier claims it against its own
 * tax once the certificate shows in Form 26AS / AIS. Rates are the common
 * cases; the owner confirms the amount.
 */
export const TDS_KINDS = [
  { id: "goods", label: "TDS on purchase of goods", pct: 0.1, base: "taxable" as const },
  { id: "contract", label: "TDS on contract or job work", pct: 1, base: "taxable" as const },
  { id: "contract2", label: "TDS on contract (company deductee)", pct: 2, base: "taxable" as const },
  { id: "gst", label: "GST TDS by a government buyer", pct: 2, base: "taxable" as const },
] as const;

export type TdsKind = (typeof TDS_KINDS)[number]["id"];

export function tdsLabel(kind: string | undefined) {
  return TDS_KINDS.find((k) => k.id === kind)?.label ?? "TDS deducted by the buyer";
}

/**
 * Does a short payment look like TDS? Compares the shortfall with each common
 * rate on the taxable value (before GST) and on the invoice total.
 */
export function suggestTds(outstanding: number, received: number, taxable: number | null): { kind: TdsKind; pct: number; amount: number } | null {
  const short = round2(outstanding - received);
  if (short <= 0 || short > outstanding * 0.025) return null;
  for (const k of TDS_KINDS) {
    for (const base of [taxable, outstanding]) {
      if (!base) continue;
      const expected = round2((base * k.pct) / 100);
      if (Math.abs(expected - short) <= Math.max(1, expected * 0.01)) return { kind: k.id, pct: k.pct, amount: short };
    }
  }
  return null;
}
