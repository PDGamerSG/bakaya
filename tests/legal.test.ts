import { describe, expect, it } from "vitest";
import { addDays, checkEligibility, daysBetween, isValidGstin, isValidUdyam, monthsBetween, statutoryDueDate, statutoryInterest } from "@/lib/legal";
import { ladderFor } from "@/lib/ladder";
import { templateMessage, callOpening } from "@/lib/templates";

describe("s.15 due date", () => {
  it("uses the agreed date when it is within 45 days of acceptance", () => {
    expect(statutoryDueDate("2026-12-01", "2026-12-31")).toMatchObject({ dueDate: "2026-12-31", capped: false });
  });
  it("caps an agreed date beyond 45 days at 45 days", () => {
    expect(statutoryDueDate("2026-12-01", "2027-03-01")).toMatchObject({ dueDate: "2027-01-15", capped: true });
  });
  it("accepts exactly 45 days", () => {
    expect(statutoryDueDate("2026-12-01", "2027-01-15")).toMatchObject({ dueDate: "2027-01-15", capped: false });
  });
  it("defaults to 15 days when nothing is agreed in writing", () => {
    expect(statutoryDueDate("2026-12-01", null).dueDate).toBe("2026-12-16");
  });
});

describe("date helpers", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-25", 10)).toBe("2027-01-04");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("counts days between dates", () => {
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(daysBetween("2026-12-31", "2026-12-01")).toBe(-30);
  });
  it("counts whole months and leftover days", () => {
    expect(monthsBetween("2026-01-15", "2026-04-15")).toEqual({ months: 3, extraDays: 0 });
    expect(monthsBetween("2026-01-15", "2026-04-20")).toEqual({ months: 3, extraDays: 5 });
    expect(monthsBetween("2026-01-31", "2026-03-01")).toEqual({ months: 1, extraDays: 1 });
    expect(monthsBetween("2026-05-01", "2026-04-01")).toEqual({ months: 0, extraDays: 0 });
  });
});

describe("s.16 interest", () => {
  it("is zero on or before the due date", () => {
    const r = statutoryInterest(100000, "2026-12-31", "2026-12-31", 6.25);
    expect(r.interest).toBe(0);
    expect(r.daysOverdue).toBe(0);
  });
  it("compounds monthly at three times the bank rate", () => {
    // Due 2026-01-31, interest from 2026-02-01. Six full rests by 2026-07-31.
    const r = statutoryInterest(100000, "2026-01-31", "2026-07-31", 6.25);
    expect(r.annualRatePct).toBe(18.75);
    expect(r.monthlyRests).toBe(6);
    expect(r.extraDays).toBe(0);
    const expected = 100000 * (Math.pow(1 + 0.1875 / 12, 6) - 1);
    expect(r.interest).toBeCloseTo(expected, 1);
    // About Rs 9,750 on Rs 1 lakh for six months (PROJECT_PLAN.md §5).
    expect(r.interest).toBeGreaterThan(9700);
    expect(r.interest).toBeLessThan(9800);
  });
  it("adds pro-rata interest for days after the last rest", () => {
    const full = statutoryInterest(100000, "2026-01-31", "2026-07-31", 6.25).interest;
    const more = statutoryInterest(100000, "2026-01-31", "2026-08-15", 6.25).interest;
    expect(more).toBeGreaterThan(full);
  });
  it("follows the configured bank rate", () => {
    const low = statutoryInterest(100000, "2026-01-31", "2026-07-31", 5).interest;
    const high = statutoryInterest(100000, "2026-01-31", "2026-07-31", 6.25).interest;
    expect(high).toBeGreaterThan(low);
  });
  it("matches the demo spot check", () => {
    expect(statutoryInterest(233100, "2026-10-28", "2026-12-12", 6.25).interest).toBeCloseTo(5368.43, 1);
  });
});

