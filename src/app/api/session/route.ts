import { z } from "zod";
import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { clearSession, currentBusiness, DEMO_BUSINESSES, setSession } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Current session + the demo accounts a visitor can enter as. */
export const GET = publicRoute(async () => {
  const biz = await currentBusiness();
  const demos = await q<{ id: string; name: string; owner_name: string; city: string; language: string }>(
    `SELECT id, name, owner_name, city, language FROM businesses WHERE id = ANY($1::text[]) ORDER BY id DESC`,
    [DEMO_BUSINESSES],
  );
  return json({ business: biz, demo_accounts: demos });
});

export const POST = publicRoute(async (req) => {
  rateLimit(req, "session", 20);
  const { business_id } = await body(req, z.object({ business_id: z.enum(DEMO_BUSINESSES as [string, ...string[]]) }));
  await setSession(business_id);
  return json({ ok: true, business_id });
});

export const DELETE = publicRoute(async () => {
  await clearSession();
  return json({ ok: true });
});
