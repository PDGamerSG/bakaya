import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { setSession } from "@/lib/auth";
import { createSandbox, sandboxCount } from "@/lib/db";
import { HttpError } from "@/lib/repo";
import { DemoStartBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

const MAX_SANDBOXES = Number(process.env.MAX_SANDBOXES ?? 500);

/**
 * One-click demo for a signed-out visitor (a judge): creates a private copy of
 * a demo business and signs the visitor into it. Nobody else's clicks, clock
 * moves or resets touch it. Sandboxes are dropped after 48 hours.
 */
export const POST = publicRoute(async (req) => {
  rateLimit(req, "demo-start", 5);
  const input = await body(req, DemoStartBody);
  if ((await sandboxCount()) >= MAX_SANDBOXES) throw new HttpError(503, "The demo is busy. Please use a shared demo account for now.");
  const businessId = await createSandbox(input.template);
  await setSession(businessId);
  return json({ ok: true, business_id: businessId, template: input.template, sandbox: true, expires_after_hours: 48 }, 201);
});
