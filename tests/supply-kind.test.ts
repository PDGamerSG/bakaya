import { describe, expect, it } from "vitest";
import { worksCheck } from "../src/lib/supply-kind";

describe("works contract flag", () => {
  it("flags works contracts for review without failing the check", () => {
    expect(worksCheck([{ number: "A", supply_kind: "goods" }, { number: "B" }]).pass).toBe(true);
    const c = worksCheck([{ number: "A", supply_kind: "works_contract" }, { number: "B", supply_kind: "goods" }]);
    expect(c.pass).toBeNull();
    expect(c.detail).toMatch(/^A marked as a works contract/);
    expect(c.detail).toContain("as reported");
  });
});
