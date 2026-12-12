/**
 * Ladder benchmark: the outcome simulation (lib/simulate.ts) repeated over many
 * seeds and several sets of assumptions, so the comparison with chasing by hand
 * comes with a spread and with the cases where the ladder does not help.
 *
 * Still a simulation, not field data: buyer behaviour is assumed. Each run gives
 * every invoice the same random draws in both arms, so a difference comes only
 * from how the invoice is chased. Pure and deterministic.
 */
import { DEFAULT_SIM, simulate, type ArmResult, type SimParams } from "./simulate";

export const BENCH_RUNS = 30;

export type Metric = "within90Pct" | "collectedPct" | "onTimePct" | "interestClaim" | "cases" | "followUpsPerInvoice" | "ownerStepsPerInvoice";
const METRICS: Metric[] = ["within90Pct", "collectedPct", "onTimePct", "interestClaim", "cases", "followUpsPerInvoice", "ownerStepsPerInvoice"];

export type Stat = { mean: number; lo: number; hi: number };
export type ScenarioResult = {
  id: string;
  label: string;
  why: string;
  params: Partial<SimParams>;
  runs: number;
  manual: Record<Metric, Stat>;
  bakaya: Record<Metric, Stat>;
  /** Ladder minus hand, per run, for value collected within 90 days of the sale (percentage points). */
  gain90: Stat;
  /** Runs where the ladder collected more value within 90 days than chasing by hand. */
  ladderAhead: number;
  /** Runs where it collected less. */
  ladderBehind: number;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Mean and a 95% interval for the mean (normal approximation over runs). */
export function stat(xs: number[]): Stat {
  const n = xs.length;
  if (!n) return { mean: 0, lo: 0, hi: 0 };
  const mean = xs.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  const h = (1.96 * sd) / Math.sqrt(n);
  return { mean: r1(mean), lo: r1(mean - h), hi: r1(mean + h) };
}

export const SCENARIOS: { id: string; label: string; why: string; params: Partial<SimParams> }[] = [
  { id: "default", label: "Default assumptions", why: "The settings the /simulate page opens with.", params: {} },
  { id: "diligent-owner", label: "Owner chases every week", why: "A stronger baseline: the owner follows up by hand every 7 days instead of every 30.", params: { manualGapDays: 7 } },
  { id: "polite-ignored", label: "Polite messages rarely work", why: "Forgetful buyers pay after a polite message only 15% of the time.", params: { politeResponse: 0.15 } },
  { id: "polite-works", label: "Polite messages usually work", why: "Forgetful buyers pay after a polite message 80% of the time.", params: { politeResponse: 0.8 } },
  { id: "many-chronic", label: "Many chronic non-payers", why: "A quarter of buyers only move once a case is filed.", params: { chronicShare: 0.25, stretcherShare: 0.2 } },
  { id: "good-buyers", label: "No stretchers or chronic payers", why: "Every buyer either pays on time or just forgets, so both arms collect nearly everything; this checks whether the ladder only helps with bad payers.", params: { stretcherShare: 0, chronicShare: 0 } },
];

function pick(a: ArmResult, m: Metric): number {
  return a[m];
}

export function runScenario(s: (typeof SCENARIOS)[number], runs = BENCH_RUNS): ScenarioResult {
  const manual: Record<Metric, number[]> = Object.fromEntries(METRICS.map((m) => [m, []])) as unknown as Record<Metric, number[]>;
  const bakaya: Record<Metric, number[]> = Object.fromEntries(METRICS.map((m) => [m, []])) as unknown as Record<Metric, number[]>;
  const gains: number[] = [];
  for (let k = 0; k < runs; k++) {
    const r = simulate({ ...DEFAULT_SIM, ...s.params, seed: 1000 + k });
    for (const m of METRICS) {
      manual[m].push(pick(r.manual, m));
      bakaya[m].push(pick(r.bakaya, m));
    }
    gains.push(r.bakaya.within90Pct - r.manual.within90Pct);
  }
  const stats = (x: Record<Metric, number[]>) => Object.fromEntries(METRICS.map((m) => [m, stat(x[m])])) as Record<Metric, Stat>;
  return {
    id: s.id,
    label: s.label,
    why: s.why,
    params: s.params,
    runs,
    manual: stats(manual),
    bakaya: stats(bakaya),
    gain90: stat(gains),
    ladderAhead: gains.filter((g) => g > 0.005).length,
    ladderBehind: gains.filter((g) => g < -0.005).length,
  };
}

/**
 * Every scenario over BENCH_RUNS seeds. Deterministic; `pnpm bench:ladder`
 * writes it to results/ladder-benchmark.json, and a unit test checks that the
 * committed file still matches the code.
 */
export function ladderBenchmark(): ScenarioResult[] {
  return SCENARIOS.map((s) => runScenario(s));
}

const pp = (x: number) => `${x > 0 ? "+" : ""}${x}`;

export function renderBenchmark(rs: ScenarioResult[]): string {
  return [
    `# Ladder benchmark (simulation)`,
    ``,
    `Each scenario runs ${BENCH_RUNS} seeded simulations of ${DEFAULT_SIM.invoices} invoices through the real ladder offsets and the real s.15/s.16 rules (src/lib/simulate.ts). Both arms get the same random draws for each invoice. Buyer behaviour is assumed, so this is not field data. Intervals are 95% intervals for the mean over runs.`,
    ``,
    `| Scenario | Value collected in 90 days: by hand | ladder | difference (pts) | Runs ladder ahead / behind | Owner steps per invoice: by hand | ladder |`,
    `|---|---|---|---|---|---|---|`,
    ...rs.map(
      (s) =>
        `| ${s.label} | ${s.manual.within90Pct.mean}% | ${s.bakaya.within90Pct.mean}% | ${pp(s.gain90.mean)} (${s.gain90.lo} to ${s.gain90.hi}) | ${s.ladderAhead} / ${s.ladderBehind} | ${s.manual.ownerStepsPerInvoice.mean} | ${s.bakaya.ownerStepsPerInvoice.mean} |`,
    ),
    ``,
    `Owner steps: chasing by hand, every follow-up is the owner's own message or call; with the ladder, messages go out by themselves and only calls, demand letters and case packets wait for the owner's approval.`,
  ].join("\n");
}
