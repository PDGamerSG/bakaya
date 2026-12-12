import { describe, expect, it } from "vitest";
import { DEFAULT_SIM, simulate } from "@/lib/simulate";

describe("outcome simulation", () => {
  it("is deterministic for the same settings", () => {
    expect(simulate()).toEqual(simulate());
  });

  it("splits buyers into the profiles asked for", () => {
    const r = simulate({ invoices: 2000, stretcherShare: 0.3, chronicShare: 0.1 });
    expect(r.profiles.stretcher / 2000).toBeGreaterThan(0.25);
    expect(r.profiles.stretcher / 2000).toBeLessThan(0.35);
    expect(Object.values(r.profiles).reduce((a, b) => a + b, 0)).toBe(2000);
  });

  it("curves rise monotonically and end at the collected share", () => {
    const { bakaya, manual } = simulate();
    for (const arm of [bakaya, manual]) {
      for (let i = 1; i < arm.curve.length; i++) expect(arm.curve[i].pct).toBeGreaterThanOrEqual(arm.curve[i - 1].pct);
      expect(arm.curve.at(-1)!.pct).toBe(arm.collectedPct);
    }
  });

  it("with no stretchers or chronic payers and certain replies, both arms collect everything", () => {
    const r = simulate({ stretcherShare: 0, chronicShare: 0, politeResponse: 1 });
    expect(r.bakaya.collectedPct).toBe(100);
    expect(r.manual.collectedPct).toBe(100);
    expect(r.bakaya.cases).toBe(0);
  });

  it("only the ladder files cases", () => {
    const r = simulate(DEFAULT_SIM);
    expect(r.manual.cases).toBe(0);
    expect(r.bakaya.cases).toBeGreaterThan(0);
  });
});
