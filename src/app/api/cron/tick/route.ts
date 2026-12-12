import { json, publicRoute, rateLimit } from "@/lib/api";
import { pruneSandboxes, q } from "@/lib/db";
import { machineCaller } from "@/lib/cron-auth";
import { audit, businessToday, tickAll, type Business } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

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
    const caller = await machineCaller(req, "cron.tick");
    if (!caller) return json({ error: "Unauthorized" }, 401);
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
