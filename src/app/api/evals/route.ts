import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { json, rateLimit } from "@/lib/api";
import { GUARDS, legalEvals } from "@/lib/evals";
import { BANK_RATE_AS_OF, BANK_RATE_PCT } from "@/lib/legal";
import { esc, shell } from "@/lib/print";

export const dynamic = "force-dynamic";

async function lineCount(rel: string): Promise<number | null> {
  try {
    return (await readFile(join(process.cwd(), rel), "utf8")).split("\n").filter((l) => l.trim()).length;
  } catch {
    return null;
  }
}

async function extractionResults(): Promise<string | null> {
  try {
    return await readFile(join(process.cwd(), "results", "intake-eval.md"), "utf8");
  } catch {
    return null;
  }
}

/** Public evals page: legal engine cases with hand arithmetic, guards, dataset and extraction results. `?format=json` for data. */
export async function GET(req: NextRequest) {
  rateLimit(req, "evals", 60);
  const cases = legalEvals();
  const passed = cases.filter((c) => c.pass).length;
  const dataset = { train: await lineCount("data/intake/train.jsonl"), test: await lineCount("data/intake/test.jsonl") };
  const extraction = await extractionResults();
  const data = { generated_at: new Date().toISOString(), bank_rate_pct: BANK_RATE_PCT, bank_rate_as_of: BANK_RATE_AS_OF, legal: { passed, total: cases.length, cases }, guards: GUARDS, dataset, extraction_report: extraction };
  if (req.nextUrl.searchParams.get("format") === "json") return json(data);

  const groups = [...new Set(cases.map((c) => c.group))];
  const body = `<h1>Bakaya evals</h1>
<p class="muted">Checks anyone can verify. The legal engine is code, not a prompt: every case below is computed live by the same functions the product uses, against values worked out by hand. Bank rate ${esc(BANK_RATE_PCT)}% (as of ${esc(BANK_RATE_AS_OF)}). Generated ${esc(data.generated_at.slice(0, 16).replace("T", " "))} UTC. <a href="?format=json">JSON</a></p>
<div class="terms"><b>${passed} / ${cases.length} legal cases pass.</b> The same cases run in CI on every pull request.</div>
${groups
  .map(
    (g) => `<h2>${esc(g)}</h2><table><thead><tr><th>Rule</th><th>Input</th><th class="n">Expected</th><th class="n">Bakaya</th><th>Working</th><th></th></tr></thead><tbody>${cases
      .filter((c) => c.group === g)
      .map((c) => `<tr><td>${esc(c.rule)}</td><td>${esc(c.input)}</td><td class="n">${esc(c.expected)}</td><td class="n">${esc(c.got)}</td><td>${esc(c.working)}</td><td>${c.pass ? "✓" : "✗"}</td></tr>`)
      .join("")}</tbody></table>`,
  )
  .join("")}
<h2>Guards: how model output is kept away from money and law</h2>
<table><thead><tr><th>Guard</th><th>How</th><th>Where</th></tr></thead><tbody>${GUARDS.map((g) => `<tr><td>${esc(g.guard)}</td><td>${esc(g.how)}</td><td><code>${esc(g.where)}</code></td></tr>`).join("")}</tbody></table>
<h2>Voice-note extraction</h2>
<p>Held-out set: ${esc(dataset.test ?? "-")} voice-note transcripts (train ${esc(dataset.train ?? "-")}) across Odia, Hindi, Bengali, English and romanised mixes, generated from fixed seeds (<code>scripts/build-intake-dataset.ts</code>). Field accuracy is measured by <code>pnpm eval:intake</code>.</p>
${extraction ? `<pre style="white-space:pre-wrap">${esc(extraction)}</pre>` : '<p class="muted">Extraction results are published here after the next run with a model key.</p>'}`;
  return new NextResponse(shell("Bakaya evals", body).replace('<p class="noprint small muted">Use your browser\'s Print command to save this as a PDF.</p>', ""), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
