import { describe, expect, it } from "vitest";
import { guessCategory } from "@/lib/dispute-rules";
import { interestWithPayments, splitPayments } from "@/lib/legal";

describe("disputes", () => {
  it("guesses the category from what the buyer said", () => {
    expect(guessCategory("20 sarees were damaged")).toBe("quality");
    expect(guessCategory("माल कम आया")).toBe("short_supply");
    expect(guessCategory("the rate is wrong")).toBe("price_mismatch");
    expect(guessCategory("we never got the second lot, not received")).toBe("not_received");
    expect(guessCategory(null)).toBe("other");
  });
  it("keeps credit notes out of cash recovered", () => {
    expect(splitPayments([{ amount: 10000, date: "2026-12-01" }, { amount: 5000, date: "2026-11-17", method: "credit_note" }])).toEqual({ cash: 10000, credited: 5000 });
    expect(splitPayments(null)).toEqual({ cash: 0, credited: 0 });
  });
  it("charges no interest on the credited part", () => {
    const due = "2026-11-17";
    const full = interestWithPayments(100000, due, "2027-01-17");
    const credited = interestWithPayments(100000, due, "2027-01-17", [{ amount: 20000, date: due, method: "credit_note" }]);
    const smaller = interestWithPayments(80000, due, "2027-01-17");
    expect(credited.outstanding_principal).toBe(80000);
    expect(credited.interest).toBeCloseTo(smaller.interest, 2);
    expect(credited.interest).toBeLessThan(full.interest);
  });
});
