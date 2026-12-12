import { listActivity } from "@/lib/activity-repo";
import { json, route } from "@/lib/api";
import { getBuyer, HttpError } from "@/lib/repo";
import { ActivityQuery } from "@/lib/schemas";

export const GET = route(async (req, { biz }) => {
  const query = ActivityQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  if (query.buyer && !(await getBuyer(biz.id, query.buyer))) throw new HttpError(404, "Buyer not found");
  const rows = await listActivity(biz.id, { ...query, limit: query.limit + 1 });
  return json({ activity: rows.slice(0, query.limit), more: rows.length > query.limit });
});
