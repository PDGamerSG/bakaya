import { describe, expect, it } from "vitest";
import { addYears, limitationClock, paymentEvents, unwrittenPayments } from "@/lib/limitation";

describe("limitation clock", () => {
  it("runs three years from the due date", () => {
    const c = limitationClock("2026-10-28", [], "2026-12-13");
    expect(c.time_bar).toBe("2029-10-28");
    expect(c.warn).toBe(false);
  });
  it("restarts on a part payment or written acknowledgement made in time", () => {
    expect(limitationClock("2026-10-28", [{ date: "2027-02-01", kind: "part_payment" }], "2026-12-13").time_bar).toBe("2030-02-01");
    expect(limitationClock("2026-10-28", [{ date: "2028-05-10", kind: "acknowledgement" }], "2026-12-13").basis).toMatch(/s\.18/);
  });
  it("ignores events after the bar and warns in the last 180 days", () => {
    const c = limitationClock("2023-06-30", [{ date: "2026-07-01", kind: "acknowledgement" }], "2026-03-01");
    expect(c.time_bar).toBe("2026-06-30");
    expect(c.warn).toBe(true);
  });
  it("handles 29 February and keeps only real receipts", () => {
    expect(addYears("2028-02-29", 3)).toBe("2031-02-28");
    expect(paymentEvents([{ amount: 1, date: "2027-01-01", method: "credit_note" }, { amount: 1, date: "2027-02-01", method: "bank" }])).toEqual([{ date: "2027-02-01", kind: "part_payment", via: "bank transfer" }]);
  });
  it("does not let cash with no written trail restart the clock (s.19 proviso)", () => {
    const pays = [
      { amount: 5000, date: "2027-01-10", method: "recorded_by_owner", reference: "cash · owner chat" },
      { amount: 5000, date: "2027-03-01", method: "recorded_by_owner", reference: "upi · owner chat" },
      { amount: 5000, date: "2027-04-01", method: "recorded_by_owner" },
    ];
    expect(paymentEvents(pays)).toEqual([{ date: "2027-03-01", kind: "part_payment", via: "UPI" }]);
    expect(unwrittenPayments(pays)).toEqual(["2027-01-10", "2027-04-01"]);
    const c = limitationClock("2026-10-28", paymentEvents(pays), "2026-12-13", unwrittenPayments(pays));
    expect(c.time_bar).toBe("2030-03-01");
    expect(c.basis).toMatch(/by UPI/);
    expect(c.note).toMatch(/2027-01-10, 2027-04-01/);
    expect(limitationClock("2026-10-28", [], "2026-12-13").note).toBeNull();
  });
});
