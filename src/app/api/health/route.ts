import { json, publicRoute } from "@/lib/api";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness for the platform health check: always 200 while the process runs,
 * so a slow or unreachable database never blocks a deploy. `db` reports
 * whether the database answered within 3 seconds.
 */
export const GET = publicRoute(async () => {
  let db = false;
  let dbError: string | null = null;
  try {
    await Promise.race([q("SELECT 1"), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000))]);
    db = true;
  } catch (e) {
    dbError = e instanceof Error ? (e as { code?: string }).code ?? e.message.slice(0, 80) : "unknown";
  }
  return json({ ok: true, db, db_error: dbError, time: new Date().toISOString() });
});
