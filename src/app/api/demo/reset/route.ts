import { json, rateLimit, route } from "@/lib/api";
import { resetDemo } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Restore this business (or this visitor's sandbox) to its seeded demo state. Other businesses are untouched. */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "reset", 5);
  await resetDemo(biz.id);
  return json({ ok: true });
});
