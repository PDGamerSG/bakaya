import { describe, expect, it } from "vitest";
import { clusterSummary, networkSignal, type ClusterInvoice, type ClusterMember } from "@/lib/cluster";
import { addDays, round2, settlement } from "@/lib/legal";

const today = "2026-12-13";
const gstin = "24AAACS1234B1Z9";
const members: ClusterMember[] = ["A", "B", "C"].map((business_id) => ({
  business_id, name: `Weaver ${business_id}`, consent_at: today, consent_scope: { summary: true },
}));
const buyers = members.map(({ business_id }) => ({
  business_id, id: `buyer-${business_id}`, name: "Shared textiles", gstin,
}));
function invoice(business_id: string, late: number, extra: Partial<ClusterInvoice> = {}): ClusterInvoice {
  return {
    business_id, buyer_id: `buyer-${business_id}`, total: 1000, status: "unpaid",
    acceptance_date: addDays(today, -late - 15), due_date: addDays(today, -late), ...extra,
  };
}

describe("cluster dues", () => {
  it("uses remaining principal, interest on payment tranches and strict day boundaries", () => {
    const part = invoice("A", 31, { payments: [
      { amount: 150.25, method: "credit_note", date: addDays(today, -31) },
      { amount: 200, date: addDays(today, -10) },
    ] });
    const day45 = invoice("B", 30);
    const view = clusterSummary(members, [
      part, day45, invoice("B", 0), invoice("B", -1), invoice("A", 50, { status: "paid" }),
      invoice("A", 51, { payments: [{ amount: 1000, date: today }] }),
    ], buyers, today);
    expect(view.totals).toEqual({
      open: 3649.75, overdue: 1649.75, past_45: 649.75, odr_ready: 1,
      interest_so_far: round2(settlement(part, today).interest_so_far + settlement(day45, today).interest_so_far),
    });
    expect(view.members.find((m) => m.name === "Weaver B")).toMatchObject({ open: 3000, overdue: 1000, past_45: 0, odr_ready: 0 });
    expect(view.members.find((m) => m.name === "Weaver C")?.open).toBe(0);
    expect(view.camp_candidates).toEqual([{ name: "Weaver A", odr_ready: 1 }]);
  });

  it("counts a reached packet only on overdue invoices, including exactly 30 days late", () => {
    const invoices = [invoice("A", 30, { odr_packet: true }), invoice("A", 0, { odr_packet: true }), invoice("A", 31)];
    expect(clusterSummary(members, invoices, buyers, today).totals.odr_ready).toBe(2);
  });

  it("never names a buyer based on invoice count or exposes the masked GSTIN or buyer ids", () => {
    const invoices = [invoice("A", 3), invoice("B", 20), invoice("B", 10), invoice("A", -1)];
    const view = clusterSummary(members, invoices, buyers, today);
    expect(view.buyers).toEqual([{ name: "Buyer (2 members)", members_owed: 2, total_owed: 4000, avg_days_late: 11 }]);
    for (const value of ["Shared textiles", gstin, "buyer-A"]) expect(JSON.stringify(view)).not.toContain(value);
  });

  it("groups by normalized GSTIN and names a buyer at three distinct suppliers", () => {
    const customers = buyers.map((b, i) => i ? b : { ...b, gstin: ` ${gstin.toLowerCase()} ` });
    const invoices = members.map((m) => invoice(m.business_id, 3));
    const view = clusterSummary(members, invoices, customers, today);
    expect(view.buyers).toEqual([{ name: "Shared textiles", members_owed: 3, total_owed: 3000, avg_days_late: 3 }]);
  });

  it("does not merge missing registrations or match a buyer from another business", () => {
    const blank = buyers.map((b) => ({ ...b, gstin: null }));
    const invoices = members.map((m) => invoice(m.business_id, 3));
    expect(clusterSummary(members, invoices, blank, today).buyers).toEqual([]);
    const view = clusterSummary(members, [invoice("A", 3, { buyer_id: "buyer-B" })], buyers, today);
    expect(view.buyers).toEqual([]);
    expect(view.totals.open).toBe(1000);
  });

  it("removes withdrawn, out-of-scope and unrelated businesses from all aggregates", () => {
    const allowed = [members[0], { ...members[1], consent_at: null }, { ...members[2], consent_scope: { summary: false } }];
    const view = clusterSummary(allowed, [invoice("A", 1), invoice("B", 41), invoice("C", 90), invoice("D", 72)], buyers, today);
    expect(view.members.map((m) => m.name)).toEqual(["Weaver A"]);
    expect(view.totals.open).toBe(1000);
    expect(view.buyers[0].name).toBe("Buyer (1 member)");
    expect(view.camp_candidates).toEqual([]);
  });
});

describe("cluster payment signal", () => {
  const invoices = [invoice("A", 5), invoice("B", 10), invoice("C", 30, { status: "paid", paid_at: addDays(today, -24) })];
  it("uses settled and currently overdue records with three contributing suppliers", () => {
    expect(networkSignal(gstin, members, [...invoices, invoice("A", -4)], buyers, today)).toEqual({ suppliers: 3, avg_days_late: 7 });
  });

  it("suppresses the signal for duplicate, future-only, nonconsenting or unmatched suppliers", () => {
    expect(networkSignal(gstin, members, [invoices[0], invoices[1], invoice("B", 9), invoice("C", -1)], buyers, today)).toBeNull();
    expect(networkSignal(gstin, [...members.slice(0, 2), { ...members[2], consent_at: null }], invoices, buyers, today)).toBeNull();
    expect(networkSignal(gstin, members, invoices, buyers.slice(0, 2), today)).toBeNull();
    expect(networkSignal(null, members, invoices, buyers, today)).toBeNull();
  });
});
