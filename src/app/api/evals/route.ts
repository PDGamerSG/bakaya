import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { json, rateLimit } from "@/lib/api";
import { q } from "@/lib/db";
import type { ScenarioResult } from "@/lib/benchmark";
import { GUARDS, legalEvals } from "@/lib/evals";
import { runIntakeEval, summarise } from "@/lib/intake-eval";
import { FIELDS, groupBy, accuracy, LANGUAGE_NAME, type Scored } from "@/lib/intake-score";
import { RATE_NOTE } from "@/lib/legal-wording";
import { BANK_RATE_AS_OF, BANK_RATE_PCT, BANK_RATE_SOURCE } from "@/lib/legal";
import { esc, shell } from "@/lib/print";

/** Shows a source citation with its URL as a short link instead of the raw address. */
function sourceHtml(source: string) {
  const m = source.match(/^(.*?)\s*(https:\/\/\S+)$/);
  return m ? `${esc(m[1])} (<a href="${esc(m[2])}" rel="noopener noreferrer">RBI press release</a>)` : esc(source);
}

export const dynamic = "force-dynamic";

async function lineCount(rel: string): Promise<number | null> {
  try {
    return (await readFile(join(process.cwd(), rel), "utf8")).split("\n").filter((l) => l.trim()).length;
  } catch {
    return null;
  }
}

type RunRow = { id: string; mode: string; model: string | null; caller: string | null; summary: ReturnType<typeof summarise>; results: Scored[]; created_at: string };

/** Latest model-backed extraction run stored by POST /api/evals/run, plus a short history. */
async function storedRuns(): Promise<{ latest: RunRow | null; history: Omit<RunRow, "results">[] }> {
  try {
    const history = await q<Omit<RunRow, "results">>(`SELECT id,mode,model,caller,summary,created_at FROM eval_runs WHERE kind='intake' AND mode<>'rules' ORDER BY created_at DESC LIMIT 10`);
    if (!history.length) return { latest: null, history };
    const [latest] = await q<RunRow>(`SELECT id,mode,model,caller,summary,results,created_at FROM eval_runs WHERE id=$1`, [history[0].id]);
    return { latest: latest ?? null, history };
  } catch {
    return { latest: null, history: [] };
  }
}

/** The committed ladder benchmark (pnpm bench:ladder); a unit test keeps it in step with the code. */
async function ladderBench(): Promise<ScenarioResult[] | null> {
  try {
    return JSON.parse(await readFile(join(process.cwd(), "results", "ladder-benchmark.json"), "utf8"));
  } catch {
    return null;
  }
}

function benchTable(rs: ScenarioResult[]): string {
  const pp = (x: number) => `${x > 0 ? "+" : ""}${x}`;
  return `<table class="tight"><thead><tr><th>Assumptions</th><th class="n">By hand</th><th class="n">Ladder</th><th class="n">Difference (95% CI)</th><th class="n">Runs ahead / behind</th><th class="n">Owner steps: hand</th><th class="n">ladder</th></tr></thead><tbody>${rs
    .map(
      (s) =>
        `<tr><td title="${esc(s.why)}">${esc(s.label)}</td><td class="n">${s.manual.within90Pct.mean}%</td><td class="n">${s.bakaya.within90Pct.mean}%</td><td class="n">${pp(s.gain90.mean)} pts (${s.gain90.lo} to ${s.gain90.hi})</td><td class="n">${s.ladderAhead} / ${s.ladderBehind}</td><td class="n">${s.manual.ownerStepsPerInvoice.mean}</td><td class="n">${s.bakaya.ownerStepsPerInvoice.mean}</td></tr>`,
    )
    .join("")}</tbody></table>`;
}

