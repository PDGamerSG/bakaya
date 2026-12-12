import { describe, expect, it } from "vitest";
import { renderDemandLetter } from "@/lib/demand-letter";
import { variantLine } from "@/lib/experiments";
import { letterStatus, supplyStatus } from "@/lib/filing-evidence";
import { buyerCost, buyerDeadlines, formIFiling } from "@/lib/insights";
import { paymentLines } from "@/lib/templates";
import { settlement, statutoryInterest } from "@/lib/legal";
import { deductionNote, taxReference } from "@/lib/legal-wording";
import { nudgeMessage, pickNudge } from "@/lib/nudges";

const inv = {
  invoice_date: "2026-02-01", acceptance_date: "2026-02-01", due_date: "2026-02-16",
  subtotal: 10000, total: 10500, gst_amount: 500, paid_at: null, promise_date: null, status: "unpaid", dispute: null,
};
const languages = ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const;

describe("buyer deduction timing", () => {
  it("does not apply the deduction rule before FY 2023–24", () => {
    const today = "2023-03-31";
    expect(deductionNote(today)).toContain("predates");
    expect(buyerDeadlines(inv, "Buyer", today).some((x) => x.id === "fy_end")).toBe(false);
    expect(buyerCost(inv, "Buyer", today, true).items.find((x) => x.id === "s43bh")?.amount).toBeNull();
    expect(variantLine("loss_frame", "en-IN", { today, owner: "", supplier: "", normDays: null, taxCost: 100 })).toBeNull();
  });

  it.each([
    ["2023-04-01", "Income-tax Act, 1961, s.43B(h)"],
    ["2026-03-31", "Income-tax Act, 1961, s.43B(h)"],
    ["2026-04-01", "Income-tax Act, 2025, s.37(2)(g) read with s.37(1) and (3)"],
  ])("uses the tax year under review on %s, even on a carried invoice", (today, ref) => {
    expect(taxReference(today)).toBe(ref);
    expect(deductionNote(today)).toContain("deferred to the year of actual payment");
    const cost = buyerCost(inv, "Buyer Ltd", today, true);
    expect(cost.items.find((x) => x.id === "s43bh")?.label).toContain(ref);
    expect(cost.headline).not.toMatch(/extra tax|deduction lost|already costs/i);
    expect(buyerDeadlines(inv, "Buyer Ltd", today).find((x) => x.id === "fy_end")?.label).toContain(ref);
    for (const lang of languages) {
      expect(variantLine("loss_frame", lang, { today, owner: "", supplier: "", normDays: null, taxCost: 100 })?.line).toContain(ref);
    }
  });

  it.each(["2026-03-31", "2027-03-31"])("uses the year ending %s in all reminder languages", (end) => {
    const n = pickNudge(inv, "Buyer", end, true, new Set())!;
    expect(n.id).toBe("fy_end");
    for (const lang of languages) {
      const m = nudgeMessage(n, lang, { buyer: "B", number: "1", supplier: "S", link: "pay" }, inv);
      expect(m.body).toContain(taxReference(end));
      expect(m.english).toContain("year of actual payment");
    }
  });

  it("uses the remaining share, excluding GST, for a tax illustration", () => {
    const part = { ...inv, payments: [{ date: "2026-02-20", amount: 5250 }] };
    const tax = buyerCost(part, "Buyer", "2026-03-01", true).items.find((x) => x.id === "s43bh");
    expect(tax?.amount).toBeCloseTo(5000 * 0.2517);
    expect(tax?.basis).toContain("allocated proportionally");
  });

  it("keeps a 15-day deadline separate from the first day beyond 45", () => {
    const cost = buyerCost(inv, "Buyer Ltd", "2026-02-17", true);
    expect(cost.items.find((x) => x.id === "s43bh")?.status).toBe("now");
    expect(cost.items.find((x) => x.id === "msme_form_1")?.status).toBe("upcoming");
    expect(formIFiling("2026-03-31", "2026-03-22").ends).toBe("2026-09-30");
  });
});

