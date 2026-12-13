import { describe, expect, it } from "vitest";
import { buyerBalance, selectedPrincipal } from "@/lib/buyer-balance";
import { settlement } from "@/lib/legal";

const today = "2026-12-13";
const invoice = { total: 1000, due_date: "2026-10-15", status: "unpaid" as const, interest_settled: null };

describe("buyer balances", () => {
  it("matches the settlement date and total after a part payment and credit", () => {
    const account = settlement({ ...invoice, payments: [
      { amount: 110, date: invoice.due_date, method: "credit_note" },
      { amount: 210, date: "2026-11-15", reference: "partial" },
    ] }, today);
    expect(buyerBalance(invoice, account)).toMatchObject({
      total: 1000, amount_paid: 210, credited: 110, balance: 680, as_of: today,
      interest_so_far: account.interest.interest, total_due_now: account.interest.totalDue, receipt: null,
    });
  });

  it("receipts the final payment with its own reference and any separately recorded interest", () => {
    const paid = { ...invoice, status: "paid" as const, interest_settled: { received: 12.45, waived: 12.45, on: today, option: "middle" } };
    const account = settlement({ ...paid, payments: [
      { amount: 300, date: today, reference: "first" },
      { amount: 700, date: today, reference: "last" },
    ] }, today);
    expect(buyerBalance(paid, account)).toMatchObject({
      total_due_now: 0, balance: 0, receipt: { amount: 712.45, reference: "last", date: today },
    });
  });

  it("does not receipt a discount as money received", () => {
    const paid = { ...invoice, status: "paid" as const };
    const account = settlement({ ...paid, payments: [
      { amount: 980, date: today, reference: "ref" },
      { amount: 20, date: today, method: "early_discount" },
    ] }, today);
    expect(buyerBalance(paid, account).receipt).toEqual({ amount: 980, reference: "ref", date: today });
  });

  it("receipts the actual transfer when an imported part payment has a later synthetic date", () => {
    const paid = { ...invoice, due_date: "2027-01-01", status: "paid" as const };
    const account = settlement({ ...paid, payments: [
      { amount: 120, date: paid.due_date, method: "imported", reference: "import line 1" },
      { amount: 880, date: today, reference: "transfer" },
    ] }, today);
    expect(buyerBalance(paid, account).receipt).toEqual({ amount: 880, reference: "transfer", date: today });
  });

  it("adds the selected principal to the paise", () => {
    expect(selectedPrincipal([{ balance: 100.1 }, { balance: 100.2 }])).toBe(200.3);
  });
});
