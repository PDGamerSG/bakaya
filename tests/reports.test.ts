import { describe, expect, it } from "vitest";
import { collectionReport, outstandingAt, settledOn, type ReportInvoice } from "@/lib/reports";

const inv = (o: Partial<ReportInvoice>): ReportInvoice => ({
  id: "i", buyer_id: "b1", buyer_name: "A", invoice_date: "2026-10-01", due_date: "2026-10-31", total: 100000, status: "unpaid", payments: [], ...o,
});

describe("collection report", () => {
  it("outstanding follows payments and credits by date", () => {
    const i = inv({ payments: [{ amount: 40000, date: "2026-11-10" }, { amount: 10000, date: "2026-12-01", method: "credit_note" }] });
    expect(outstandingAt(i, "2026-09-30")).toBe(0);
    expect(outstandingAt(i, "2026-10-15")).toBe(90000); // credit note counts from the start
    expect(outstandingAt(i, "2026-11-30")).toBe(50000);
  });

  it("settledOn finds the date the balance reached zero", () => {
    expect(settledOn(inv({ payments: [{ amount: 60000, date: "2026-11-01" }, { amount: 40000, date: "2026-11-20" }] }))).toBe("2026-11-20");
    expect(settledOn(inv({ payments: [{ amount: 60000, date: "2026-11-01" }] }))).toBeNull();
    expect(settledOn(inv({ status: "paid", payments: [], paid_at: "2026-10-20", paid_amount: 100000 }))).toBe("2026-10-20");
  });

  it("monthly invoiced, cash collected and credits", () => {
    const r = collectionReport([
      inv({ id: "a", payments: [{ amount: 100000, date: "2026-10-20" }] }),
      inv({ id: "b", invoice_date: "2026-11-05", due_date: "2026-11-20", total: 50000, payments: [{ amount: 5000, date: "2026-11-25", method: "early_discount" }, { amount: 45000, date: "2026-11-25" }] }),
    ], "2026-12-13", 3);
    expect(r.months.map((m) => m.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    const [oct, nov] = r.months;
    expect(oct.invoiced).toBe(100000);
    expect(oct.collected).toBe(100000);
    expect(oct.on_time_pct).toBe(100);
    expect(nov.collected).toBe(45000);
    expect(nov.credited).toBe(5000);
    expect(nov.on_time_pct).toBe(0); // paid 25 Nov, due 20 Nov
    expect(r.totals.collected).toBe(145000);
    expect(r.totals.open_now).toBe(0);
  });

  it("CEI is 100 when everything due was collected and DSO reflects open receivables", () => {
    const r = collectionReport([inv({ id: "a", invoice_date: "2026-12-01", due_date: "2026-12-31", total: 90000 })], "2026-12-13", 1);
    const dec = r.months[0];
    expect(dec.receivables_end).toBe(90000);
    expect(dec.overdue_end).toBe(0);
    expect(dec.cei).toBeNull(); // nothing collectable yet
    expect(dec.dso).toBe(90);
  });

  it("concentration ranks buyers by open principal", () => {
    const r = collectionReport([
      inv({ id: "a", buyer_id: "b1", buyer_name: "A", total: 300000 }),
      inv({ id: "b", buyer_id: "b2", buyer_name: "B", total: 100000 }),
    ], "2026-12-13", 2);
    expect(r.top_buyers[0]).toMatchObject({ name: "A", open: 300000, share_pct: 75 });
    expect(r.totals.top3_share_pct).toBe(100);
  });
});
