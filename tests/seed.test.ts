import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VARIANTS, variantFor } from "@/lib/experiments";
import { ageing } from "@/lib/insights";
import { addDays, daysBetween, invoiceInterest, isValidGstin, round2, splitPayments } from "@/lib/legal";
import { parseStatement, proposeMatches } from "@/lib/reconcile";
import { businesses, buyers, demoInvoices, SANDBOX_TEMPLATES } from "@/lib/seed-data";

const today = "2026-12-12";
const codes: Record<string, string> = {
  Odisha: "21", "West Bengal": "19", Gujarat: "24", Maharashtra: "27", Delhi: "07",
  "Uttar Pradesh": "09", Karnataka: "29", "Tamil Nadu": "33", Jharkhand: "20",
  Rajasthan: "08", Telangana: "36", Kerala: "32", "Madhya Pradesh": "23", Assam: "18",
  Bihar: "10", "Andhra Pradesh": "37", Chhattisgarh: "22", Haryana: "06",
};

it("uses distinct fictional contacts and GSTINs matching the address state", () => {
  const customers = Object.values(buyers).flat();
  for (const b of [...businesses, ...customers]) {
    const state = "state" in b ? b.state : b.address.split(", ").at(-1)!;
    expect(isValidGstin(b.gstin)).toBe(true);
    expect(b.gstin.slice(0, 2)).toBe(codes[state]);
  }
  for (const b of customers) expect(b.phone).toMatch(/^\+91 90000 1\d{4}$/);
  for (const key of ["id", "phone", "gstin"] as const) {
    expect(new Set(customers.map((b) => b[key])).size).toBe(customers.length);
  }
});

// Expected size, GST rate and invoice value range of each demo ledger.
const SHAPE = {
  biz_utkal: { buyers: [13, 15], rows: [70, 90], gst: 5, min: 1, max: Infinity },
  biz_kalinga: { buyers: [10, 12], rows: [45, 55], gst: 18, min: 200000, max: 1500000 },
  biz_gopalpur: { buyers: [9, 11], rows: [30, 45], gst: 5, min: 20000, max: 600000 },
  biz_chilika: { buyers: [9, 11], rows: [30, 45], gst: 18, min: 50000, max: 1500000 },
} as const;

