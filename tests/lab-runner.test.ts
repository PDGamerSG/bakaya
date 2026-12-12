import { describe, expect, it } from "vitest";
import { runScenarios, type Scenario } from "@/lib/lab-runner";

const blocked = { blocked: true, evidence: "blocked" };
function scenario(id: string, isolated = false, run: Scenario<string>["run"] = async () => blocked) {
  return { id, title: id, attack: id, isolated, run };
}
function fixture() {
  const created: string[] = [], dropped: string[] = [];
  const db = {
    async create() {
      const id = String(created.length);
      created.push(id);
      return id;
    },
    async load(id: string) { return id; },
    async drop(id: string) { dropped.push(id); },
  };
  return { db, created, dropped };
}

describe("guard lab execution", () => {
  it("uses four workers, one shared context for readers and one per writer", async () => {
    const { db, created, dropped } = fixture();
    let active = 0, peak = 0;
    const list = Array.from({ length: 11 }, (_, i) => scenario(String(i), i % 3 === 0, async (id) => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      expect(dropped).not.toContain(id);
      active--;
      return { ...blocked, evidence: id };
    }));
    const results = await runScenarios(list, db);
    expect(peak).toBe(4);
    expect(results.map((r) => r.id)).toEqual(list.map((s) => s.id));
    expect(results.every((r) => r.blocked)).toBe(true);
    expect(new Set(results.filter((_, i) => !list[i].isolated).map((r) => r.evidence)).size).toBe(1);
    expect(new Set(results.map((r) => r.evidence)).size).toBe(5);
    expect(created).toHaveLength(5);
    expect(dropped.sort()).toEqual(created);
  });

  it("reports completions immediately while keeping the JSON response in request order", async () => {
    const { db } = fixture();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const reports: string[] = [];
    const list = [scenario("slow", false, async () => { await gate; return blocked; }), scenario("fast")];
    const results = await runScenarios(list, db, (result) => {
      reports.push(result.id);
      release();
    });
    expect(reports).toEqual(["fast", "slow"]);
    expect(results.map((r) => r.id)).toEqual(["slow", "fast"]);
  });

  it("drops all allocated sandboxes after setup and scenario errors, and continues other checks", async () => {
    const { db, created, dropped } = fixture();
    db.load = async (id) => {
      if (id === "0" || id === "1") throw new Error("setup");
      return id;
    };
    const results = await runScenarios([
      scenario("reader"), scenario("writer", true), scenario("throws", true, async () => { throw new Error("attack"); }),
      scenario("ok", true), scenario("second reader"),
    ], db);
    expect(results.map((r) => r.blocked)).toEqual([false, false, false, true, false]);
    expect(results[2].evidence).toContain("attack");
    expect(dropped.sort()).toEqual(created);
  });

  it("does not seed a shared sandbox for a single isolated run or an empty selection", async () => {
    const { db, created, dropped } = fixture();
    expect(await runScenarios([], db)).toEqual([]);
    await runScenarios([scenario("write", true)], db);
    expect(created).toHaveLength(1);
    expect(dropped).toEqual(created);
  });
});
