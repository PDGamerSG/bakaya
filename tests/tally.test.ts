import { describe, expect, it } from "vitest";
import { TallyQuery } from "@/lib/schemas";
import { tallyXml, type TallyInvoice } from "@/lib/tally";

const business = { name: "Utkal & Co", gstin: "21ABCDE1234F1ZC" };
const inv: TallyInvoice = {
  number: "A/1", invoice_date: "2026-04-01", buyer_name: "Buyer", buyer_gstin: "21XXXXX",
  subtotal: 100, gst_amount: 18, total: 118, payments: [],
};
const build = (...invoices: TallyInvoice[]) => tallyXml(business, invoices, "2026-04-01", "2026-09-30");

function entries(xml: string) {
  const lines = [...xml.matchAll(/<LEDGERNAME>(.*?)<\/LEDGERNAME><ISDEEMEDPOSITIVE>(Yes|No)<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>(-?\d+\.\d{2})<\/AMOUNT>/g)];
  expect(lines.length).toBe(xml.match(/<ALLLEDGERENTRIES\.LIST>/g)?.length);
  expect(lines.reduce((sum, [, , , amount]) => sum + Math.round(Number(amount) * 100), 0)).toBe(0);
  return lines.map(([, name, sign, amount]) => [name, sign, amount]);
}

describe("Tally XML", () => {
  it("balances the party debit against taxable sales and local GST credits", () => {
    const xml = build(inv);
    expect(xml).toContain('<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Sales" ACTION="Create">');
    expect(xml).toContain("<DATE>20260401</DATE>");
    expect(xml).toContain("<PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>");
    expect(entries(xml)).toEqual([
      ["Buyer", "Yes", "-118.00"], ["Sales", "No", "100.00"], ["Output CGST", "No", "9.00"], ["Output SGST", "No", "9.00"],
    ]);
  });

  it("posts a one-paisa debit when both halves round up", () => {
    const xml = build({ ...inv, subtotal: 100.05, gst_amount: 18.01, total: 118.06 });
    expect(entries(xml).slice(2)).toEqual([["Output CGST", "No", "9.01"], ["Output SGST", "No", "9.01"], ["Round Off", "Yes", "-0.01"]]);
  });

  it("credits interstate IGST and balances a rounded-up invoice total", () => {
    expect(entries(build({ ...inv, buyer_gstin: "27XXXXX", total: 118.02 })).slice(2)).toEqual([
      ["Output IGST", "No", "18.00"], ["Round Off", "No", "0.02"],
    ]);
  });

  it("omits GST for a tax-free sale", () => {
    expect(entries(build({ ...inv, total: 100, gst_amount: 0 }))).toHaveLength(2);
  });

  it("escapes company, ledger, voucher and narration text", () => {
    const xml = build({ ...inv, number: "A<&>", buyer_name: `B's "Shop"\u0001` });
    expect(xml).toContain("<SVCURRENTCOMPANY>Utkal &amp; Co</SVCURRENTCOMPANY>");
    expect(xml).toContain("<PARTYLEDGERNAME>B&apos;s &quot;Shop&quot;</PARTYLEDGERNAME>");
    expect(xml).toContain("<LEDGERNAME>B&apos;s &quot;Shop&quot;</LEDGERNAME>");
    expect(xml).toContain("<VOUCHERNUMBER>A&lt;&amp;&gt;</VOUCHERNUMBER>");
    expect(xml).toContain("<NARRATION>Invoice A&lt;&amp;&gt;</NARRATION>");
  });

  it("includes both date endpoints and excludes neighbouring days", () => {
    const xml = build(...["2026-03-31", "2026-04-01", "2026-09-30", "2026-10-01"].map((invoice_date) => ({ ...inv, invoice_date })));
    expect(xml.match(/<DATE>\d+<\/DATE>/g)).toEqual(["<DATE>20260401</DATE>", "<DATE>20260930</DATE>"]);
  });

  it("includes cash on older invoices by payment date and skips non-cash markers", () => {
    const xml = build({ ...inv, invoice_date: "2026-01-01", payments: [
      ...["credit_note", "early_discount", "imported"].map((method) => ({ date: "2026-04-01", amount: 10, method })),
      { date: "2026-09-30", amount: 10.11, method: "upi_test" },
      { date: "2026-10-01", amount: 30 },
    ] });
    expect(xml).not.toContain('VCHTYPE="Sales"');
    expect(xml).toContain('VCHTYPE="Receipt"');
    expect(xml).toContain("<DATE>20260930</DATE>");
    expect(entries(xml)).toEqual([["Bank Account", "Yes", "-10.11"], ["Buyer", "No", "10.11"]]);
  });

  it("rejects impossible or reversed ranges", () => {
    expect(TallyQuery.safeParse({ from: "2026-02-29", to: "2026-04-01" }).success).toBe(false);
    expect(TallyQuery.safeParse({ from: "2026-04-02", to: "2026-04-01" }).success).toBe(false);
  });
});
