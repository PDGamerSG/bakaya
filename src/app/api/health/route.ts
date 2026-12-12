import { json, publicRoute } from "@/lib/api";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = publicRoute(async () => {
  const rows = await q<{ n: number }>("SELECT count(*)::int AS n FROM businesses");
  return json({ ok: true, db: rows[0]?.n !== undefined, time: new Date().toISOString() });
});
