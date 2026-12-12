import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BENCH_RUNS, ladderBenchmark, runScenario, SCENARIOS, stat } from "@/lib/benchmark";
import { simulate } from "@/lib/simulate";

describe("ladder benchmark", () => {
  const rs = ladderBenchmark();

  it("matches the committed results file (rerun pnpm bench:ladder after changing the ladder)", () => {
    expect(JSON.parse(readFileSync("results/ladder-benchmark.json", "utf8"))).toEqual(JSON.parse(JSON.stringify(rs)));
  });

  it("runs every scenario over the same number of seeds", () => {
    expect(rs.map((r) => r.id)).toEqual(SCENARIOS.map((s) => s.id));
    for (const r of rs) {
      expect(r.runs).toBe(BENCH_RUNS);
      expect(r.ladderAhead + r.ladderBehind).toBeLessThanOrEqual(BENCH_RUNS);
    }
  });

  it("keeps a baseline the ladder does not beat, so the comparison is not one-sided", () => {
    expect(rs.some((r) => r.gain90.mean < 0)).toBe(true);
  });

  it("counts owner steps: every follow-up by hand, only approvals with the ladder", () => {
    const r = simulate();
    expect(r.manual.ownerStepsPerInvoice).toBe(r.manual.followUpsPerInvoice);
    expect(r.bakaya.ownerStepsPerInvoice).toBeLessThan(r.bakaya.followUpsPerInvoice);
  });

  it("is deterministic", () => {
    expect(runScenario(SCENARIOS[0], 3)).toEqual(runScenario(SCENARIOS[0], 3));
  });

  it("computes a mean with an interval around it", () => {
    expect(stat([1, 2, 3])).toEqual({ mean: 2, lo: 0.9, hi: 3.1 });
    expect(stat([])).toEqual({ mean: 0, lo: 0, hi: 0 });
  });
});
