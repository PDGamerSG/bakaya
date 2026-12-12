import { json, route } from "@/lib/api";
import { verifyChain, type AuditRow } from "@/lib/audit-chain";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Re-computes this business's audit hash chain and reports where, if anywhere, it breaks. */
export const GET = route(async (_req, { biz }) => {
  const rows = await q<AuditRow>(`SELECT id, business_id, invoice_id, actor, action, detail, at, prev_hash, hash FROM audit_log WHERE business_id = $1 ORDER BY id`, [biz.id]);
  return json(verifyChain(rows));
});
