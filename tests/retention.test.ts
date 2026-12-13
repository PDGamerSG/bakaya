import { describe, expect, it } from "vitest";
import { settlement } from "../src/lib/legal";
import { retentionCheck, retentionLine, retentionNumber } from "../src/lib/retention-rules";
import { tallyXml } from "../src/lib/tally";
import { collectionReport } from "../src/lib/reports";

const base = { total: 100000, balance: 100000, percent: 5, release_on: "2027-06-30", invoice_date: "2026-10-01", today: "2026-12-13" };

describe("retention money", () => {
  it("computes the held share and refuses bad input", () => {
    expect(retentionCheck(base)).toEqual({ ok: true, amount: 5000 });
    expect(retentionCheck({ ...base, percent: 25 }).ok).toBe(false);
    expect(retentionCheck({ ...base, release_on: "2026-09-30" }).ok).toBe(false);
    expect(retentionCheck({ ...base, balance: 4000 }).ok).toBe(false);
    expect(retentionCheck({ ...base, doc_type: "retention" }).ok).toBe(false);
    expect(retentionCheck({ ...base, existing: { role: "held" } }).ok).toBe(false);
    expect(retentionNumber("KE/26-27/014")).toBe("KE/26-27/014-RET");
  });

  it("takes the held share out of the chased principal without interest on it", () => {
    const inv = { total: 100000, due_date: "2026-11-15", status: "unpaid", payments: [{ amount: 5000, date: "2026-11-15", method: "retention_held" }] };
    const withHold = settlement(inv as never, "2026-12-13");
    const without = settlement({ ...inv, payments: [] } as never, "2026-12-13");
    expect(withHold.remaining_principal).toBe(95000);
    expect(withHold.cash_received).toBe(0);
    expect(withHold.interest_so_far).toBeLessThan(without.interest_so_far);
    expect(withHold.interest_so_far / without.interest_so_far).toBeCloseTo(0.95, 2);
  });

  it("keeps the release invoice out of sales in Tally and the reports", () => {
    const xml = tallyXml({ name: "K", gstin: null }, [
      { number: "A-RET", invoice_date: "2026-10-01", buyer_name: "B", buyer_gstin: null, subtotal: 5000, gst_amount: 0, total: 5000, payments: [], doc_type: "retention" },
    ], "2026-10-01", "2026-10-31");
    expect(xml).not.toContain("VCHTYPE=\"Sales\"");
    const report = collectionReport([
      { id: "a", buyer_id: "b", buyer_name: "B", invoice_date: "2026-12-01", due_date: "2026-12-16", total: 100000, status: "unpaid", payments: [{ amount: 5000, date: "2026-12-16", method: "retention_held" }] },
      { id: "r", buyer_id: "b", buyer_name: "B", invoice_date: "2026-12-01", due_date: "2027-06-30", total: 5000, status: "unpaid", payments: [], doc_type: "retention" },
    ], "2026-12-13", 3);
    const dec = report.months.find((m) => m.month === "2026-12")!;
    expect(dec.invoiced).toBe(100000);
    expect(dec.credited).toBe(0);
  });

  it("describes both sides in one line", () => {
    const f = (n: number) => String(n);
    const d = (s: string) => s;
    expect(retentionLine({ role: "held", percent: 5, amount: 5000, release_on: "2027-06-30", release_invoice_id: "x", release_number: "A-RET", held_on: "2026-12-13", note: null }, f, d)).toContain("Not chased");
    expect(retentionLine({ role: "release", percent: 5, amount: 5000, release_on: "2027-06-30", parent_invoice_id: "y", parent_number: "A" }, f, d)).toContain("due for release on 2027-06-30");
  });
});
