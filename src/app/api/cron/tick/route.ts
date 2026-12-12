import { timingSafeEqual } from "node:crypto";
import { json, publicRoute, rateLimit } from "@/lib/api";
import { pruneSandboxes, q } from "@/lib/db";
import { verifyGithubOidc } from "@/lib/oidc";
import { audit, businessToday, tickAll, type Business } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function secretOk(token: string): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily autonomous run. Ticks the ladder (reminders, deadline nudges, broken
 * promises, missed instalments) for every business at its own "today", so the
 * agent works without anyone opening the dashboard.
 *
 * Auth: a GitHub Actions OIDC token for this repository's main or release
 * branch (no shared secret), or `CRON_SECRET` if one is set.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "cron", 6);
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Missing bearer token" }, 401);
    let caller = "secret";
    if (!secretOk(token)) {
      const v = await verifyGithubOidc(token).catch(() => ({ ok: false as const, reason: "verification failed" }));
      if (!v.ok) {
        console.warn("cron.tick rejected:", v.reason);
        return json({ error: "Unauthorized" }, 401);
      }
      caller = `github:${v.claims.workflow_ref ?? v.claims.repository}`;
    }
    const businesses = await q<Business>(`SELECT * FROM businesses WHERE sandbox_of IS NULL ORDER BY id`);
    const results = [];
    for (const biz of businesses) {
      const ran = await tickAll(biz);
      const steps = Object.values(ran).reduce((s, r) => s + r.length, 0);
      if (steps) await audit(biz.id, null, "agent", "cron.tick", { caller, steps });
      results.push({ business_id: biz.id, today: businessToday(biz), invoices: Object.keys(ran).length, steps, ran });
    }
    const pruned = await pruneSandboxes(48);
    return json({ ok: true, at: new Date().toISOString(), caller, sandboxes_pruned: pruned, businesses: results });
  },
  { checkOrigin: false },
);
