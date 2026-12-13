import { body, json, route } from "@/lib/api";
import { q } from "@/lib/db";
import { audit, businessToday, HttpError } from "@/lib/repo";
import { UdyamDateBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** The supplier's Udyam registration date, used to flag invoices that predate it. */
export const POST = route(async (req, { biz }) => {
  const { registered_on } = await body(req, UdyamDateBody);
  if (registered_on < "2020-07-01" || registered_on > businessToday(biz)) throw new HttpError(400, "Udyam registration opened on 1 July 2020; use a date from then until today");
  await q(`UPDATE businesses SET udyam_registered_on = $2 WHERE id = $1`, [biz.id, registered_on]);
  await audit(biz.id, null, "owner", "business.udyam_date", { registered_on });
  return json({ registered_on });
});
