import { describe, expect, it } from "vitest";
import { canonical, entryHash, verifyChain, type AuditRow } from "@/lib/audit-chain";

function chain(n: number): AuditRow[] {
  const rows: AuditRow[] = [{ id: 1, business_id: "b", invoice_id: null, actor: "system", action: "seed", detail: null, at: null, prev_hash: null, hash: null }];
  let prev: string | null = null;
  for (let i = 0; i < n; i++) {
    const e = { business_id: "b", invoice_id: "i1", actor: "agent", action: `a${i}`, detail: { z: i, a: [1, { y: 2, x: 1 }] }, at: `2026-12-1${i}T00:00:00Z` };
    const hash = entryHash(prev, e);
    rows.push({ id: i + 2, ...e, prev_hash: prev, hash });
    prev = hash;
  }
  return rows;
}

describe("audit hash chain", () => {
  it("sorts keys so JSONB reordering does not matter", () => {
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }));
  });
  it("verifies an intact chain and counts pre-chain entries", () => {
    expect(verifyChain(chain(4))).toEqual({ ok: true, checked: 4, unchained: 1, broken_at: null, reason: null });
  });
  it("detects an edited entry", () => {
    const rows = chain(4);
    rows[2] = { ...rows[2], detail: { z: 999 } };
    expect(verifyChain(rows)).toMatchObject({ ok: false, broken_at: 3, reason: "this entry was edited after it was written" });
  });
  it("detects a deleted entry", () => {
    const rows = chain(4).filter((r) => r.id !== 3);
    expect(verifyChain(rows)).toMatchObject({ ok: false, broken_at: 4 });
  });
});