describe.each(SANDBOX_TEMPLATES)("%s demo ledger", (biz) => {
  const rows = demoInvoices(biz, today);
  const customers = buyers[biz];
  const shape = SHAPE[biz];

  it("covers twelve months with distinct invoice numbers and all reminder variants", () => {
    expect(customers.length).toBeGreaterThanOrEqual(shape.buyers[0]);
    expect(customers.length).toBeLessThanOrEqual(shape.buyers[1]);
    expect(rows.length).toBeGreaterThanOrEqual(shape.rows[0]);
    expect(rows.length).toBeLessThanOrEqual(shape.rows[1]);
    expect(new Set(rows.map((r) => r.number)).size).toBe(rows.length);
    expect(new Set(rows.map((r) => r.buyer))).toEqual(new Set(customers.map((b) => b.id)));
    expect(new Set(rows.map((r) => variantFor(r.buyer)))).toEqual(new Set(VARIANTS));
    expect(new Set(rows.map((r) => r.invoice_date.slice(0, 7))).size).toBeGreaterThanOrEqual(12);
    for (const r of rows) {
      expect(daysBetween(r.invoice_date, today)).toBeLessThanOrEqual(366);
      expect(r.invoice_date <= today).toBe(true);
      expect(r.number.split("/")[1]).toBe(r.invoice_date < "2026-04-01" ? "25-26" : "26-27");
    }
  });

  it("keeps cash, credits, interest and instalment targets consistent", () => {
    const methods = rows.flatMap((r) => r.payments.map((p) => p.method));
    expect(methods).toEqual(expect.arrayContaining(["early_discount", "credit_note"]));
    expect(rows.some((r) => r.interest_settled?.received)).toBe(true);
    expect(rows.some((r) => r.interest_settled?.waived)).toBe(true);
    for (const r of rows) {
      expect(r.gst_rate).toBe(shape.gst);
      expect(r.total).toBeGreaterThanOrEqual(shape.min);
      expect(r.total).toBeLessThanOrEqual(shape.max);
      expect(r.subtotal).toBe(r.items.reduce((sum, i) => sum + i.qty * i.rate, 0));
      expect(r.total).toBe(round2(r.subtotal * (1 + r.gst_rate / 100)));
      const { cash, credited } = splitPayments(r.payments);
      expect(cash + credited).toBe(r.paid_amount ?? 0);
      expect(r.payments.every((p) => p.amount > 0 && p.date >= r.invoice_date && p.date <= today)).toBe(true);
      if (r.paid_at) {
        expect(cash + credited).toBe(r.total);
        const settled = r.interest_settled;
        expect((settled?.received ?? 0) + (settled?.waived ?? 0)).toBe(invoiceInterest(r, r.paid_at).interest);
      } else {
        expect(cash + credited).toBeLessThan(r.total);
      }
      if (r.plan) {
        expect(r.promise_date).toBe(r.plan[0].date);
        expect(r.plan.at(-1)?.paid_target).toBe(r.total);
        expect(r.plan.reduce((sum, p) => sum + p.amount, cash + credited)).toBe(r.total);
      }
    }
  });

  it("populates every dashboard age bucket, with live and broken promises and a dispute", () => {
    const open = rows.filter((r) => !r.paid_at);
    expect(open.some((r) => r.plan)).toBe(true);
    expect(open.some((r) => r.status === "promised" && !r.plan && r.promise_date! > today)).toBe(true);
    expect(open.some((r) => r.history.call === "broken" && r.callPromise! < today)).toBe(true);
    expect(open.some((r) => r.dispute?.status === "open")).toBe(true);
    const report = ageing(open.map((r) => ({
      ...r, buyer_id: r.buyer, buyer_name: r.buyer, balance: r.total - (r.paid_amount ?? 0),
    })), today);
    expect(report.buckets.every((b) => b.amount > 0)).toBe(true);
    const days = open.map((r) => daysBetween(r.due_date, today));
    for (const start of [1, 31, 61, 91]) {
      expect(days.some((d) => d >= start && (start === 91 || d < start + 30))).toBe(true);
    }
  });
});

it("retains the six original invoice dates, buyers, amounts and payment status", () => {
  const rows = SANDBOX_TEMPLATES.flatMap((biz) => demoInvoices(biz, today));
  for (const [number, buyer, offset, total] of [
    ["UHW/26-27/041", "buy_shreeram", -90, 233100],
    ["UHW/26-27/052", "buy_shreeram", -40, 88200],
    ["UHW/26-27/058", "buy_bharat", -20, 79800],
    ["UHW/26-27/063", "buy_puri", -5, 168000],
    ["UHW/26-27/030", "buy_bharat", -70, 73500],
    ["KFW/26-27/112", "buy_steel", -35, 343380],
  ] as const) {
    expect(rows.find((r) => r.number === number)).toMatchObject({
      buyer, total, invoice_date: addDays(today, offset), paid_at: number.endsWith("030") ? addDays(today, -31) : null,
    });
  }
});

it("matches the bank sample against the complete Utkal ledger", () => {
  const { rows, skipped } = parseStatement(readFileSync("public/samples/bank-statement-sample.csv", "utf8"));
  const open = demoInvoices("biz_utkal", today).filter((r) => !r.paid_at).map((r) => ({
    ...r, id: r.number, outstanding: r.total - (r.paid_amount ?? 0),
    buyer_name: buyers.biz_utkal.find((b) => b.id === r.buyer)!.name,
  }));
  expect(skipped).toEqual([]);
  expect(proposeMatches(rows, open).map((p) => p && [p.number, p.amount, p.confidence])).toEqual([
    ["UHW/26-27/041", 233100, "high"], ["UHW/26-27/052", 88200, "high"],
    ["UHW/26-27/058", 30000, "medium"], ["UHW/26-27/063", 168000, "high"], null,
  ]);
});
