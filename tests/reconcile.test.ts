import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseStatement, proposeMatches, type Credit, type OpenInvoice } from "@/lib/reconcile";
import { ReconcileApplyBody, ReconcilePreviewBody } from "@/lib/schemas";

describe("Bank statement CSV", () => {
  it("finds the header after titles and keeps source line numbers across blank lines and quoted line breaks", () => {
    const csv = [
      "Account statement", "", "Current account", "Currency INR",
      "Date,Narration,Reference,Credit,Debit",
      '02/12/26,"NEFT,\r\nAcme",000123,"₹1,23,456.50",',
      "31/02/26,Refund,A,230,",
      "04/12/26,Fee,B,,150",
      "05/12/26,Transfer,C,invalid,",
    ].join("\r\n");
    const { rows, skipped } = parseStatement(csv);
    expect(rows).toEqual([{ line: 6, date: "2026-12-02", narration: "NEFT,\r\nAcme", reference: "000123", amount: 123456.5 }]);
    expect(skipped.map((s) => s.line)).toEqual([8, 10]);
  });

  it.each([
    ["SBI", "Txn Date,Description,Ref No./Cheque No.,Credit,Debit", "02/12/2026"],
    ["HDFC", "Date,Narration,Chq./Ref.No.,Deposit Amt.,Withdrawal Amt.", "02/12/26"],
    ["ICICI", "Transaction Date,Transaction Remarks,Reference,Deposits,Withdrawals", "02-12-2026"],
    ["Axis", "Value Date,Particulars,UTR,Cr Amount,Dr Amount", "02 Dec 2026"],
    ["Kotak", "Date,Remarks,Reference,Credit,Debit", "2026-12-02"],
  ])("reads %s headers, dates and credits only", (_, header, date) => {
    const { rows, skipped } = parseStatement(`${header}\n${date},IMPS,X,555.25,0\n${date},UPI,Y,0,900`);
    expect(rows).toEqual([{ line: 2, date: "2026-12-02", narration: "IMPS", reference: "X", amount: 555.25 }]);
    expect(skipped).toEqual([]);
  });

  it.each(["Cr/Dr", "Type"])("checks the %s column before treating a single amount as a credit", (type) => {
    const { rows, skipped } = parseStatement(`Date,Narration,Amount,${type}
01/12/26,NEFT,500,Cr
01/12/26,UPI,100,Dr
01/12/26,IMPS,700,CREDIT
01/12/26,NEFT,50,debit
01/12/26,Other,60,unknown`);
    expect(rows.map((r) => r.amount)).toEqual([500, 700]);
    expect(skipped.map((s) => s.line)).toEqual([6]);
  });

  it("prefers transaction date to value date and excludes ambiguous amounts", () => {
    const { rows, skipped } = parseStatement("Value Date,Txn Date,Narration,Credit,Debit\n02/12/26,01/12/26,A,200,\n02/12/26,01/12/26,B,350,40");
    expect(rows.map((r) => r.date)).toEqual(["2026-12-01"]);
    expect(skipped).toHaveLength(1);
  });

  it("reports an unusable header instead of guessing the direction of payments", () => {
    expect(parseStatement("Date,Narration,Amount\n01/12/26,UPI,200").skipped[0].reason).toMatch(/columns/);
  });
});

const invoice: OpenInvoice = {
  id: "one", number: "INV/26-27/001", buyer_name: "The Acme & Sons Pvt Ltd", outstanding: 1000, invoice_date: "2026-11-02",
};
function credit(amount: number, narration = "UPI", date = invoice.invoice_date): Credit {
  return { line: 1, reference: "REF", amount, narration, date };
}

