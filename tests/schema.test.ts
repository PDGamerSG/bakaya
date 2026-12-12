import { describe, expect, it } from "vitest";
import { SCHEMA_SQL } from "@/lib/schema";

describe("schema", () => {
  it("creates every table before any statement that alters or indexes it", () => {
    const created = new Set<string>();
    for (const stmt of SCHEMA_SQL.split(";\n").map((s) => s.trim()).filter(Boolean)) {
      const create = stmt.match(/CREATE TABLE IF NOT EXISTS (\w+)/);
      if (create) created.add(create[1]);
      const uses = [...stmt.matchAll(/(?:ALTER TABLE|INDEX IF NOT EXISTS \w+ ON|REFERENCES) (\w+)/g)].map((m) => m[1]);
      for (const t of uses) expect(created.has(t) || t === create?.[1], `${t} used before CREATE in: ${stmt.slice(0, 60)}`).toBe(true);
    }
  });
});

describe("schema statements", () => {
  it("ends every statement with a semicolon so the boot splitter keeps them apart", () => {
    for (const stmt of SCHEMA_SQL.split(";\n").map((s) => s.trim()).filter(Boolean)) {
      expect(stmt.replace(/^--.*$/gm, "").match(/\b(CREATE TABLE|ALTER TABLE|CREATE INDEX)\b/g)?.length ?? 0, stmt.slice(0, 80)).toBeLessThanOrEqual(1);
    }
  });
});
