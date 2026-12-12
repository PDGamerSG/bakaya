import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, isAgreement, planOfferText, proposePlan, validLimits } from "@/lib/negotiate";

const today = "2026-12-12";
const sum = (p: { instalments: { amount: number }[] }) => Math.round(p.instalments.reduce((s, x) => s + x.amount, 0) * 100) / 100;

describe("negotiation within owner limits", () => {
  it("builds a default plan that adds up to the balance to the paisa", () => {
    const p = proposePlan(88200.5, today, DEFAULT_LIMITS)!;
    expect(p.instalments).toHaveLength(3);
    expect(p.instalments[0]).toEqual({ amount: 22050, date: today });
    expect(sum(p)).toBe(88200.5);
    expect(p.instalments[2].date).toBe("2027-02-10");
    expect(p.clamped).toEqual([]);
  });
  it("clamps what the buyer asks for to the owner's limits and says so", () => {
    const p = proposePlan(100000, today, DEFAULT_LIMITS, { parts: 6, first_amount: 5000, by_date: "2027-06-30" })!;
    expect(p.instalments).toHaveLength(3);
    expect(p.instalments[0].amount).toBe(25000);
    expect(p.instalments.at(-1)!.date).toBe("2027-02-10");
    expect(p.clamped).toHaveLength(3);
    expect(sum(p)).toBe(100000);
  });
  it("keeps a buyer's better offer", () => {
    const p = proposePlan(100000, today, DEFAULT_LIMITS, { parts: 2, first_amount: 60000, by_date: "2027-01-10" })!;
    expect(p.instalments).toEqual([{ amount: 60000, date: today }, { amount: 40000, date: "2027-01-10" }]);
  });
  it("offers no plan when the owner allows only one payment", () => {
    expect(proposePlan(100000, today, { ...DEFAULT_LIMITS, max_instalments: 1 })).toBeNull();
  });
  it("reads a short yes in four languages and nothing longer", () => {
    for (const y of ["yes", "OK", "theek hai", "हाँ", "ହଁ", "হ্যাঁ", "ঠিক আছে"]) expect(isAgreement(y)).toBe(true);
    for (const n of ["yes but not now", "no", "maybe next week"]) expect(isAgreement(n)).toBe(false);
  });
  it("writes amounts and dates by code in the offer", () => {
    const p = proposePlan(90000, today, DEFAULT_LIMITS)!;
    for (const l of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) expect(planOfferText(l, p)).toContain("₹22,500");
  });
  it("sanitises owner settings", () => {
    expect(validLimits({ max_instalments: 12, latest_days: 1, min_today_pct: -5, early_discount_pct: 9, early_days: 0 })).toEqual({ max_instalments: 6, latest_days: 7, min_today_pct: 0, early_discount_pct: 3, early_days: 1 });
  });
});

import { earlyDiscountLine, earlyDiscountOffer } from "@/lib/negotiate";
describe("early-payment discount", () => {
  const inv = { total: 100000, due_date: "2027-01-11", status: "unpaid", paid_so_far: 0 };
  it("is open until N days before the due date and shows its annual cost", () => {
    const o = earlyDiscountOffer(inv, "2026-12-20", { pct: 1, days_before_due: 15 })!;
    expect(o).toMatchObject({ pay_by: "2026-12-27", amount_off: 1000, pay_amount: 99000 });
    expect(o.annualised_cost_pct).toBeCloseTo(24.58, 1);
    expect(earlyDiscountOffer(inv, "2026-12-28", { pct: 1, days_before_due: 15 })).toBeNull();
  });
  it("is off at 0% and for part-paid invoices", () => {
    expect(earlyDiscountOffer(inv, "2026-12-20", { pct: 0, days_before_due: 15 })).toBeNull();
    expect(earlyDiscountOffer({ ...inv, paid_so_far: 10 }, "2026-12-20", { pct: 1, days_before_due: 15 })).toBeNull();
  });
  it("writes the line by code", () => {
    expect(earlyDiscountLine("hi-IN", { pct: 1, pay_by: "2026-12-27", amount_off: 1000 })).toContain("₹1,000");
  });
});