describe("Credit proposals", () => {
  it("matches a whole invoice number case-insensitively for a partial payment", () => {
    const [p, other] = proposeMatches([credit(200, "IMPS/inv/26-27/001"), credit(300, "INV/26-27/0010")], [invoice]);
    expect(p).toMatchObject({ invoice_id: "one", amount: 200, reasons: [expect.stringMatching(/invoice number/i)] });
    expect(other).toBeNull();
  });

  it("accepts ₹1 difference but caps the amount at the outstanding paise", () => {
    expect(proposeMatches([credit(999)], [invoice])[0]).toMatchObject({ amount: 999, confidence: "medium" });
    expect(proposeMatches([credit(1001)], [invoice])[0]?.amount).toBe(1000);
    expect(proposeMatches([credit(998.99)], [invoice])).toEqual([null]);
  });

  it("requires two distinct buyer words and ignores company suffixes and stop words", () => {
    const results = proposeMatches([credit(10, "NEFT ACME-sons"), credit(10, "Acme Acme the & Pvt LTD and"), credit(10, "Acme Simpsons")], [invoice]);
    expect(results[0]).toMatchObject({ confidence: "low", reasons: [expect.stringMatching(/buyer name/i)] });
    expect(results.slice(1)).toEqual([null, null]);
  });

  it("favours corroborated matches and flags ambiguous amounts", () => {
    const second = { ...invoice, id: "two", number: "SECOND", buyer_name: "Blue Fabrics" };
    expect(proposeMatches([credit(1000, "Blue Fabrics")], [invoice, second])[0]).toMatchObject({ invoice_id: "two", confidence: "high" });
    expect(proposeMatches([credit(1000)], [invoice, second])[0]?.confidence).toBe("low");
  });

  it("can reserve separate equal balances without misdirecting an explicit invoice number", () => {
    const second = { ...invoice, id: "two", number: "SECOND" };
    const matches = proposeMatches([credit(1000), credit(1000, invoice.number)], [invoice, second]);
    expect(matches.map((p) => p?.invoice_id)).toEqual(["two", "one"]);
    const earlier = { ...second, invoice_date: "2026-10-01" };
    expect(proposeMatches([credit(1000, invoice.number, "2026-10-31")], [invoice, earlier])).toEqual([null]);
  });

  it("allows part payments up to the balance without allocating the invoice twice in full", () => {
    const parts = [credit(400.45, invoice.number), credit(599.55, invoice.number), credit(0.01, invoice.number)];
    expect(proposeMatches(parts, [invoice]).map((p) => p?.amount ?? null)).toEqual([400.45, 599.55, null]);
    expect(proposeMatches([credit(1000), credit(1000, invoice.number)], [invoice]).map((p) => p?.amount ?? null)).toEqual([null, 1000]);
  });

  it("does not use the ₹1 tolerance to over-allocate multiple credits", () => {
    expect(proposeMatches([credit(600, invoice.number), credit(400.01, invoice.number)], [invoice])[1]).toBeNull();
  });

  it("never matches a credit dated before the invoice even with all three signals", () => {
    expect(proposeMatches([credit(1000, invoice.number + " Acme Sons", "2026-11-01")], [invoice])).toEqual([null]);
  });

  it("matches the Utkal sample, including a part payment and an unrelated credit", () => {
    const csv = readFileSync("public/samples/bank-statement-sample.csv", "utf8");
    const { rows, skipped } = parseStatement(csv);
    const invoices = [
      { id: "041", buyer_name: "Shree Ram Textiles", outstanding: 233100 },
      { id: "052", buyer_name: "Shree Ram Textiles", outstanding: 88200 },
      { id: "058", buyer_name: "Bharat Garments Pvt Ltd", outstanding: 79800 },
      { id: "063", buyer_name: "Puri Saree Emporium", outstanding: 168000 },
    ].map((i) => ({ ...i, number: "UHW/26-27/" + i.id, invoice_date: "2026-12-07" }));
    expect(skipped).toEqual([]);
    expect(proposeMatches(rows, invoices).map((p) => p && [p.invoice_id, p.amount, p.confidence])).toEqual([
      ["041", 233100, "high"], ["052", 88200, "high"], ["058", 30000, "medium"], ["063", 168000, "high"], null,
    ]);
  });
});

describe("Reconciliation request limits", () => {
  const match = { invoice_id: "one", amount: 10.01, date: "2026-12-01", reference: "UTR" };
  it("limits preview size and accepts up to 200 confirmed payments", () => {
    expect(ReconcilePreviewBody.safeParse({ csv: "a".repeat(2_000_001) }).success).toBe(false);
    expect(ReconcileApplyBody.safeParse({ matches: Array(200).fill(match) }).success).toBe(true);
    expect(ReconcileApplyBody.safeParse({ matches: Array(201).fill(match) }).success).toBe(false);
  });

  it.each([{ amount: 0 }, { amount: 0.001 }, { reference: "  " }, { date: "2026-02-30" }])("rejects invalid payment fields %j", (invalid) => {
    expect(ReconcileApplyBody.safeParse({ matches: [{ ...match, ...invalid }] }).success).toBe(false);
  });
});
