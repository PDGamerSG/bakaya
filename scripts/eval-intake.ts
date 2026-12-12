/**
 * Field-level accuracy of voice-note-to-invoice extraction on the held-out set.
 *
 *   ANTHROPIC_API_KEY=… pnpm eval:intake [--limit 80] [--concurrency 4]
 *
 * Runs the production extraction path (lib/agent.ts: model call plus the
 * arithmetic checks in code) on data/intake/test.jsonl and writes
 * results/intake-eval.md and results/intake-eval.json. Set EXTRACT_MODEL to
 * compare models (default claude-haiku-5-5).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { checkExtraction, extractInvoice } from "../src/lib/agent";
import { MODELS } from "../src/lib/claude";

type Rec = {
  id: string;
  language: string;
  style: string;
  today: string;
  utterance: string;
  target: { buyer_name: string; items: { description: string; qty: number; unit: string; rate: number }[]; gst_rate: number | null; delivery_date: string; agreed_credit_days: number | null; agreed_due_date: string | null; subtotal: number };
};

const arg = (name: string, d: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const LIMIT = arg("limit", 1e9);
const CONC = arg("concurrency", 4);

const recs: Rec[] = readFileSync("data/intake/test.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l)).slice(0, LIMIT);
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86400000).toISOString().slice(0, 10);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const FIELDS = ["buyer", "item_count", "quantities", "rates", "subtotal", "gst", "delivery_date", "due_date", "all"] as const;
type Score = Record<(typeof FIELDS)[number], boolean>;

async function scoreOne(r: Rec): Promise<{ id: string; language: string; style: string; score: Score | null; ms: number; error?: string }> {
  const t0 = Date.now();
  try {
    const x = await extractInvoice({ businessId: "biz_utkal" }, { transcript: r.utterance, language: r.language, today: r.today, buyers: [], defaultGst: 5 });
    if (!x) return { id: r.id, language: r.language, style: r.style, score: null, ms: Date.now() - t0, error: "no output" };
    const c = checkExtraction(x);
    const pq = c.items.map((i) => i.qty).sort((a, b) => a - b);
    const tq = r.target.items.map((i) => i.qty).sort((a, b) => a - b);
    const pr = c.items.map((i) => i.rate).sort((a, b) => a - b);
    const tr = r.target.items.map((i) => i.rate).sort((a, b) => a - b);
    const due = x.agreed_due_date ?? (x.agreed_credit_days != null && x.delivery_date ? addDays(x.delivery_date, x.agreed_credit_days) : null);
    const s = {
      buyer: norm(x.buyer_name).includes(norm(r.target.buyer_name)) || norm(r.target.buyer_name).includes(norm(x.buyer_name)),
      item_count: c.items.length === r.target.items.length,
      quantities: JSON.stringify(pq) === JSON.stringify(tq),
      rates: JSON.stringify(pr) === JSON.stringify(tr),
      subtotal: Math.abs(c.subtotal - r.target.subtotal) < 0.5,
      gst: (x.gst_rate ?? null) === r.target.gst_rate,
      delivery_date: x.delivery_date === r.target.delivery_date,
      due_date: due === r.target.agreed_due_date,
    };
    return { id: r.id, language: r.language, style: r.style, score: { ...s, all: Object.values(s).every(Boolean) }, ms: Date.now() - t0 };
  } catch (e) {
    return { id: r.id, language: r.language, style: r.style, score: null, ms: Date.now() - t0, error: String(e) };
  }
}

async function main() {
  const results: Awaited<ReturnType<typeof scoreOne>>[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: CONC }, async () => {
      while (next < recs.length) {
        const r = recs[next++];
        const out = await scoreOne(r);
        results.push(out);
        process.stdout.write(out.score?.all ? "." : out.score ? "x" : "E");
      }
    }),
  );
  console.log();
  const groups = new Map<string, typeof results>();
  for (const r of results) {
    for (const k of ["overall", `${r.language} ${r.style}`]) groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const pct = (rs: typeof results, f: (typeof FIELDS)[number]) => {
    const ok = rs.filter((r) => r.score?.[f]).length;
    return `${Math.round((100 * ok) / rs.length)}%`;
  };
  const rows = [...groups.entries()].sort(([a], [b]) => (a === "overall" ? -1 : b === "overall" ? 1 : a.localeCompare(b)));
  const md = [
    `# Intake extraction eval`,
    ``,
    `Model: \`${MODELS.extract}\` · held-out records: ${results.length} · errors: ${results.filter((r) => !r.score).length} · median latency: ${median(results.map((r) => r.ms))} ms · run: ${new Date().toISOString()}`,
    ``,
    `| Group | n | ${FIELDS.join(" | ")} |`,
    `|---|---|${FIELDS.map(() => "---").join("|")}|`,
    ...rows.map(([k, rs]) => `| ${k} | ${rs.length} | ${FIELDS.map((f) => pct(rs, f)).join(" | ")} |`),
    ``,
    `"all" = every field exact. Subtotal is recomputed in code from extracted quantity × rate.`,
  ].join("\n");
  mkdirSync("results", { recursive: true });
  writeFileSync("results/intake-eval.md", md + "\n");
  writeFileSync("results/intake-eval.json", JSON.stringify({ model: MODELS.extract, results }, null, 2));
  console.log(md);
  process.exit(0);
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

main();
