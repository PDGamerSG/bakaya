import { describe, expect, it } from "vitest";
import { legalEvals } from "@/lib/evals";

describe("public evals", () => {
  it("every hand-computed legal case passes", () => {
    const failed = legalEvals().filter((c) => !c.pass).map((c) => `${c.id}: expected ${c.expected}, got ${c.got}`);
    expect(failed).toEqual([]);
  });
  it("covers due dates, interest, eligibility and validation", () => {
    expect(new Set(legalEvals().map((c) => c.group))).toEqual(new Set(["Due date (s.15)", "Interest (s.16)", "Eligibility", "Validation", "Case clock (2026 amendment, as reported)", "Limitation (Limitation Act, 1963)"]));
  });
});
