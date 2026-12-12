import { json, publicRoute } from "@/lib/api";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness for the platform health check: always 200 while the process runs,
 * so a slow or unreachable database never blocks a deploy. `db` reports
 * whether the database answered within 3 seconds; error details are logged, not returned.
 */
export const GET = publicRoute(async () => {
  let db = false;
  try {
    await Promise.race([q("SELECT 1"), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000))]);
    db = true;
  } catch (e) {
    // Details stay in server logs; the public response only says up or down.
    console.error("[health] database check failed:", e);
  }
  return json({ ok: true, db, time: new Date().toISOString() });
});
