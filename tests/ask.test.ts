import { cashForecast } from "@/lib/insights";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fallbackAnswer, matchBuyer, runTool, TOOL_INPUTS, type Snapshot } from "@/lib/ask-tools";

const inv = (o: Partial<Snapshot["invoices"][number]>) => ({ id: "i", number: "N", buyer_id: "b", buyer_name: "B", total: 100, balance: 100, amount_paid: 0, due_date: "2026-12-01", days_overdue: 0, status: "unpaid", interest_accrued: 0, promise_date: null, next_stage: null, next_date: null, open_action: null, ...o });

const snap: Snapshot = {
  today: "2026-12-12",
  business: { name: "Utkal Handloom Weavers" },
  kpis: { outstanding: 569100, overdue: 489300, overdue_count: 3, interest_accrued: 4210.5, recovered: 73500, actions_waiting: 2 },
  buyers: [
    { buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", outstanding: 327500, max_days_overdue: 45, invoices: 2, score: { grade: "C", score: 52, summary: "C: ..." } },
    { buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", outstanding: 161800, max_days_overdue: 5, invoices: 1, score: { grade: "B", score: 70, summary: "B: ..." } },
  ],
  cash_forecast: cashForecast([{ ...inv({ total: 100000, balance: 100000, due_date: "2026-12-20" }), buyer_score: 80 }], "2026-12-12"),
  invoices: [
    inv({ id: "1", number: "UHW/041", buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", total: 239500, balance: 239500, days_overdue: 45, open_action: "demand_letter" }),
    inv({ id: "2", number: "UHW/052", buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", total: 88000, balance: 88000, days_overdue: 25, next_stage: "odr_packet", next_date: "2026-12-16" }),
    inv({ id: "3", number: "UHW/058", buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", total: 161800, balance: 161800, days_overdue: 5 }),
    inv({ id: "4", number: "UHW/030", buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", total: 73500, balance: 0, status: "paid" }),
  ],
};

describe("Ask Bakaya tools", () => {
  it("summarises the business", () => {
    expect(runTool(snap, "business_summary", {})).toMatchObject({ outstanding: 569100, open_invoices: 3, overdue_invoices: 3, top_buyers: [{ buyer: "Shree Ram Textiles", grade: "C" }, { buyer: "Bharat Garments Pvt Ltd" }] });
  });
  it("lists overdue invoices for one buyer, worst first", () => {
    const out = runTool(snap, "list_invoices", { status: "overdue", buyer: "shree ram", limit: 5 }) as { count: number; invoices: { number: string }[] };
    expect(out.count).toBe(2);
    expect(out.invoices.map((i) => i.number)).toEqual(["UHW/041", "UHW/052"]);
    expect((runTool(snap, "list_invoices", { status: "paid", buyer: null, limit: 5 }) as { count: number }).count).toBe(1);
  });
  it("finds a buyer by part of the name and reports when it cannot", () => {
    expect(runTool(snap, "buyer_profile", { name: "Bharat" })).toMatchObject({ found: true, buyer: "Bharat Garments Pvt Ltd", owes: 161800, grade: "B" });
    expect(runTool(snap, "buyer_profile", { name: "Nobody Traders" })).toMatchObject({ found: false });
    expect(matchBuyer(snap.buyers, "Pvt Ltd")).toBeNull();
  });
  it("lists what waits for the owner and what is due this week", () => {
    expect(runTool(snap, "next_actions", {})).toEqual({
      waiting_for_owner: [{ invoice: "UHW/041", buyer: "Shree Ram Textiles", action: "demand_letter" }],
      due_this_week: [{ invoice: "UHW/052", buyer: "Shree Ram Textiles", step: "odr_packet", date: "2026-12-16" }],
    });
  });
  it("rejects bad tool input instead of guessing", () => {
    expect(runTool(snap, "list_invoices", { status: "everything", buyer: null, limit: 5 })).toMatchObject({ error: "invalid input" });
    expect(runTool(snap, "business_summary", { extra: 1 })).toMatchObject({ error: "invalid input" });
  });
  it("produces strict JSON schemas for every tool", () => {
    for (const s of Object.values(TOOL_INPUTS)) {
      const j = z.toJSONSchema(s, { io: "input" }) as { type: string; additionalProperties: boolean; properties?: object; required?: string[] };
      expect(j.type).toBe("object");
      expect(j.additionalProperties).toBe(false);
      expect((j.required ?? []).sort()).toEqual(Object.keys(j.properties ?? {}).sort());
    }
  });
  it("answers without a model in all four languages", () => {
    expect(fallbackAnswer(snap, "en-IN")).toContain("₹5,69,100");
    for (const l of ["hi-IN", "od-IN", "bn-IN"] as const) {
      const a = fallbackAnswer(snap, l);
      expect(a).toContain("₹5,69,100");
      expect(a).toContain("Shree Ram Textiles");
    }
  });
});

import { scriptLanguage } from "@/lib/ask-tools";
describe("question language", () => {
  it("detects Odia, Bengali and Devanagari script, and leaves Latin to the model", () => {
    expect(scriptLanguage("କେତେ ଟଙ୍କା ବାକି?")).toBe("od-IN");
    expect(scriptLanguage("কত টাকা বাকি?")).toBe("bn-IN");
    expect(scriptLanguage("कितना बाकी है?")).toBe("hi-IN");
    expect(scriptLanguage("kitna paisa baaki hai")).toBeNull();
  });
});
