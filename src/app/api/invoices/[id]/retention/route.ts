import { body, json, rateLimit, route } from "@/lib/api";
import { invoiceDetail } from "@/lib/repo";
import { holdRetention } from "@/lib/retention";
import { RetentionBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * Record retention money held by the buyer until a release date. The held share
 * moves to its own release invoice, so neither part is chased before it is due.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "retention", 20);
  const input = await body(req, RetentionBody);
  const out = await holdRetention(biz, params.id, input);
  return json({ ...out, detail: await invoiceDetail(biz, params.id) }, 201);
});
