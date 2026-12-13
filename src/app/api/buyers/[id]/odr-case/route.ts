import { body, json, route } from "@/lib/api";
import { caseClock, type CaseEvents } from "@/lib/case-clock";
import { one, q } from "@/lib/db";
import { audit, businessToday, getBuyer, HttpError } from "@/lib/repo";
import { OdrCaseBody } from "@/lib/schemas";
import { id } from "@/lib/util";

export const dynamic = "force-dynamic";

type Row = { id: string; events: CaseEvents };

/** The ODR / MSEFC case for this buyer, with its clock (time limits as reported for the 2026 amendment). */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  if (!(await getBuyer(biz.id, params.id))) throw new HttpError(404, "Buyer not found");
  const row = await one<Row>(`SELECT id, events FROM odr_cases WHERE business_id = $1 AND buyer_id = $2 ORDER BY created_at DESC LIMIT 1`, [biz.id, params.id]);
  return json({ case: row, clock: row ? caseClock(row.events, businessToday(biz)) : null });
});

/** Record that the case was filed, or a later event (mediation ended, settled, award, challenge). Fields merge. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const input = await body(req, OdrCaseBody);
  if (!(await getBuyer(biz.id, params.id))) throw new HttpError(404, "Buyer not found");
  const row = await one<Row>(`SELECT id, events FROM odr_cases WHERE business_id = $1 AND buyer_id = $2 ORDER BY created_at DESC LIMIT 1`, [biz.id, params.id]);
  const events = { ...(row?.events ?? {}), ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) } as CaseEvents;
  if (!events.filed_on) throw new HttpError(400, "Give the filing date first (filed_on)");
  if (row) await q(`UPDATE odr_cases SET events = $2, updated_at = now() WHERE id = $1 AND business_id = $3`, [row.id, JSON.stringify(events), biz.id]);
  else await q(`INSERT INTO odr_cases (id,business_id,buyer_id,events) VALUES ($1,$2,$3,$4)`, [id("odr"), biz.id, params.id, JSON.stringify(events)]);
  await audit(biz.id, null, "owner", "odr.case_updated", { buyer_id: params.id, ...input });
  return json({ case: { events }, clock: caseClock(events, businessToday(biz)) });
});
