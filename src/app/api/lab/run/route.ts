import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { runLab, SCENARIOS } from "@/lib/guard-lab";
import { LabRunBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** The list of attack scenarios (public). */
export const GET = publicRoute(async () => json({ scenarios: SCENARIOS.map(({ id, title, attack }) => ({ id, title, attack })) }), { checkOrigin: false });

/** Run one or all scenarios in throwaway sandboxes. Public, rate-limited. */
export const POST = publicRoute(async (req) => {
  rateLimit(req, "lab", 12);
  const input = await body(req, LabRunBody);
  if (req.headers.get("accept") === "application/x-ndjson") {
    const encoder = new TextEncoder();
    let cancelled = false;
    const stream = new ReadableStream({
      async start(controller) {
        try {
          await runLab(input.ids ?? null, (result) => {
            if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(result) + "\n"));
          });
          if (!cancelled) controller.close();
        } catch (error) {
          if (!cancelled) controller.error(error);
        }
      },
      // Disconnecting a viewer must not interrupt sandbox cleanup.
      cancel() { cancelled = true; },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform" } });
  }
  return json({ results: await runLab(input.ids ?? null), at: new Date().toISOString() });
});
