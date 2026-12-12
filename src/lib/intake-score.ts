/**
 * Scoring for the voice-note-to-invoice eval. Pure, so the CLI harness
 * (scripts/eval-intake.ts) and the unit tests score extractions the same way.
 */
import type { Extracted } from "./agent";
import { addDays } from "./legal";

export type IntakeRecord = {
  id: string;
  language: string;
  style: string;
  today: string;
  utterance: string;
  target: {
    buyer_name: string;
    items: { description: string; qty: number; unit: string; rate: number }[];
    gst_rate: number | null;
    delivery_date: string;
    agreed_credit_days: number | null;
    agreed_due_date: string | null;
    subtotal: number;
  };
};

export const FIELDS = ["buyer", "item_count", "quantities", "rates", "subtotal", "gst", "delivery_date", "due_date", "all"] as const;
export type Field = (typeof FIELDS)[number];
export type Score = Record<Field, boolean>;

export type Extractor = "claude" | "evon" | "sarvam" | "rules";

export type Scored = {
  id: string;
  language: string;
  style: string;
  extractor: Extractor | null;
  score: Score | null;
  ms: number;
  error?: string;
  /** What the extractor returned for the scored fields, for audit. */
  got?: { buyer: string; items: { qty: number; rate: number }[]; subtotal: number; gst: number | null; delivery: string | null; due: string | null };
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const sorted = (xs: number[]) => JSON.stringify([...xs].sort((a, b) => a - b));

/** Field-by-field exact match against the target. Subtotal is recomputed from qty × rate, as the product does. */
export function scoreExtraction(r: IntakeRecord, x: Extracted): { score: Score; got: NonNullable<Scored["got"]> } {
  const items = x.items.filter((i) => i.qty > 0 && i.rate >= 0);
  const subtotal = Math.round(items.reduce((s, i) => s + i.qty * i.rate, 0) * 100) / 100;
  const due = x.agreed_due_date ?? (x.agreed_credit_days != null && x.delivery_date ? addDays(x.delivery_date, x.agreed_credit_days) : null);
  const buyer = norm(x.buyer_name);
  const want = norm(r.target.buyer_name);
  const s = {
    buyer: buyer.length > 0 && (buyer.includes(want) || want.includes(buyer)),
    item_count: items.length === r.target.items.length,
    quantities: sorted(items.map((i) => i.qty)) === sorted(r.target.items.map((i) => i.qty)),
    rates: sorted(items.map((i) => i.rate)) === sorted(r.target.items.map((i) => i.rate)),
    subtotal: Math.abs(subtotal - r.target.subtotal) < 0.5,
    gst: (x.gst_rate ?? null) === r.target.gst_rate,
    delivery_date: x.delivery_date === r.target.delivery_date,
    due_date: due === r.target.agreed_due_date,
  };
  return {
    score: { ...s, all: Object.values(s).every(Boolean) },
    got: { buyer: x.buyer_name, items: items.map((i) => ({ qty: i.qty, rate: i.rate })), subtotal, gst: x.gst_rate ?? null, delivery: x.delivery_date, due },
  };
}

export const LANGUAGE_NAME: Record<string, string> = { "hi-IN": "Hindi", "od-IN": "Odia", "bn-IN": "Bengali", "en-IN": "English" };

export function percentile(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

/** Share of records where `field` matched, as a whole percent. Errors count as misses. */
export function accuracy(rs: Scored[], field: Field): number {
  if (!rs.length) return 0;
  return Math.round((100 * rs.filter((r) => r.score?.[field]).length) / rs.length);
}

/** Wilson 95% interval for a proportion, in whole percent. */
export function wilson(ok: number, n: number): [number, number] {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = ok / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.round((100 * (c - h)) / d), Math.round((100 * (c + h)) / d)];
}

export function groupBy(rs: Scored[]): [string, Scored[]][] {
  const by = (key: (r: Scored) => string) => {
    const m = new Map<string, Scored[]>();
    for (const r of rs) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  };
  return [
    ["overall", rs],
    ...by((r) => LANGUAGE_NAME[r.language] ?? r.language),
    ...by((r) => `${LANGUAGE_NAME[r.language] ?? r.language} · ${r.style}`),
  ];
}

/** Markdown report: field accuracy per group, latency, which extractor answered, and every miss. */
export function renderReport(opts: { title: string; mode: string; model: string | null; results: Scored[]; ranAt: string; note?: string }): string {
  const { results: rs } = opts;
  const all = rs.filter((r) => r.score?.all).length;
  const [lo, hi] = wilson(all, rs.length);
  const errors = rs.filter((r) => !r.score);
  const sources = new Map<string, number>();
  for (const r of rs) sources.set(r.extractor ?? "none", (sources.get(r.extractor ?? "none") ?? 0) + 1);
  const ms = rs.map((r) => r.ms);
  const misses = rs.filter((r) => !r.score?.all).sort((a, b) => a.id.localeCompare(b.id));
  const failedFields = (r: Scored) => (r.score ? FIELDS.filter((f) => f !== "all" && !r.score![f]).join(", ") : `error: ${r.error ?? "no output"}`);
  return [
    `# ${opts.title}`,
    ``,
    `Mode: \`${opts.mode}\`${opts.model ? ` · model \`${opts.model}\`` : ""} · held-out records: ${rs.length} · run ${opts.ranAt}`,
    ``,
    `**All fields exact: ${all}/${rs.length} (${accuracy(rs, "all")}%, 95% CI ${lo}–${hi}%).** Errors: ${errors.length}. Latency p50 ${percentile(ms, 50)} ms, p95 ${percentile(ms, 95)} ms. Answered by: ${[...sources.entries()].map(([k, v]) => `${k} ${v}`).join(", ")}.`,
    ``,
    `| Group | n | ${FIELDS.join(" | ")} |`,
    `|---|---|${FIELDS.map(() => "---").join("|")}|`,
    ...groupBy(rs).map(([k, g]) => `| ${k} | ${g.length} | ${FIELDS.map((f) => `${accuracy(g, f)}%`).join(" | ")} |`),
    ``,
    `"all" = every field exact on the same record. Subtotal is recomputed in code from extracted quantity × rate. Due date is the agreed date, or delivery date + credit days.`,
    ...(opts.note ? [``, opts.note] : []),
    ``,
    `## Misses (${misses.length})`,
    ``,
    misses.length ? `| Record | Language | Wrong fields |\n|---|---|---|\n${misses.map((r) => `| ${r.id} | ${LANGUAGE_NAME[r.language] ?? r.language} · ${r.style} | ${failedFields(r)} |`).join("\n")}` : `None.`,
  ].join("\n");
}
