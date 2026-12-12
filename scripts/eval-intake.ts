/**
 * Field-level accuracy of voice-note-to-invoice extraction on the held-out set.
 *
 *   pnpm eval:intake [--mode production|model|rules] [--offset 0] [--limit 80] [--concurrency 1]
 *
 * Modes:
 *   production  what the app does: model first, the rules extractor when every
 *               model call fails (needs ANTHROPIC_API_KEY or PRUNE_API_KEY)
 *   model       the model path alone; a failed call counts as an error
 *   rules       the deterministic rules extractor alone (no network). This is
 *               what owners get when no model is reachable.
 *
 * Writes results/intake-eval.{md,json} for production and model runs, and
 * results/intake-eval-rules.{md,json} for the rules run. The same run can be
 * started on the deployed service with its own keys: see
 * .github/workflows/evals.yml and POST /api/evals/run.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { runIntakeEval, type EvalMode } from "../src/lib/intake-eval";

const flag = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const mode = (flag("mode") ?? "production") as EvalMode;
if (!["production", "model", "rules"].includes(mode)) throw new Error(`Unknown --mode ${mode}`);

async function main() {
  const run = await runIntakeEval({
    mode,
    limit: Number(flag("limit") ?? Infinity),
    concurrency: Number(flag("concurrency") ?? 1),
    offset: Number(flag("offset") ?? 0),
    onResult: (s) => process.stdout.write(s.score?.all ? "." : s.score ? "x" : "E"),
  });
  console.log();
  const stem = mode === "rules" ? "results/intake-eval-rules" : "results/intake-eval";
  mkdirSync("results", { recursive: true });
  writeFileSync(`${stem}.md`, run.report + "\n");
  writeFileSync(`${stem}.json`, JSON.stringify({ mode: run.mode, model: run.model, ran_at: run.ran_at, summary: run.summary, results: run.results }, null, 1) + "\n");
  console.log(run.report.split("\n## Misses")[0]);
  process.exit(0);
}

main();
