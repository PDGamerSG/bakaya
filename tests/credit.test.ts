import { describe, expect, it } from "vitest";
import { agreedDate, creditCheck } from "@/lib/credit";
import { addDays, statutoryDueDate } from "@/lib/legal";
import { CreditQuery, CreditTermsBody } from "@/lib/schemas";

const today = "2026-12-13";
const unlimited = { credit_limit: null };
const open = (balance: number, daysLate = 0) => ({ balance, due_date: addDays(today, -daysLate) });
const paid = (daysLate: number) => ({ due_date: addDays(today, -daysLate), paid_at: today });

describe("buyer credit", () => {
  it("keeps missing history and limits distinct from zero", () => {
    expect(creditCheck(unlimited, [], [], 1000, today)).toMatchObject({
      verdict: "ok", exposure: 0, limit: null, headroom: null, onTimeShare: null, suggestedAdvancePct: 0,
    });
    expect(creditCheck({ credit_limit: 0 }, [], [], 1, today).verdict).toBe("stop");
  });

  it("includes principal before it is due and leaves the proposed sale out of exposure", () => {
    const result = creditCheck({ credit_limit: "1000.90" }, [open(10.1, -5), open(20.2, 3)], [paid(0)], 900, today);
    expect(result).toMatchObject({ exposure: 30.3, headroom: 970.6, verdict: "ok", onTimeShare: 1, worstOpenDaysOverdue: 3 });
  });

  it("warns at the exact limit, even with fractional rupees", () => {
    expect(creditCheck({ credit_limit: 0.3 }, [open(0.1)], [], 0.2, today))
      .toMatchObject({ verdict: "caution", headroom: 0.2, suggestedAdvancePct: 0 });
  });

  it.each([
    [75, "ask_advance", 25], [74.99, "ask_advance", 50], [50, "ask_advance", 50], [49.99, "stop", 100],
  ])("rounds up the advance with %s remaining on a 100 sale", (limit, verdict, suggestedAdvancePct) => {
    expect(creditCheck({ credit_limit: Number(limit) }, [], [], 100, today)).toMatchObject({ verdict, suggestedAdvancePct });
  });

  it("shows an existing shortfall even without a new sale", () => {
    expect(creditCheck({ credit_limit: 90 }, [open(100)], [], 0, today)).toMatchObject({ headroom: -10, verdict: "stop" });
  });

  it("uses the score's average across overdue open and settled invoices", () => {
    expect(creditCheck(unlimited, [open(100, 60)], [paid(0)], 100, today)).toMatchObject({ avgDaysLate: 30, verdict: "ok" });
    expect(creditCheck(unlimited, [open(100, 62)], [paid(0)], 100, today))
      .toMatchObject({ avgDaysLate: 31, verdict: "ask_advance", suggestedAdvancePct: 50 });
  });

  it("uses only settled invoices for the under-half threshold", () => {
    const history = [paid(0), paid(1)];
    expect(creditCheck(unlimited, [], history, 10, today)).toMatchObject({ verdict: "ok", onTimeShare: 0.5 });
    expect(creditCheck(unlimited, [], [...history, paid(2)], 10, today))
      .toMatchObject({ verdict: "ask_advance", onTimeShare: 1 / 3, suggestedAdvancePct: 25 });
  });

  it("stops above 90 days even when the average is low and the sale fits", () => {
    expect(creditCheck(unlimited, [open(1, 90)], [], 10, today).verdict).toBe("ask_advance");
    const result = creditCheck({ credit_limit: 100 }, [open(1, 91)], [paid(0), paid(0), paid(0)], 10, today);
    expect(result).toMatchObject({ verdict: "stop", worstOpenDaysOverdue: 91, suggestedAdvancePct: 100 });
    expect(result.reasons.join(" ")).toContain("91 days");
  });

  it("accepts cleared terms, zero and 45 days and explains the statutory cap", () => {
    for (const credit_days of [null, 0, 45]) expect(CreditTermsBody.safeParse({ credit_limit: null, credit_days }).success).toBe(true);
    expect(() => CreditTermsBody.parse({ credit_limit: 0, credit_days: 46 })).toThrow(/45 days/);
    for (const credit_days of [-1, 0.5]) expect(CreditTermsBody.safeParse({ credit_limit: 0, credit_days }).success).toBe(false);
    for (const credit_limit of [-1, 0.001]) expect(CreditTermsBody.safeParse({ credit_limit, credit_days: null }).success).toBe(false);
    for (const amount of ["-10", "abc", "", "0.001"]) expect(CreditQuery.safeParse({ amount }).success).toBe(false);
  });

  it("uses the explicit agreement first, then saved terms, then the legal default", () => {
    expect(agreedDate(today, "2026-12-20", 30)).toBe("2026-12-20");
    expect(agreedDate(today, null, 0)).toBe(today);
    expect(agreedDate(today, null, 30)).toBe("2027-01-12");
    expect(statutoryDueDate(today, agreedDate(today, null, null)).dueDate).toBe("2026-12-28");
  });
});
