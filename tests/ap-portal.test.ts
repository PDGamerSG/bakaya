import { describe, expect, it } from "vitest";
import { portalCsv, promiseInRange, referencePattern, validAdvice } from "@/lib/portal-rules";
import { proposeWithAdvice } from "@/lib/reconcile-advice";

describe("buyer accounts-payable portal", () => {
  it("accepts promise dates from today to 60 days out", () => {
    expect(promiseInRange("2026-12-13", "2026-12-13")).toBe(true);
    expect(promiseInRange("2027-02-11", "2026-12-13")).toBe(true);
    expect(promiseInRange("2027-02-12", "2026-12-13")).toBe(false);
    expect(promiseInRange("2026-12-12", "2026-12-13")).toBe(false);
  });

  it("validates payment advice", () => {
    expect(validAdvice({ reference: "UTR1234567", amount: 1000, date: "2026-12-12" }, "2026-12-13", 5000, 100)).toBe(true);
    expect(validAdvice({ reference: "UTR1234567", amount: 5200, date: "2026-12-12" }, "2026-12-13", 5000, 100)).toBe(false);
    expect(validAdvice({ reference: "UTR1234567", amount: 1000, date: "2026-12-14" }, "2026-12-13", 5000, 100)).toBe(false);
    expect(validAdvice({ reference: "UTR1234567", amount: 0, date: "2026-12-12" }, "2026-12-13", 5000, 100)).toBe(false);
    expect(referencePattern.test("UTR1234567")).toBe(true);
    expect(referencePattern.test("paid")).toBe(false);
  });

  it("matches a bank credit to the invoice named in the buyer's payment advice", () => {
    const credits = [{ line: 2, date: "2026-12-12", narration: "NEFT CR HDFC0001 UTR98765432 ACME", reference: "", amount: 50000 }];
    const invoices = [
      { id: "a", number: "UHW/26-27/001", buyer_name: "Acme Traders", outstanding: 50000, invoice_date: "2026-11-01", remittances: [] },
      { id: "b", number: "UHW/26-27/002", buyer_name: "Acme Traders", outstanding: 50000, invoice_date: "2026-11-05", remittances: [{ reference: "UTR98765432", amount: 50000, date: "2026-12-12" }] },
    ];
    const [p] = proposeWithAdvice(credits, invoices);
    expect(p?.invoice_id).toBe("b");
    expect(p?.reasons.join(" ")).toMatch(/advice/i);
  });

  it("exports open and paid invoices with balance and interest", () => {
    const csv = portalCsv([{ number: "N1", invoice_date: "2026-10-01", due_date: "2026-10-31", total: 10000, payments: [{ amount: 4000, date: "2026-11-15" }], status: "unpaid", paid_at: null, paid_amount: null }], "2026-12-13");
    const [head, row] = csv.trim().split("\r\n");
    expect(head).toContain("Interest so far");
    expect(row).toContain('"N1"');
    expect(row).toContain('"6000"');
  });
});
