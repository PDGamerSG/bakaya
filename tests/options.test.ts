import { describe, expect, it } from "vitest";
import { payOptions, type OptionInput } from "@/lib/options";

const base: OptionInput = { today: "2026-12-13", due_date: "2026-10-28", principal: 233100, interest_so_far: 5368, buyer_score: 60, avg_days_late: 40, is_company: true, treds_rate_pct: 10, capital_cost_pct: 15 };

describe("get paid now options", () => {
  it("lists wait, waive, TReDS and MSEFC with money and dates", () => {
    const r = payOptions(base);
    expect(r.options.map((o) => o.id)).toEqual(["wait", "waive_interest", "treds", "msefc"]);
    const waive = r.options.find((o) => o.id === "waive_interest")!;
    expect(waive.cash).toBe(233100);
    expect(waive.gives_up).toBeGreaterThan(5368); // interest grows to day 7
    const msefc = r.options.find((o) => o.id === "msefc")!;
    expect(msefc.days).toBe(180);
    expect(msefc.cash).toBeGreaterThan(233100);
    expect(msefc.worth_today).toBeLessThan(msefc.cash);
  });

  it("TReDS cash is principal minus the discount, and only for companies", () => {
    const r = payOptions({ ...base, due_date: "2027-01-30" });
    const t = r.options.find((o) => o.id === "treds")!;
    // funded 16 Dec, unit due 30 Jan: 45 days at 10%
    expect(t.cash).toBe(Math.round(233100 * (1 - 0.1 * 45 / 365) * 100) / 100);
    expect(payOptions({ ...base, is_company: false }).options.some((o) => o.id === "treds")).toBe(false);
  });

  it("waiting uses the buyer's usual delay but never a past date", () => {
    const r = payOptions({ ...base, avg_days_late: 10 }); // usual date 7 Nov is past
    const w = r.options.find((o) => o.id === "wait")!;
    expect(w.on).toBe("2027-01-12");
    expect(w.likelihood).toBe(0.6);
  });
});
