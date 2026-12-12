import { describe, expect, it } from "vitest";
import { nudgeKey, nudgeMessage, pickNudge } from "@/lib/nudges";

// Accepted 2 Nov 2026, due 17 Nov (15 days, nothing agreed), day 45 = 17 Dec.
const inv = { subtotal: 84000, gst_amount: 4200, total: 88200, invoice_date: "2026-11-02", acceptance_date: "2026-11-02", due_date: "2026-11-17", status: "unpaid", paid_at: null, promise_date: null, payments: [] as { amount: number }[] };
const none = new Set<string>();

describe("deadline nudges", () => {
  it("nudges in the week before day 45", () => {
    expect(pickNudge(inv, "Shree Ram Textiles", "2026-12-09", true, none)).toBeNull();
    const n = pickNudge(inv, "Shree Ram Textiles", "2026-12-14", true, none);
    expect(n).toMatchObject({ id: "day45", date: "2026-12-17", in_days: 3 });
  });
  it("never nudges the same deadline twice", () => {
    const sent = new Set([nudgeKey("day45", "2026-12-17")]);
    expect(pickNudge(inv, "Shree Ram Textiles", "2026-12-15", true, sent)).toBeNull();
  });
  it("nudges before the financial year end with the tax timing estimate", () => {
    const n = pickNudge(inv, "Shree Ram Textiles", "2027-03-15", true, none);
    expect(n?.id).toBe("fy_end");
    expect(n?.amount).toBeCloseTo(84000 * 0.2517, 0);
  });
  it("orders Form I before the GST 180-day reversal for a company buyer", () => {
    const first = pickNudge(inv, "Bharat Garments Pvt Ltd", "2027-04-20", true, none);
    expect(first).toMatchObject({ id: "form_i", date: "2027-04-30" });
    const second = pickNudge(inv, "Bharat Garments Pvt Ltd", "2027-04-20", true, new Set([nudgeKey("form_i", "2027-04-30")]));
    expect(second).toMatchObject({ id: "gst_180", date: "2027-05-01", amount: 4200 });
  });
  it("keeps only the GST nudge when the supplier is not an eligible MSE", () => {
    expect(pickNudge(inv, "Shree Ram Textiles", "2026-12-14", false, none)).toBeNull();
    expect(pickNudge(inv, "Shree Ram Textiles", "2027-04-20", false, none)?.id).toBe("gst_180");
  });
  it("stays quiet before the due date, while a promise holds, and once paid", () => {
    expect(pickNudge({ ...inv, due_date: "2026-12-16" }, "X", "2026-12-14", true, none)).toBeNull();
    expect(pickNudge({ ...inv, status: "promised", promise_date: "2026-12-20" }, "X", "2026-12-14", true, none)).toBeNull();
    expect(pickNudge({ ...inv, status: "paid", paid_at: "2026-12-01" }, "X", "2026-12-14", true, none)).toBeNull();
  });
  it("writes the balance and date by code in every language", () => {
    const part = { ...inv, payments: [{ amount: 20000 }] };
    const n = pickNudge(part, "Shree Ram Textiles", "2026-12-14", true, none)!;
    for (const lang of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) {
      const m = nudgeMessage(n, lang, { buyer: "Ramesh", supplier: "Utkal", number: "UHW-1", link: "https://x/pay/t" }, part);
      expect(m.body).toContain("68,200");
      expect(m.body).toContain("2026-12-17");
      expect(m.english).toContain("s.15");
      expect(m.body).not.toMatch(/43B|37\(2\)|MSME Form I|MSME-1/);
    }
  });
});

import { formIFiling } from "@/lib/insights";
describe("Form I filing choice", () => {
  it("picks the half-year that already ended with the dues past 45 days", () => {
    expect(formIFiling("2026-12-17", "2027-04-20")).toMatchObject({ ends: "2027-03-31", filing_due: "2027-04-30" });
    expect(formIFiling("2026-12-17", "2026-12-20")).toMatchObject({ ends: "2027-03-31", filing_due: "2027-04-30" });
    expect(formIFiling("2026-12-17", "2027-05-02")).toMatchObject({ ends: "2027-09-30", filing_due: "2027-10-31" });
    expect(formIFiling("2027-04-10", "2027-04-20")).toMatchObject({ ends: "2027-09-30" });
  });
});