describe("ODR evidence", () => {
  it("qualifies acceptance and never assumes acceptance from a missing dispute record", () => {
    expect(supplyStatus(inv)).toBe("Accepted on 2026-02-01 (no dispute recorded)");
    expect(supplyStatus({ ...inv, status: "disputed" })).toMatch(/^Dispute recorded/);
  });

  it("shows both open and resolved disputes", () => {
    const dispute = { raised_on: "2026-02-03", category: "quality" };
    expect(supplyStatus({ ...inv, dispute })).toBe("Dispute recorded on 2026-02-03: quality");
    expect(supplyStatus({ ...inv, dispute: { ...dispute, resolution: "withdrawn", resolved_on: "2026-02-08" } }))
      .toBe("Dispute recorded on 2026-02-03: quality (withdrawn on 2026-02-08)");
  });

  const letter = { id: "A", approved_at: new Date("2026-12-04T19:00:00Z") };
  const event = { action: "letter.sent", detail: { letter_id: "A" }, created_at: "2026-12-06T12:00:00Z" };
  it("distinguishes missing approval, approval, simulation and other letters", () => {
    expect(letterStatus(null)).toBe("No demand letter approval recorded");
    expect(letterStatus(letter, [
      { ...event, action: "letter.approved" },
      { ...event, detail: { letter_id: "A", delivery: "simulated" } },
      { ...event, detail: { letter_id: "B" } },
    ])).toBe("Demand letter approved by the owner on 2026-12-05; delivery to be confirmed by the owner");
  });

  it("ignores failed, pending and simulated dispatch events", () => {
    for (const detail of [{ status: "failed" }, { status: "queued" }, { mode: "simulated" }, { success: false }]) {
      expect(letterStatus(letter, [{ ...event, detail: { letter_id: "A", ...detail } }])).toContain("delivery to be confirmed");
    }
  });

  it("does not turn accounting dates into proof of receipt or issue", () => {
    const entry = { date: inv.due_date, amount: 500 };
    expect(paymentLines([{ ...entry, method: "imported" }, { ...entry, method: "credit_note" }])).toEqual([
      "Imported payment of ₹500. Confirm the receipt date.",
      "Credit note for ₹500 applied from 2026-02-16 for interest calculations.",
    ]);
  });

  it("distinguishes dispatch from delivery", () => {
    expect(letterStatus(letter, [event])).toContain("Sent on 2026-12-06");
    expect(letterStatus(letter, [event, { ...event, action: "letter.delivered" }])).toContain("Delivered on 2026-12-06");
  });

  it("discloses the rate limitation on each computation", () => {
    expect(statutoryInterest(5000, "2026-01-01", "2026-12-10").note).toContain("Historical rate changes are not applied");
  });
});

describe("demand letter", () => {
  const today = "2026-04-01";
  const invoice = { ...inv, number: "INV-9", payments: [{ date: "2026-03-01", amount: 2500 }] };
  const { interest, payments } = settlement(invoice, today);
  const data = {
    today, invoice, interest, payments,
    business: { name: "Seller", owner_name: "Owner", address: null, city: null, state: null, udyam_no: null, gstin: null, phone: null, email: null },
    buyer: { name: "Buyer", contact_name: null, address: null, gstin: null },
  };

  it("keeps the recorded payment, balance and dispute together", () => {
    const dispute = { raised_on: "2026-02-02", category: "quality" };
    const { body } = renderDemandLetter({ ...data, invoice: { ...invoice, dispute } });
    expect(body).toContain("Dispute recorded on 2026-02-02: quality");
    expect(body).not.toMatch(/accepted on|without objection/i);
    expect(body).toContain("Payment received on 2026-03-01 for ₹2,500. The remaining principal is ₹8,000.");
    expect(body).toContain(taxReference(today));
    expect(body).toContain("Historical rate changes are not applied");
  });

  it("keeps the acceptance qualifier and rejects invented dispatch in the closing", () => {
    const { body, source } = renderDemandLetter(data, "We sent you a demand letter last week.");
    expect(source).toBe("template");
    expect(body).toContain("Accepted on 2026-02-01 (no dispute recorded)");
    expect(body).not.toContain("last week");
    expect(renderDemandLetter(data, "Kindly let us know if your records differ.").body).toContain("Kindly let us know");
  });
});
