import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { extractInvoice, type Extracted } from "./agent";
import { claudeEnabled, MODELS } from "./claude";
import { EVON, evonEnabled } from "./evon";
import { sarvamLlmEnabled, sarvamLlmModel } from "./sarvam";
import { extractByRules } from "./extract-rules";
import { accuracy, FIELDS, percentile, renderReport, scoreExtraction, wilson, type IntakeRecord, type Scored } from "./intake-score";

export type EvalMode = "production" | "model" | "rules";

/** Model calls made by eval runs are logged under this id, apart from real businesses. */
export const EVAL_BUSINESS_ID = "biz_eval";

/**
 * The extraction models this service would try, in order: Claude when a key is
 * set, then Gnani's Evon, then Sarvam. Empty when none is configured.
 */
export function extractionModels(): string[] {
  return [...(claudeEnabled() ? [MODELS.extract] : []), ...(evonEnabled() ? [EVON] : []), ...(sarvamLlmEnabled() ? [sarvamLlmModel()] : [])];
}

export async function loadHeldOut(limit = Infinity): Promise<IntakeRecord[]> {
  const raw = await readFile(join(process.cwd(), "data/intake/test.jsonl"), "utf8");
  return raw
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as IntakeRecord)
    .slice(0, limit);
}

/**
 * Scores one held-out record on the same path the app uses. `production`: model
 * first, rules when every model call fails. `model`: model only. `rules`: no network.
 */
export async function scoreRecord(r: IntakeRecord, mode: EvalMode): Promise<Scored> {
  const t0 = performance.now();
  const base = { id: r.id, language: r.language, style: r.style };
  const args = { transcript: r.utterance, language: r.language, today: r.today, buyers: [], defaultGst: 5 };
  try {
    const fromModel = mode === "rules" ? null : await extractInvoice({ businessId: EVAL_BUSINESS_ID }, args);
    let x: Extracted | null = fromModel;
    let extractor: Scored["extractor"] = fromModel ? (fromModel.extractor as Scored["extractor"]) : null;
    if (!x && mode !== "model") {
      x = extractByRules(args);
      extractor = "rules";
    }
    const ms = Math.round(performance.now() - t0);
    if (!x) return { ...base, extractor: null, score: null, ms, error: "no output" };
    return { ...base, extractor, ms, ...scoreExtraction(r, x) };
  } catch (e) {
    return { ...base, extractor: null, score: null, ms: Math.round(performance.now() - t0), error: String(e).slice(0, 200) };
  }
}

export async function runIntakeEval(opts: { mode: EvalMode; offset?: number; limit?: number; concurrency?: number; onResult?: (s: Scored) => void }) {
  const start = opts.offset ?? 0;
  const recs = (await loadHeldOut()).slice(start, start + (opts.limit ?? Infinity));
  const results: Scored[] = [];
  let next = 0;
  const workers = opts.mode === "rules" ? 1 : Math.max(1, opts.concurrency ?? 1);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < recs.length) {
        const out = await scoreRecord(recs[next++], opts.mode);
        results.push(out);
        opts.onResult?.(out);
      }
    }),
  );
  return buildRun(opts.mode, results);
}

/** Summary and report for a set of scored records (one batch, or several batches of the same run merged). */
export function buildRun(mode: EvalMode, scored: Scored[], ranAt = new Date().toISOString()) {
  const results = [...scored].sort((a, b) => a.id.localeCompare(b.id));
  const model = mode === "rules" ? null : extractionModels().join(" → ") || null;
  const report = renderReport({
    title: mode === "rules" ? "Intake extraction eval: rules fallback" : "Intake extraction eval",
    mode,
    model,
    results,
    ranAt,
    note:
      mode === "rules"
        ? "The rules extractor runs with no network. It is what an owner gets when every model call fails. The owner sees the draft and a question for anything it could not read before an invoice is created. It was tuned on the training split only, but both splits are generated from the same sentence templates, so a high score here shows it covers those templates, not that it reads free speech."
        : mode === "production" && !extractionModels().length
          ? "No model was configured for this run, so every record fell back to the rules extractor."
          : undefined,
  });
  return { mode, model, ran_at: ranAt, summary: summarise(results), report, results };
}

export function summarise(results: Scored[]) {
  const ok = results.filter((r) => r.score?.all).length;
  const ms = results.map((r) => r.ms);
  const by = (k: string) => results.filter((r) => r.extractor === k).length;
  return {
    n: results.length,
    all_exact: ok,
    all_exact_pct: accuracy(results, "all"),
    ci95: wilson(ok, results.length),
    fields: Object.fromEntries(FIELDS.map((f) => [f, accuracy(results, f)])),
    errors: results.filter((r) => !r.score).length,
    latency_ms: { p50: percentile(ms, 50), p95: percentile(ms, 95) },
    answered_by: { claude: by("claude"), evon: by("evon"), sarvam: by("sarvam"), rules: by("rules") },
  };
}