/** Plain statement of the baseline the ladder does not beat, computed from the numbers so it never goes stale. */
function diligentNote(rs: ScenarioResult[]): string {
  const d = rs.find((r) => r.id === "diligent-owner");
  if (!d) return "";
  const ratio = d.bakaya.ownerStepsPerInvoice.mean > 0 ? Math.round(d.manual.ownerStepsPerInvoice.mean / d.bakaya.ownerStepsPerInvoice.mean) : null;
  const verb = d.gain90.mean < 0 ? `collects ${Math.abs(d.gain90.mean)} points more` : `collects ${d.gain90.mean} points less`;
  return `An owner who personally follows up every week ${verb} within 90 days than the ladder in this model${ratio ? `, with about ${ratio} times as many owner steps (${d.manual.ownerStepsPerInvoice.mean} vs ${d.bakaya.ownerStepsPerInvoice.mean} per invoice)` : ""}.`;
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

function fieldTable(results: Scored[]): string {
  return `<table class="tight"><thead><tr><th>Group</th><th class="n">n</th>${FIELDS.map((f) => `<th class="n">${esc(f.replace("_", " "))}</th>`).join("")}</tr></thead><tbody>${groupBy(results)
    .map(([k, g]) => `<tr><td>${esc(k)}</td><td class="n">${g.length}</td>${FIELDS.map((f) => `<td class="n">${accuracy(g, f)}%</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

function missList(results: Scored[], max = 40): string {
  const misses = results.filter((r) => !r.score?.all);
  if (!misses.length) return "<p>No misses.</p>";
  const rows = misses.slice(0, max).map((r) => {
    const wrong = r.score ? FIELDS.filter((f) => f !== "all" && !r.score![f]).join(", ") : `error: ${r.error ?? "no output"}`;
    return `<tr><td>${esc(r.id)}</td><td>${esc(LANGUAGE_NAME[r.language] ?? r.language)} · ${esc(r.style)}</td><td>${esc(r.extractor ?? "-")}</td><td>${esc(wrong)}</td></tr>`;
  });
  return `<details><summary>${misses.length} records with at least one wrong field${misses.length > max ? ` (first ${max} shown; all in the JSON)` : ""}</summary><table class="tight"><thead><tr><th>Record</th><th>Language</th><th>Answered by</th><th>Wrong fields</th></tr></thead><tbody>${rows.join("")}</tbody></table></details>`;
}

function headline(s: ReturnType<typeof summarise>, withModel = false): string {
  const recovered =
    withModel && s.answered_by.rules
      ? ` The model did not answer ${s.answered_by.rules} of ${s.n} notes (rate limit, daily quota or timeout); the rules extractor drafted every one of them, and ${s.errors} were left without a draft.`
      : "";
  return `<b>${s.all_exact}/${s.n} records fully correct (${s.all_exact_pct}%, 95% CI ${s.ci95[0]}–${s.ci95[1]}%).</b> Errors ${s.errors}. Latency p50 ${s.latency_ms.p50} ms, p95 ${s.latency_ms.p95} ms. Answered by Claude ${s.answered_by.claude}, Evon ${s.answered_by.evon}, ${s.answered_by.sarvam ? `Sarvam ${s.answered_by.sarvam}, ` : ""}rules ${s.answered_by.rules}.${recovered}`;
}

/** Public evals page: legal engine cases with hand arithmetic, guards, dataset and extraction results. `?format=json` for data. */
export async function GET(req: NextRequest) {
  rateLimit(req, "evals", 60);
  const cases = legalEvals();
  const passed = cases.filter((c) => c.pass).length;
  const dataset = { train: await lineCount("data/intake/train.jsonl"), test: await lineCount("data/intake/test.jsonl") };
  const rules = await runIntakeEval({ mode: "rules" });
  const { latest, history } = await storedRuns();
  const bench = await ladderBench();
  const data = {
    generated_at: new Date().toISOString(),
    bank_rate_pct: BANK_RATE_PCT,
    bank_rate_as_of: BANK_RATE_AS_OF,
    bank_rate_source: BANK_RATE_SOURCE,
    bank_rate_note: RATE_NOTE,
    legal: { passed, total: cases.length, cases },
    guards: GUARDS,
    dataset,
    extraction: {
      production: latest ? { id: latest.id, mode: latest.mode, model: latest.model, caller: latest.caller, ran_at: iso(latest.created_at), summary: latest.summary, results: latest.results } : null,
      history: history.map((h) => ({ id: h.id, mode: h.mode, model: h.model, ran_at: iso(h.created_at), summary: h.summary })),
      rules_fallback: { ran_at: rules.ran_at, summary: rules.summary, results: rules.results },
    },
    ladder_benchmark: bench,
  };
  if (req.nextUrl.searchParams.get("format") === "json") return json(data);

  const groups = [...new Set(cases.map((c) => c.group))];
  const body = `<h1>Bakaya evals</h1>
<p class="muted">Checks anyone can verify. The legal engine is code, not a prompt: every case below is computed live by the same functions the product uses, against values worked out by hand. Bank rate ${esc(BANK_RATE_PCT)}% (as of ${esc(BANK_RATE_AS_OF)}). ${sourceHtml(BANK_RATE_SOURCE)}. ${esc(RATE_NOTE)} Generated ${esc(data.generated_at.slice(0, 16).replace("T", " "))} UTC. <a href="?format=json">JSON</a></p>
<div class="terms"><b>${passed} / ${cases.length} legal cases pass.</b> The same cases run in CI on every pull request.</div>
${groups
  .map(
    (g) => `<h2>${esc(g)}</h2><table><thead><tr><th>Rule</th><th>Input</th><th class="n">Expected</th><th class="n">Bakaya</th><th>Working</th><th>Result</th></tr></thead><tbody>${cases
      .filter((c) => c.group === g)
      .map((c) => `<tr><td>${esc(c.rule)}</td><td>${esc(c.input)}</td><td class="n">${esc(c.expected)}</td><td class="n">${esc(c.got)}</td><td>${esc(c.working)}</td><td>${c.pass ? "✓" : "✗"}</td></tr>`)
      .join("")}</tbody></table>`,
  )
  .join("")}
<h2>Guards: how model output is kept away from money and law</h2>
<table><thead><tr><th>Guard</th><th>How</th><th>Where</th></tr></thead><tbody>${GUARDS.map((g) => `<tr><td>${esc(g.guard)}</td><td>${esc(g.how)}</td><td><code>${esc(g.where)}</code></td></tr>`).join("")}</tbody></table>
<h2>Voice-note extraction</h2>
<p>Held-out set: ${esc(dataset.test ?? "-")} voice-note transcripts (train ${esc(dataset.train ?? "-")}) across Odia, Hindi, Bengali, English and romanised mixes, generated from fixed seeds (<code>scripts/build-intake-dataset.ts</code>). A record counts as correct only when buyer, every quantity and rate, subtotal, GST, delivery date and due date all match. Failures are listed, not hidden.</p>
<h3>With the model (production path)</h3>
${
  latest
    ? `<div class="terms">${headline(latest.summary, true)}</div><p class="muted small">Run <code>${esc(latest.id)}</code> on the deployed service at ${esc(iso(latest.created_at).slice(0, 16).replace("T", " "))} UTC, model <code>${esc(latest.model ?? "-")}</code>, started by ${esc(latest.caller ?? "-")}.</p>${fieldTable(latest.results)}${missList(latest.results)}${
        history.length > 1
          ? `<p class="small">Earlier runs: ${history
              .slice(1)
              .map((h) => `${esc(iso(h.created_at).slice(0, 10))} ${h.summary.all_exact_pct}% (${esc(h.model ?? "-")})`)
              .join(" · ")}</p>`
          : ""
      }`
    : '<p class="muted">No model-backed run stored yet. The "Evals" GitHub workflow runs it on the deployed service and stores the result here.</p>'
}
<h3>Without any model (offline fallback, computed live)</h3>
<p class="muted small">What an owner gets when every model call fails. Computed on every page load by <code>src/lib/extract-rules.ts</code>; the owner reviews the draft and answers a question for anything it could not read. It was tuned on the training split only, but both splits come from the same sentence templates, so this shows template coverage, not free-speech accuracy.</p>
<div class="terms">${headline(rules.summary)}</div>
${fieldTable(rules.results)}${missList(rules.results)}
<h2>Reminder ladder vs chasing by hand (simulation)</h2>
<p>A simulation, not field data. Each row runs ${bench?.[0]?.runs ?? 30} seeded simulations of 400 invoices through the real ladder offsets and the real s.15/s.16 rules, and compares the share of invoice value collected within 90 days of the sale. Both arms get the same random draws for each invoice, so a difference comes only from how it is chased. Buyer behaviour is assumed; change the assumptions yourself at <a href="/simulate">/simulate</a>.</p>
${
  bench
    ? `${benchTable(bench)}<p class="small muted">Owner steps per invoice: by hand, every follow-up is the owner's own message or call; with the ladder, messages go out by themselves and only calls, demand letters and case packets wait for one approval. ${diligentNote(bench)} Source: <code>src/lib/benchmark.ts</code>, <code>results/ladder-benchmark.json</code>.</p>`
    : '<p class="muted">Benchmark file not found.</p>'
}`;
  return new NextResponse(shell("Bakaya evals", body).replace('<p class="noprint small muted">Use your browser\'s Print command to save this as a PDF.</p>', ""), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
