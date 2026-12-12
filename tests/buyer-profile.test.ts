import { describe, expect, it } from "vitest";
import { buyerProfile, buyerTimeline, paymentSeries, type BuyerHistory, type ProfileInvoice } from "@/lib/buyer-profile";
import { buyerState } from "@/lib/gstr1";
import { scoreBuyer } from "@/lib/insights";
import { invoiceInterest } from "@/lib/legal";

const today = "2026-11-30";
const buyer = { credit_limit: "1500.50" };
const invoice: ProfileInvoice = {
  id: "one", buyer_id: "buyer", number: "INV/1", total: 1000, subtotal: 1000, gst_amount: 0,
  invoice_date: "2026-10-01", acceptance_date: "2026-10-01", due_date: "2026-10-31",
  status: "unpaid", promise_date: null, paid_at: null, payments: [], dispute: null, plan: null,
};
const empty: BuyerHistory = { invoices: [], messages: [], calls: [], audit: [] };

describe("buyer profile", () => {
  it("uses the remaining principal and accrues interest by payment tranche", () => {
    const part = { ...invoice, payments: [
      { amount: 100.1, method: "credit_note", date: invoice.due_date },
      { amount: 200.2, method: "bank", date: "2026-11-10" },
    ] };
    const future = { ...invoice, id: "two", due_date: "2026-12-01", total: 50.8 };
    const result = buyerProfile(buyer, { ...empty, invoices: [part, future] }, today);
    expect(result.invoices[0]).toMatchObject({ amount_paid: 200.2, credited: 100.1, balance: 699.7 });
    expect(result.profile).toMatchObject({
      balance: 750.5, overdue: 699.7, oldest_days_late: 30, interest_accrued: invoiceInterest(part, today).interest,
      credit: { exposure: 750.5, headroom: 750 }, invoice_count: 2, avg_days_late: null,
    });
  });

  it("uses settled invoices only for average lateness and on-time share, preserving the ledger grade", () => {
    const settled = { ...invoice, status: "paid" as const, paid_at: invoice.due_date };
    const late = { ...settled, id: "two", paid_at: "2026-11-10" };
    const invoices = [{ ...invoice, id: "three", invoice_date: "2026-10-03" }, settled, late];
    const { score, grade } = scoreBuyer(invoices, 0, today);
    expect(buyerProfile(buyer, { ...empty, invoices }, today).profile).toMatchObject({
      settled_count: 2, avg_days_late: 5, on_time_share: 0.5, balance: 1000, score, grade,
    });
    expect(paymentSeries(invoices, today)).toMatchObject([
      { days_late: 0, days_overdue_so_far: null }, { days_late: 10 }, { days_late: null, days_overdue_so_far: 30 },
    ]);
  });

  it("counts voice and reply promises once and leaves outstanding promises out of the kept rate", () => {
    const history: BuyerHistory = {
      ...empty,
      invoices: [
        { ...invoice, status: "paid", paid_at: "2026-11-15", payments: [{ date: "2026-11-15", amount: 1000 }] },
        { ...invoice, id: "two", status: "promised", promise_date: "2026-12-01" },
      ],
      audit: [
        { invoice_id: "one", at: "2026-11-01", action: "promise_to_pay", detail: { date: "2026-11-05", amount: 1000 } },
        { invoice_id: "one", at: "2026-11-06", action: "promise.broken", detail: { promised: "2026-11-05" } },
        { invoice_id: "one", at: "2026-11-08", action: "reply.received", detail: { intent: "promise_to_pay", promise_date: "2026-11-15" } },
        { invoice_id: "two", at: today, action: "promise_to_pay", detail: { date: "2026-12-01" } },
      ],
      calls: [{ invoice_id: "one", at: "2026-11-01", outcome: "promise_to_pay" }],
    };
    const { profile } = buyerProfile(buyer, history, today);
    expect(profile.promises).toEqual({ made: 3, broken: 1, kept: 1, kept_share: 0.5 });
    expect(profile.score).toBe(scoreBuyer(history.invoices, 1, today).score);
  });

  it("counts instalment targets once even when a single audit event reports two misses", () => {
    const plan = [
      { amount: 200, date: "2026-11-05", paid_target: 200 },
      { amount: 300, date: "2026-11-15", paid_target: 500, broken: true },
      { amount: 500, date: "2026-11-25", paid_target: 1000, broken: true },
    ];
    const { profile } = buyerProfile(buyer, {
      ...empty, invoices: [{ ...invoice, plan, payments: [{ amount: 200, date: "2026-11-05" }] }],
      audit: [
        { invoice_id: "one", at: "2026-11-01", action: "plan.agreed", detail: { instalments: plan } },
        { invoice_id: "one", at: today, action: "promise.broken", detail: { kind: "instalment" } },
      ],
    }, today);
    expect(profile.promises).toEqual({ made: 3, kept: 1, broken: 2, kept_share: 1 / 3 });
  });

  it("keeps contact dates separate from failed deliveries and merges the timeline newest first", () => {
    const history: BuyerHistory = {
      invoices: [{ ...invoice, status: "disputed", payments: [
        { amount: 100, method: "credit_note", date: invoice.due_date }, { amount: 50, date: "2026-11-02" },
      ] }],
      audit: [{ invoice_id: "one", at: "2026-11-05", action: "dispute.opened", detail: null }],
      messages: [{ invoice_id: "one", at: "2026-11-08", stage: "firm_reminder", direction: "out", delivery: "failed" }],
      calls: [{ invoice_id: "one", at: "2026-11-04", outcome: "dispute" }],
    };
    expect(buyerProfile(buyer, history, today).profile).toMatchObject({ last_contact: "2026-11-04", open_disputes: 1 });
    expect(buyerTimeline(history).map((e) => e.kind)).toEqual(["message", "dispute", "call", "payment", "credit", "invoice"]);
  });

  it("leaves a buyer with no history ungraded", () => {
    expect(buyerProfile(buyer, empty, today).profile).toMatchObject({
      balance: 0, overdue: 0, interest_accrued: 0, avg_days_late: null, on_time_share: null,
      invoice_count: 0, last_contact: null, score: null, grade: null, promises: { made: 0, kept_share: null },
    });
    expect(buyerTimeline(empty)).toEqual([]);
    expect(paymentSeries([], today)).toEqual([]);
  });

  it("uses the GSTIN state or an identifiable address without guessing missing details", () => {
    expect(buyerState("24AAACS1234B1Z8", "Delhi")).toBe("Gujarat");
    expect(buyerState(null, "Kolkata, West Bengal 700001")).toBe("West Bengal");
    expect(buyerState(null, "Delhi Road")).toBeNull();
  });
});
