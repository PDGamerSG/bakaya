import { describe, expect, it } from "vitest";
import { buildWorklist, type WorkInvoice } from "@/lib/worklist";

const inv = (o: Partial<WorkInvoice>): WorkInvoice => ({
  id: "i", number: "N", buyer_id: "b", buyer_name: "B", balance: 100000, days_overdue: 0, due_date: "2026-12-20",
  invoice_date: "2026-11-20", status: "unpaid", promise_date: null, open_action: null, ...o,
});

describe("collection worklist", () => {
  it("ranks bigger, later, riskier invoices first and explains why", () => {
    const w = buildWorklist([
      inv({ id: "small", balance: 20000, days_overdue: 10 }),
      inv({ id: "big", buyer_id: "d", balance: 200000, days_overdue: 60 }),
      inv({ id: "early", balance: 300000, days_overdue: 0 }),
    ], { d: { grade: "D" } }, "2026-12-13");
    expect(w.items.map((i) => i.invoice_id)).toEqual(["big", "early", "small"]);
    expect(w.items[0].action).toBe("firm_reminder");
    expect(w.items[0].reasons.join(" ")).toMatch(/60 days past the s\.15 due date/);
    expect(w.items[0].reasons.join(" ")).toMatch(/Grade D/);
    expect(w.items[1].action).toBe("gentle_reminder");
  });

  it("owner actions and broken promises jump the queue", () => {
    const w = buildWorklist([
      inv({ id: "plain", balance: 130000, days_overdue: 20 }),
      inv({ id: "call", balance: 100000, days_overdue: 20, open_action: "voice_call" }),
      inv({ id: "broken", balance: 100000, days_overdue: 20, promise_date: "2026-12-10" }),
    ], {}, "2026-12-13");
    expect(w.items[0].invoice_id).toBe("call");
    expect(w.items.find((i) => i.invoice_id === "broken")?.action).toBe("check_promise");
  });

  it("keeps disputes and future promises out of the queue", () => {
    const w = buildWorklist([
      inv({ id: "d", status: "disputed" }),
      inv({ id: "p", promise_date: "2026-12-20", status: "promised" }),
      inv({ id: "paid", status: "paid", balance: 0 }),
    ], {}, "2026-12-13");
    expect(w.items).toEqual([]);
    expect(w.disputed.map((d) => d.invoice_id)).toEqual(["d"]);
    expect(w.waiting.map((d) => d.invoice_id)).toEqual(["p"]);
  });

  it("flags the buyer's 180-day GST credit reversal when close", () => {
    const w = buildWorklist([inv({ invoice_date: "2026-06-20", days_overdue: 100 })], {}, "2026-12-13");
    expect(w.items[0].reasons.join(" ")).toMatch(/Rule 37/);
  });
});

describe("worklist and the limitation clock", () => {
  it("puts a claim near its time bar first with the reason", () => {
    const w = buildWorklist([
      inv({ id: "old", balance: 20000, due_date: "2023-12-20", invoice_date: "2023-11-20", days_overdue: 1089 }),
      inv({ id: "big", balance: 300000, days_overdue: 30 }),
    ], {}, "2026-12-13");
    const old = w.items.find((i) => i.invoice_id === "old")!;
    expect(old.reasons[0]).toMatch(/time-barred on 2026-12-20/);
  });
});
