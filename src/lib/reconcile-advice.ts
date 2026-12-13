import { proposeMatches, type Credit, type OpenInvoice, type Proposal } from "./reconcile";
import type { Remittance } from "./portal-rules";

type AdvisedInvoice = OpenInvoice & { remittances: Remittance[] };

function whole(value: string) {
  const literal = value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?<![\\p{L}\\p{N}])" + literal + "(?![\\p{L}\\p{N}])", "iu");
}

/** Reserve corroborated advice first. A buyer's reference must never override a named invoice. */
export function proposeWithAdvice(credits: Credit[], invoices: AdvisedInvoice[]) {
  const advice = invoices.flatMap((invoice) => invoice.remittances.map(({ reference, amount }) =>
    ({ invoice, reference: reference.toLowerCase(), pattern: whole(reference), amount })));
  if (!advice.length) return proposeMatches(credits, invoices);

  const numbers = invoices.map((i) => ({ id: i.id, pattern: whole(i.number) }));
  const reserved = new Map<string, number>();
  const used = new Set<string>();
  const proposals: (Proposal | null)[] = credits.map(() => null);
  const rest: number[] = [];
  for (const [index, credit] of credits.entries()) {
    const matches = advice.filter((a) => a.reference === credit.reference.toLowerCase() || a.pattern.test(credit.narration));
    if (!matches.length) {
      rest.push(index);
      continue;
    }
    // Leave conflicting evidence for the owner to review.
    if (matches.length !== 1) continue;
    const { invoice, reference, amount } = matches[0];
    if (used.has(reference) || amount !== credit.amount || credit.date < invoice.invoice_date ||
        numbers.some((n) => n.id !== invoice.id && n.pattern.test(credit.narration))) continue;
    const total = (reserved.get(invoice.id) ?? 0) + Math.round(amount * 100);
    if (total > Math.round(invoice.outstanding * 100)) continue;
    reserved.set(invoice.id, total);
    used.add(reference);
    proposals[index] = {
      invoice_id: invoice.id, number: invoice.number, buyer_name: invoice.buyer_name,
      outstanding: invoice.outstanding, amount, confidence: "high",
      reasons: ["UTR/reference matches the buyer's payment advice"],
    };
  }

  // Keep fully reserved invoices in the list so a named credit cannot be redirected.
  const remaining = invoices.map((i) => ({
    ...i, outstanding: (Math.round(i.outstanding * 100) - (reserved.get(i.id) ?? 0)) / 100,
  }));
  const other = proposeMatches(rest.map((i) => credits[i]), remaining);
  for (const [position, index] of rest.entries()) {
    const match = other[position];
    if (match && reserved.has(match.invoice_id)) {
      // The normal ₹1 tolerance is for single payments only.
      if (match.amount < credits[index].amount) continue;
      match.outstanding = (Math.round(match.outstanding * 100) + reserved.get(match.invoice_id)!) / 100;
    }
    proposals[index] = match;
  }
  return proposals;
}
