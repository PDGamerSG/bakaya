import { z } from "zod";
import { json, publicRoute, rateLimit } from "@/lib/api";
import { machineCaller } from "@/lib/cron-auth";
import { q } from "@/lib/db";
import { buildRun, extractionModels, runIntakeEval } from "@/lib/intake-eval";
import type { Scored } from "@/lib/intake-score";
import { id } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Query = z.object({
  mode: z.enum(["production", "model", "rules"]).default("production"),
  offset: z.coerce.number().int().min(0).max(249).default(0),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  concurrency: z.coerce.number().int().min(1).max(12).default(1),
  /** Continue an earlier run: this batch's records are merged into it. */
  run: z.string().regex(/^eval_[A-Za-z0-9_-]+$/).optional(),
});

/**
 * Runs the voice-note extraction eval on the deployed service, with the keys
 * and gateway it uses for real owners, and stores the report for /api/evals.
 * Machine-only: a GitHub Actions OIDC token for this repository or CRON_SECRET.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "evals-run", 12);
    const caller = await machineCaller(req, "evals.run");
    if (!caller) return json({ error: "Unauthorized" }, 401);
    const opts = Query.parse(Object.fromEntries(req.nextUrl.searchParams));
    // A model run without a model key would only measure the fallback under the model's name.
    if (opts.mode !== "rules" && !extractionModels().length) return json({ error: "No extraction model is configured on this service" }, 503);
    const batch = await runIntakeEval(opts);
    const runId = opts.run ?? id("eval");
    let run = batch;
    if (opts.run) {
      const [prev] = await q<{ mode: string; results: Scored[] }>(`SELECT mode, results FROM eval_runs WHERE id=$1 AND kind='intake'`, [opts.run]);
      if (!prev) return json({ error: "Unknown run" }, 404);
      if (prev.mode !== opts.mode) return json({ error: "Mode does not match the run being continued" }, 400);
      const fresh = new Set(batch.results.map((r) => r.id));
      run = buildRun(opts.mode, [...prev.results.filter((r) => !fresh.has(r.id)), ...batch.results]);
      await q(`UPDATE eval_runs SET model=$2, summary=$3, report=$4, results=$5, created_at=now() WHERE id=$1`, [runId, run.model, JSON.stringify(run.summary), run.report, JSON.stringify(run.results)]);
    } else {
      await q(`INSERT INTO eval_runs (id,kind,mode,model,caller,summary,report,results) VALUES ($1,'intake',$2,$3,$4,$5,$6,$7)`, [
        runId,
        run.mode,
        run.model,
        caller,
        JSON.stringify(run.summary),
        run.report,
        JSON.stringify(run.results),
      ]);
    }
    return json({ ok: true, id: runId, caller, mode: run.mode, model: run.model, ran_at: run.ran_at, batch: { offset: opts.offset, scored: batch.results.length }, summary: run.summary });
  },
  { checkOrigin: false },
);
