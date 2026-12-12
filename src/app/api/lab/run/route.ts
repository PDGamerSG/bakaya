import { json, publicRoute, rateLimit } from "@/lib/api";
import { runLab, SCENARIOS } from "@/lib/guard-lab";
import { body } from "@/lib/api";
import { LabRunBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** The list of attack scenarios (public). */
export const GET = publicRoute(async () => json({ scenarios: SCENARIOS.map(({ id, title, attack }) => ({ id, title, attack })) }), { checkOrigin: false });

/** Run one or all scenarios in throwaway sandboxes. Public, rate-limited. */
export const POST = publicRoute(async (req) => {
  rateLimit(req, "lab", 12);
  const input = await body(req, LabRunBody);
  return json({ results: await runLab(input.ids ?? null), at: new Date().toISOString() });
});
