import { round2 } from "./legal";

/**
 * GST on s.16 interest the supplier actually received. Under s.15(2)(d) of the
 * CGST Act, interest or a late fee for delayed payment of consideration is
 * part of the value of the supply, so it takes the rate of the goods or
 * services sold. Bakaya collects the interest as computed, with no tax added,
 * so the tax is shown as the part of that amount at the supply rate
 * (GST-inclusive). Waived interest was never received and is not counted.
 * How to raise the document and report it is for the accountant.
 */
export const GST_INTEREST_NOTE =
  "Interest for late payment is part of the value of supply under s.15(2)(d) of the CGST Act, so it takes the invoice's GST rate. Figures treat the interest received as GST-inclusive. Raise the tax document and report it as your accountant advises.";

export type InterestInvoice = {
  number: string;
  buyer_name: string;
  gst_rate: number;
  doc_type?: string | null;
  interest_settled?: { received?: number | null; on?: string | null } | null;
};

export function gstOnInterest(invoices: InterestInvoice[]) {
  const rows = invoices
    .filter((i) => Number(i.interest_settled?.received ?? 0) > 0)
    .map((i) => {
      const interest = round2(Number(i.interest_settled!.received));
      const taxable = i.doc_type !== "bill_of_supply" && i.doc_type !== "retention" && i.gst_rate > 0;
      const rate = taxable ? i.gst_rate : 0;
      const tax = round2((interest * rate) / (100 + rate));
      return { invoice: i.number, buyer: i.buyer_name, received_on: i.interest_settled!.on ?? null, interest, gst_rate: rate, tax };
    })
    .sort((a, b) => (a.received_on ?? "").localeCompare(b.received_on ?? ""));
  return {
    rows,
    interest: round2(rows.reduce((s, r) => s + r.interest, 0)),
    tax: round2(rows.reduce((s, r) => s + r.tax, 0)),
    note: GST_INTEREST_NOTE,
  };
}
