import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { q } from "@/lib/db";
import { audit, businessToday, tickAll } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Demo clock. Moves "today" for this business forward (or resets it), then runs
 * every ladder step that has come due. Shown on screen as simulated time.
 */
export const POST = route(async (req, { biz }) => {
  const input = await body(req, z.object({ advance_days: z.number().int().min(-365).max(365).optional(), reset: z.boolean().optional() }));
  const offset = input.reset ? 0 : Number(biz.clock_offset_days) + (input.advance_days ?? 0);
  await q(`UPDATE businesses SET clock_offset_days = $2 WHERE id = $1`, [biz.id, offset]);
  const updated = { ...biz, clock_offset_days: offset };
  await audit(biz.id, null, "owner", "clock.moved", { offset_days: offset, today: businessToday(updated) });
  const ran = await tickAll(updated);
  return json({ today: businessToday(updated), clock_offset_days: offset, ran });
});
