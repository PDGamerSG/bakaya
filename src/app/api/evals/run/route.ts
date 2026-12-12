import { z } from "zod";
import { json, publicRoute, rateLimit } from "@/lib/api";
import { machineCaller } from "@/lib/cron-auth";
import { claudeEnabled } from "@/lib/claude";
import { q } from "@/lib/db";
import { runIntakeEval } from "@/lib/intake-eval";
import { id } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Query = z.object({
  mode: z.enum(["production", "model", "rules"]).default("production"),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  concurrency: z.coerce.number().int().min(1).max(12).default(8),
});

/**
 * Runs the voice-note extraction eval on the deployed service, with the keys
 * and gateway it uses for real owners, and stores the report for /api/evals.
 * Machine-only: a GitHub Actions OIDC token for this repository or CRON_SECRET.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "evals-run", 4);
    const caller = await machineCaller(req, "evals.run");
    if (!caller) return json({ error: "Unauthorized" }, 401);
    const opts = Query.parse(Object.fromEntries(req.nextUrl.searchParams));
    // A model run without a model key would only measure the fallback under the model's name.
    if (opts.mode !== "rules" && !claudeEnabled()) return json({ error: "No model key is configured on this service" }, 503);
    const run = await runIntakeEval(opts);
    const runId = id("eval");
    await q(`INSERT INTO eval_runs (id,kind,mode,model,caller,summary,report,results) VALUES ($1,'intake',$2,$3,$4,$5,$6,$7)`, [
      runId,
      run.mode,
      run.model,
      caller,
      JSON.stringify(run.summary),
      run.report,
      JSON.stringify(run.results),
    ]);
    return json({ ok: true, id: runId, caller, mode: run.mode, model: run.model, ran_at: run.ran_at, summary: run.summary });
  },
  { checkOrigin: false },
);
