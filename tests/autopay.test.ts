import { describe, expect, it } from "vitest";
import { dueDebits, noticeDue } from "@/lib/autopay";

const plan = [
  { amount: 10000, date: "2026-12-10", paid_target: 10000 },
  { amount: 10000, date: "2026-12-20", paid_target: 20000 },
  { amount: 30000, date: "2027-01-05", paid_target: 50000 },
];

describe("UPI AutoPay for instalments", () => {
  it("debits only the instalments that have fallen due and are not yet paid", () => {
    expect(dueDebits(plan, 0, "2026-12-13", 50000)).toEqual([{ date: "2026-12-10", amount: 10000, needs_approval: false }]);
    expect(dueDebits(plan, 10000, "2026-12-13", 40000)).toEqual([]);
    expect(dueDebits(plan, 4000, "2026-12-21", 46000)).toEqual([
      { date: "2026-12-10", amount: 6000, needs_approval: false },
      { date: "2026-12-20", amount: 10000, needs_approval: false },
    ]);
  });
  it("marks debits above ₹15,000 as needing the buyer's approval", () => {
    expect(dueDebits(plan, 20000, "2027-01-05", 30000)).toEqual([{ date: "2027-01-05", amount: 30000, needs_approval: true }]);
  });
  it("sends one pre-debit notice the day before", () => {
    expect(noticeDue(plan, 10000, "2026-12-19", [])?.date).toBe("2026-12-20");
    expect(noticeDue(plan, 10000, "2026-12-19", ["2026-12-20"])).toBeNull();
    expect(noticeDue(plan, 20000, "2026-12-19", [])).toBeNull();
  });
});
