import { describe, expect, it } from "vitest";
import { allocate, isPaymentReport, paymentDraftText, readAmount, readMode, type PaymentDraft } from "../src/lib/owner-payment-rules";

describe("payment received through the owner chat", () => {
  it("reads amounts in words and scripts", () => {
    expect(readAmount("Kalinga ne aaj 20 hazaar cash diya")).toBe(20000);
    expect(readAmount("Shree Ram paid ₹15,500 by UPI")).toBe(15500);
    expect(readAmount("1.5 lakh mila Jagannath se")).toBe(150000);
    expect(readAmount("कलिंगा ने २० हज़ार दिया")).toBe(20000);
    expect(readAmount("ଶ୍ରୀରାମ ୫୦୦୦୦ ଦେଲେ")).toBe(50000);
    expect(readAmount("got 20k from them")).toBe(20000);
    expect(readAmount("aaj 5 tarikh ko diya")).toBeNull();
    expect(readAmount("sent 20 kg")).toBeNull();
  });

  it("tells a payment from a sale", () => {
    expect(isPaymentReport("Kalinga ne aaj 20 hazaar cash diya")).toBe(true);
    expect(isPaymentReport("sent 120 sarees to Shree Ram, ₹1,850 each")).toBe(false);
    expect(isPaymentReport("how much does Kalinga owe?")).toBe(false);
    expect(readMode("paid 5000 on gpay")).toBe("upi");
    expect(readMode("cheque diya 40000")).toBe("cheque");
    expect(readMode("20 hazaar diya")).toBe("cash");
  });

  it("allocates oldest due first and never past the balance", () => {
    const open = [
      { invoice_id: "b", number: "B", due_date: "2026-11-01", balance: 30000 },
      { invoice_id: "a", number: "A", due_date: "2026-10-01", balance: 12000 },
    ];
    expect(allocate(20000, open)).toEqual({ allocations: [{ invoice_id: "a", number: "A", amount: 12000, clears: true }, { invoice_id: "b", number: "B", amount: 8000, clears: false }], unallocated: 0 });
    expect(allocate(50000, open).unallocated).toBe(8000);
  });

  it("writes the confirmation card with code-filled amounts", () => {
    const d: PaymentDraft = { type: "payment", buyer_id: "x", buyer_name: "Kalinga", amount: 20000, mode: "cash", allocations: [{ invoice_id: "a", number: "A", amount: 12000, clears: true }, { invoice_id: "b", number: "B", amount: 8000, clears: false }], unallocated: 0, paid_on: "2026-12-13", transcript: "", created_at: "2026-12-13" };
    expect(paymentDraftText(d, "en-IN")).toBe("₹20,000 cash from Kalinga, oldest invoice first: A ₹12,000 ✓, B ₹8,000. Reply HAAN to record it, NAHI to cancel.");
    expect(paymentDraftText(d, "hi-IN")).toContain("नकद");
  });
});

describe("Devanagari payment report from the homepage example", () => {
  it("reads amount, cash mode and a payment report", () => {
    const text = "Kalinga ने आज 20 हज़ार कैश दिया";
    expect(isPaymentReport(text)).toBe(true);
    expect(readAmount(text)).toBe(20000);
    expect(readMode(text)).toBe("cash");
  });
});