describe("eligibility pre-check", () => {
  const ok = { udyam_no: "UDYAM-OD-19-0012345", category: "micro", nic_code: "13121" };
  it("passes a micro manufacturer with a valid Udyam number", () => {
    expect(checkEligibility(ok).eligible).toBe(true);
  });
  it("rejects traders (NIC 45, 46, 47)", () => {
    for (const nic of ["45200", "46411", "47711"]) expect(checkEligibility({ ...ok, nic_code: nic }).eligible).toBe(false);
  });
  it("rejects medium enterprises and missing Udyam", () => {
    expect(checkEligibility({ ...ok, category: "medium" }).eligible).toBe(false);
    expect(checkEligibility({ ...ok, udyam_no: null }).eligible).toBe(false);
  });
  it("always flags the pending Supreme Court question", () => {
    expect(checkEligibility(ok).flags.length).toBeGreaterThan(0);
  });
  it("validates GSTIN and Udyam formats", () => {
    expect(isValidGstin("21ABCDE1234F1ZC")).toBe(true);
    expect(isValidGstin("21ABCDE1234F1X5")).toBe(false);
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true); // published real example
    expect(isValidGstin("27AAPFU0939F1ZA")).toBe(false); // wrong check character
    expect(isValidUdyam("UDYAM-OD-19-0012345")).toBe(true);
    expect(isValidUdyam("UDYAM-OD-19-12345")).toBe(false);
  });
});

describe("reminder ladder", () => {
  it("schedules every stage relative to the due date", () => {
    const l = Object.fromEntries(ladderFor("2026-12-01", "2026-12-16").map((s) => [s.stage, s.trigger_date]));
    expect(l).toEqual({
      invoice_sent: "2026-12-01",
      pre_due_reminder: "2026-12-13",
      due_day_reminder: "2026-12-16",
      firm_reminder: "2026-12-19",
      voice_call: "2026-12-23",
      demand_letter: "2026-12-31",
      odr_packet: "2027-01-15",
    });
  });
});

describe("fallback wording", () => {
  const v = { buyer: "Mahesh", supplier: "Utkal Handloom Weavers", number: "UHW/1", amount: "88,200", due: "2026-12-16", link: "https://x/pay/t", interest: "1,148" };
  it("includes amount, invoice and link in every language", () => {
    for (const lang of ["hi-IN", "od-IN", "bn-IN", "en-IN"] as const) {
      for (const stage of ["invoice_sent", "pre_due_reminder", "due_day_reminder", "firm_reminder"] as const) {
        const m = templateMessage(stage, lang, v);
        expect(m).toContain("88,200");
        expect(m).toContain("UHW/1");
        expect(m).toContain("https://x/pay/t");
      }
    }
  });
  it("cites the statute and interest in the firm reminder", () => {
    expect(templateMessage("firm_reminder", "en-IN", v)).toMatch(/MSMED Act[\s\S]*1,148/);
  });
  it("discloses an automated caller in every language", () => {
    for (const lang of ["hi-IN", "od-IN", "bn-IN", "en-IN"] as const) {
      expect(callOpening(lang, v)).toMatch(/automated/i);
    }
  });
});

describe("month-end rests", () => {
  it("treats the last day of a shorter month as the rest date", () => {
    expect(monthsBetween("2026-01-31", "2026-02-28")).toEqual({ months: 1, extraDays: 0 });
    expect(monthsBetween("2026-01-31", "2026-02-27")).toEqual({ months: 0, extraDays: 27 });
  });
});

import { interestWithPayments } from "@/lib/legal";
describe("interest with part payments", () => {
  it("equals plain interest when nothing is paid", () => {
    const a = interestWithPayments(100000, "2026-01-31", "2026-07-31", [], 6.25);
    expect(a.interest).toBeCloseTo(9750, -2);
    expect(a.outstanding_principal).toBe(100000);
  });
  it("stops interest on each paid part from the day it is paid", () => {
    const none = interestWithPayments(100000, "2026-01-31", "2026-07-31", [], 6.25).interest;
    const half = interestWithPayments(100000, "2026-01-31", "2026-07-31", [{ amount: 50000, date: "2026-03-31" }], 6.25);
    expect(half.outstanding_principal).toBe(50000);
    expect(half.paid).toBe(50000);
    expect(half.interest).toBeLessThan(none);
    expect(half.interest).toBeGreaterThan(none / 2);
    expect(half.tranches).toHaveLength(2);
  });
  it("keeps interest owed after the principal is paid in full", () => {
    const r = interestWithPayments(100000, "2026-01-31", "2026-07-31", [{ amount: 100000, date: "2026-04-30" }], 6.25);
    expect(r.outstanding_principal).toBe(0);
    expect(r.interest).toBeGreaterThan(0);
    expect(r.totalDue).toBe(r.interest);
  });
  it("ignores payments dated after the as-of date", () => {
    const r = interestWithPayments(100000, "2026-01-31", "2026-03-31", [{ amount: 100000, date: "2026-05-01" }], 6.25);
    expect(r.outstanding_principal).toBe(100000);
  });
});
