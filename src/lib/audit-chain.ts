/**
 * Tamper-evident audit log. Each entry stores the SHA-256 of the previous
 * entry's hash plus its own fields (canonical JSON, sorted keys), per
 * business. Editing or deleting an entry breaks every hash after it.
 * Entries written before chaining was added are reported as unchained.
 */
import { createHash } from "node:crypto";

export type AuditRow = { id: number; business_id: string; invoice_id: string | null; actor: string; action: string; detail: unknown; at: string | null; prev_hash: string | null; hash: string | null };

export function canonical(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

export function entryHash(prev: string | null, e: { business_id: string; invoice_id: string | null; actor: string; action: string; detail: unknown; at: string }): string {
  return createHash("sha256").update([prev ?? "genesis", e.business_id, e.invoice_id ?? "", e.actor, e.action, canonical(e.detail ?? null), e.at].join("|")).digest("hex");
}

export function verifyChain(rows: AuditRow[]): { ok: boolean; checked: number; unchained: number; broken_at: number | null; reason: string | null } {
  let prev: string | null = null;
  let checked = 0;
  let unchained = 0;
  for (const r of [...rows].sort((a, b) => a.id - b.id)) {
    if (!r.hash) {
      unchained++;
      continue;
    }
    if (r.prev_hash !== prev) return { ok: false, checked, unchained, broken_at: r.id, reason: "an entry before this one was removed or changed" };
    const expect = entryHash(prev, { business_id: r.business_id, invoice_id: r.invoice_id, actor: r.actor, action: r.action, detail: r.detail, at: r.at ?? "" });
    if (expect !== r.hash) return { ok: false, checked, unchained, broken_at: r.id, reason: "this entry was edited after it was written" };
    prev = r.hash;
    checked++;
  }
  return { ok: true, checked, unchained, broken_at: null, reason: null };
}
