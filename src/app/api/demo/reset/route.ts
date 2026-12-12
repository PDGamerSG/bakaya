import { json, rateLimit, route } from "@/lib/api";
import { resetDemo } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Restore the seeded demo data for every demo account. */
export const POST = route(async (req) => {
  rateLimit(req, "reset", 5);
  await resetDemo();
  return json({ ok: true });
});
