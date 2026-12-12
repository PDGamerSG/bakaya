import { describe, expect, it } from "vitest";
import { ageing } from "@/lib/insights";

const row = (o: Partial<Parameters<typeof ageing>[0][number]>) => ({ buyer_id: "b", buyer_name: "B", balance: 0, due_date: "2026-12-01", invoice_date: "2026-11-16", status: "unpaid", total: 0, paid_at: null, ...o });

describe("ageing", () => {
  const today = "2026-12-12";
  const rows = [
    row({ buyer_id: "a", buyer_name: "A", balance: 100, total: 100, due_date: "2026-12-20", invoice_date: "2026-12-05" }), // not due
    row({ buyer_id: "a", buyer_name: "A", balance: 200, total: 200, due_date: "2026-12-02" }), // 10 late
    row({ buyer_id: "b", buyer_name: "B", balance: 300, total: 300, due_date: "2026-11-02", invoice_date: "2026-10-18" }), // 40 late
    row({ buyer_id: "b", buyer_name: "B", balance: 400, total: 400, due_date: "2026-10-01", invoice_date: "2026-09-16" }), // 72 late
    row({ buyer_id: "c", buyer_name: "C", balance: 500, total: 500, due_date: "2026-08-01", invoice_date: "2026-07-17" }), // 133 late
    row({ buyer_id: "a", buyer_name: "A", status: "paid", total: 1000, invoice_date: "2026-10-01", due_date: "2026-10-16", paid_at: "2026-10-11" }),
    row({ buyer_id: "b", buyer_name: "B", status: "paid", total: 1000, invoice_date: "2026-10-01", due_date: "2026-10-16", paid_at: "2026-10-31" }),
  ];
  const a = ageing(rows, today);
  it("buckets balances by days past due", () => {
    expect(a.buckets.map((b) => b.amount)).toEqual([100, 200, 300, 400, 500]);
    expect(a.beyond_45_days).toBe(900);
    expect(a.buckets[4].share).toBeCloseTo(500 / 1500, 2);
  });
  it("groups by buyer, largest first", () => {
    expect(a.by_buyer.map((b) => [b.buyer_id, b.total])).toEqual([["b", 700], ["c", 500], ["a", 300]]);
    expect(a.by_buyer[0].buckets).toMatchObject({ d16_45: 300, d46_90: 400 });
  });
  it("computes DSO, days to pay and on-time share", () => {
    // invoiced in the last 90 days (after 2026-09-13): 100 + 200 + 300 + 400 + 1000 + 1000 = 3000
    expect(a.dso_days).toBe(Math.round((1500 / 3000) * 90));
    expect(a.avg_days_to_pay).toBe(20);
    expect(a.on_time_share).toBe(0.5);
  });
  it("handles an empty ledger", () => {
    expect(ageing([], today)).toMatchObject({ dso_days: null, avg_days_to_pay: null, on_time_share: null, beyond_45_days: 0 });
  });
});
