import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractByRules } from "@/lib/extract-rules";
import { accuracy, groupBy, renderReport, scoreExtraction, wilson, type IntakeRecord, type Scored } from "@/lib/intake-score";

const held: IntakeRecord[] = readFileSync("data/intake/test.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));

function rulesRun(): Scored[] {
  return held.map((r) => {
    const x = extractByRules({ transcript: r.utterance, language: r.language, today: r.today, buyers: [], defaultGst: 5 });
    return { id: r.id, language: r.language, style: r.style, extractor: "rules" as const, ms: 0, ...scoreExtraction(r, x) };
  });
}

describe("intake scoring", () => {
  const r = held[0];
  const perfect = {
    buyer_name: r.target.buyer_name,
    buyer_contact_name: null,
    buyer_match_id: null,
    buyer_language: "hi-IN" as const,
    items: r.target.items,
    stated_total: null,
    gst_rate: r.target.gst_rate,
    delivery_date: r.target.delivery_date,
    agreed_due_date: r.target.agreed_due_date,
    agreed_credit_days: null,
    english_summary: "",
    clarifying_question: null,
  };

  it("scores the target itself as fully correct", () => {
    expect(scoreExtraction(r, perfect).score.all).toBe(true);
  });

  it("marks a wrong rate and the subtotal it changes", () => {
    const wrong = { ...perfect, items: perfect.items.map((i, k) => (k === 0 ? { ...i, rate: i.rate + 1 } : i)) };
    const { score } = scoreExtraction(r, wrong);
    expect(score.rates).toBe(false);
    expect(score.subtotal).toBe(false);
    expect(score.buyer).toBe(true);
    expect(score.all).toBe(false);
  });

  it("does not credit an empty buyer name", () => {
    expect(scoreExtraction(r, { ...perfect, buyer_name: "" }).score.buyer).toBe(false);
  });

  it("derives the due date from credit days", () => {
    const withDays = held.find((h) => h.target.agreed_credit_days !== null && h.target.agreed_credit_days <= 45)!;
    const x = { ...perfect, buyer_name: withDays.target.buyer_name, items: withDays.target.items, gst_rate: withDays.target.gst_rate, delivery_date: withDays.target.delivery_date, agreed_due_date: null, agreed_credit_days: withDays.target.agreed_credit_days };
    expect(scoreExtraction(withDays, x).score.due_date).toBe(true);
  });

  it("gives a Wilson interval that contains the observed rate", () => {
    const [lo, hi] = wilson(19, 250);
    expect(lo).toBeLessThanOrEqual(8);
    expect(hi).toBeGreaterThanOrEqual(8);
    expect(wilson(250, 250)[1]).toBe(100);
    expect(wilson(0, 0)).toEqual([0, 0]);
  });
});

describe("rules fallback on the held-out set", () => {
  const results = rulesRun();

  it("scores all 250 held-out records without errors", () => {
    expect(results).toHaveLength(250);
    expect(results.every((r) => r.score)).toBe(true);
  });

  it("reports every language and lists every miss", () => {
    expect(groupBy(results).map(([k]) => k)).toEqual(expect.arrayContaining(["overall", "Hindi", "Odia", "Bengali", "English"]));
    const md = renderReport({ title: "t", mode: "rules", model: null, results, ranAt: "now" });
    const misses = results.filter((r) => !r.score?.all).length;
    expect(md).toContain(`## Misses (${misses})`);
  });

  it("does not regress below the accuracy measured when this test was written", () => {
    // Raise these floors when the extractor improves; never lower them to make CI pass.
    expect(accuracy(results, "all")).toBeGreaterThanOrEqual(99);
    expect(accuracy(results, "subtotal")).toBeGreaterThanOrEqual(99);
  });
});
