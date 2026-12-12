import { describe, expect, it } from "vitest";
import { combinedMessage, planMessages } from "@/lib/consolidate";

describe("one message per buyer", () => {
  it("combines invoices of the same buyer and keeps only the latest step per invoice", () => {
    const plan = planMessages([
      { invoiceId: "a", buyerId: "x", stepId: "a2", seq: 2, stage: "due_day_reminder" },
      { invoiceId: "a", buyerId: "x", stepId: "a3", seq: 3, stage: "firm_reminder" },
      { invoiceId: "b", buyerId: "x", stepId: "b1", seq: 1, stage: "pre_due_reminder" },
      { invoiceId: "c", buyerId: "y", stepId: "c3", seq: 3, stage: "firm_reminder" },
    ]);
    const x = plan.find((p) => p.buyerId === "x")!;
    expect(x.combined).toBe(true);
    expect(x.send.map((s) => s.stepId).sort()).toEqual(["a3", "b1"]);
    expect(x.superseded).toEqual([{ step: expect.objectContaining({ stepId: "a2" }), by: expect.objectContaining({ stepId: "a3" }) }]);
    const y = plan.find((p) => p.buyerId === "y")!;
    expect(y.combined).toBe(false);
    expect(y.superseded).toEqual([]);
  });
  it("writes the total and each invoice by code, with the interest line only when something is late", () => {
    const lines = [
      { number: "UHW/041", balance: 239500, due: "2026-10-28", daysLate: 45, link: "https://x/pay/a" },
      { number: "UHW/052", balance: 88200, due: "2026-11-17", daysLate: 25, link: "https://x/pay/b" },
    ];
    for (const l of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) {
      const m = combinedMessage(l, { buyer: "Mahesh", supplier: "Utkal", lines });
      expect(m).toContain("3,27,700");
      expect(m).toContain("UHW/041");
      expect(m).toContain("https://x/pay/b");
      expect(m).toContain("15–16");
      expect(m).toContain("STOP");
    }
    expect(combinedMessage("en-IN", { buyer: "M", supplier: "U", lines: lines.map((l) => ({ ...l, daysLate: 0 })) })).not.toContain("15–16");
  });
});

describe("portal link in combined reminders", () => {
  it("adds one link to all invoices in every language", () => {
    const lines = [{ number: "A", balance: 100, due: "2026-12-01", daysLate: 3, link: "https://x/pay/a" }, { number: "B", balance: 200, due: "2026-12-05", daysLate: 0, link: "https://x/pay/b" }];
    for (const l of ["en-IN", "hi-IN", "od-IN", "bn-IN"] as const) {
      const m = combinedMessage(l, { buyer: "M", supplier: "U", lines, portal: "https://x/portal/t" });
      expect(m).toContain("https://x/portal/t");
      expect(m.indexOf("https://x/portal/t")).toBeLessThan(m.indexOf("STOP"));
    }
    expect(combinedMessage("en-IN", { buyer: "M", supplier: "U", lines })).not.toContain("portal");
  });
});
