import { describe, expect, it } from "vitest";
import { buyerCost, buyerDeadlines, cashForecast, formIPeriod, fyEnd, isCompany, scoreBuyer, settlementBand } from "@/lib/insights";

const inv = { subtotal: 84000, gst_amount: 4200, total: 88200, invoice_date: "2026-11-02", acceptance_date: "2026-11-02", due_date: "2026-11-17", status: "unpaid", paid_at: null, promise_date: null };

describe("calendar helpers", () => {
  it("finds the financial year end", () => {
    expect(fyEnd("2026-12-12")).toBe("2027-03-31");
    expect(fyEnd("2027-02-01")).toBe("2027-03-31");
    expect(fyEnd("2027-04-01")).toBe("2028-03-31");
  });
  it("finds the MSME Form I half-year and filing date", () => {
    expect(formIPeriod("2026-12-12")).toMatchObject({ ends: "2027-03-31", filing_due: "2027-04-30" });
    expect(formIPeriod("2026-06-01")).toMatchObject({ ends: "2026-09-30", filing_due: "2026-10-31" });
    expect(formIPeriod("2027-02-10")).toMatchObject({ ends: "2027-03-31", filing_due: "2027-04-30" });
  });
  it("detects company buyers", () => {
    expect(isCompany("Bharat Garments Pvt Ltd")).toBe(true);
    expect(isCompany("Tata Steel Limited")).toBe(true);
    expect(isCompany("Shree Ram Textiles")).toBe(false);
  });
});

describe("buyer cost", () => {
  it("is all upcoming before the due date", () => {
    const c = buyerCost(inv, "Bharat Garments Pvt Ltd", "2026-11-10", true);
    expect(c.applies).toBe(false);
  });
  it("counts interest and possible tax deferral once overdue, and Form I after 45 days for companies", () => {
    const c = buyerCost(inv, "Bharat Garments Pvt Ltd", "2026-12-20", true);
    const by = Object.fromEntries(c.items.map((i) => [i.id, i]));
    expect(by.s16_interest.status).toBe("now");
    expect(by.s43bh.status).toBe("now");
    expect(by.s43bh.amount).toBeCloseTo(84000 * 0.2517, 0);
    expect(by.msme_form_1.status).toBe("now");
    expect(by.gst_r37.status).toBe("upcoming");
    expect(c.applies).toBe(true);
  });
  it("skips Form I for non-company buyers and tax estimates for ineligible suppliers", () => {
    const c = buyerCost(inv, "Shree Ram Textiles", "2026-12-20", false);
    const by = Object.fromEntries(c.items.map((i) => [i.id, i]));
    expect(by.msme_form_1.status).toBe("not_applicable");
    expect(by.s43bh.status).toBe("not_applicable");
  });
  it("flags GST credit reversal after 180 days", () => {
    const c = buyerCost(inv, "X", "2027-05-05", true);
    expect(c.items.find((i) => i.id === "gst_r37")?.status).toBe("now");
  });
  it("lists future deadlines in order", () => {
    const d = buyerDeadlines(inv, "Bharat Garments Pvt Ltd", "2026-11-10");
    expect(d[0].date).toBe("2026-11-17");
    expect(d.map((x) => x.date)).toEqual([...d.map((x) => x.date)].sort());
  });
});

describe("buyer score", () => {
  it("rewards on-time payers and punishes broken promises", () => {
    const good = scoreBuyer([{ ...inv, status: "paid", paid_at: "2026-11-15" }], 0, "2026-12-12");
    const bad = scoreBuyer([inv], 2, "2026-12-12");
    expect(good.grade).toBe("A");
    expect(bad.score).toBeLessThan(good.score);
    expect(bad.broken_promises).toBe(2);
  });
});

describe("settlement and forecast", () => {
  it("offers principal-only, half-interest and full options when overdue", () => {
    const s = settlementBand(inv, "2026-12-20")!;
    expect(s.options.map((o) => o.id)).toEqual(["fast", "middle", "full"]);
    expect(s.options[0].amount).toBe(88200);
    expect(s.options[2].amount).toBeGreaterThan(88200);
    expect(settlementBand(inv, "2026-11-10")).toBeNull();
  });
  it("weights expected cash by buyer score", () => {
    const f = cashForecast([{ total: 100000, due_date: "2026-12-20", promise_date: null, status: "unpaid", buyer_score: 50 }], "2026-12-12");
    expect(f.face_value).toBe(100000);
    expect(f.expected).toBeLessThan(100000);
  });
});

import { compare } from "@/lib/agreement";
describe("second-opinion agreement", () => {
  const a = { buyer_name: "Shree Ram Textiles", items: [{ qty: 10, rate: 1850 }], gst_rate: 5, delivery_date: "2026-12-11", agreed_credit_days: 30, agreed_due_date: null };
  it("scores full agreement as high", () => {
    expect(compare(a, { ...a, buyer_name: "shree ram textiles" })).toMatchObject({ agreement: 100, badge: "high", mismatches: [] });
  });
  it("names the fields that disagree", () => {
    const r = compare(a, { ...a, items: [{ qty: 10, rate: 1500 }], gst_rate: null });
    expect(r.mismatches).toEqual(["rates", "gst"]);
    expect(r.badge).toBe("check");
  });
});

import { createHmac } from "node:crypto";
import { verifyHexHmac } from "@/lib/hmac";
describe("webhook signature", () => {
  const raw = '{"event":"payment_link.paid"}';
  const sig = createHmac("sha256", "s3cret").update(raw).digest("hex");
  it("accepts the right signature and rejects tampering", () => {
    expect(verifyHexHmac(raw, sig, "s3cret")).toBe(true);
    expect(verifyHexHmac(raw + " ", sig, "s3cret")).toBe(false);
    expect(verifyHexHmac(raw, sig, "other")).toBe(false);
    expect(verifyHexHmac(raw, null, "s3cret")).toBe(false);
  });
});
