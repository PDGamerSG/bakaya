import { supplyStatus } from "./filing-evidence";
import type { InterestResult, Payment } from "./legal";
import { deductionNote, INTEREST_TAX_NOTE, RATE_NOTE } from "./legal-wording";
import { paymentLines } from "./templates";
import { inr } from "./util";

export type DemandLetterData = {
  today: string;
  business: { name: string; owner_name: string; address: string | null; city: string | null; state: string | null; udyam_no: string | null; gstin: string | null; phone: string | null; email: string | null };
  buyer: { name: string; contact_name: string | null; address: string | null; gstin: string | null };
  invoice: Parameters<typeof supplyStatus>[0] & { number: string; invoice_date: string; due_date: string };
  payments: Payment[];
  interest: InterestResult;
};

// Only an invitation to compare records can vary. No free-form factual assertions.
const invitation = /^(?:please|kindly) (?:contact us|let us know|get in touch) if (?:your records differ(?: from ours)?|you (?:find|notice) any (?:differences|discrepancies)(?: in your records)?)\.$/i;

export function renderDemandLetter(d: DemandLetterData, suggestion?: string | null): { body: string; source: "claude" | "template" } {
  const closing = suggestion?.trim();
  const safeClosing = closing && invitation.test(closing);
  const b = d.business;
  const body = `${b.name}
${[b.address, b.city, b.state].filter(Boolean).join(", ")}
Udyam: ${b.udyam_no ?? "-"} | GSTIN: ${b.gstin ?? "-"} | ${b.phone ?? ""} ${b.email ?? ""}

Date: ${d.today}

To,
${d.buyer.contact_name ? `${d.buyer.contact_name}\n` : ""}${d.buyer.name}
${d.buyer.address ?? ""}
GSTIN: ${d.buyer.gstin ?? "-"}

Subject: Demand for payment of invoice ${d.invoice.number} with interest under the MSMED Act, 2006

1. Our records for invoice ${d.invoice.number} dated ${d.invoice.invoice_date} show the following. ${supplyStatus(d.invoice)}.
2. Recorded section 15 due date: ${d.invoice.due_date}. ${[...paymentLines(d.payments), `The remaining principal is ₹${inr(d.interest.principal)}.`].join(" ")}
3. Under section 16, we estimate compound interest with monthly rests at three times the Bank Rate (${d.interest.annualRatePct}% per annum) through ${d.interest.asOf} at ₹${inr(d.interest.interest)}. ${RATE_NOTE}
4. ${INTEREST_TAX_NOTE} ${deductionNote(d.today)}
5. We request payment of ₹${inr(d.interest.totalDue)} within 15 days of this letter.
6. If payment is not received, we may refer the matter to the Micro and Small Enterprises Facilitation Council under section 18 of the Act.

${safeClosing ? closing : "Please contact us if your records differ."}

Yours faithfully,

${b.owner_name}
For ${b.name}`;
  return { body, source: safeClosing ? "claude" : "template" };
}
