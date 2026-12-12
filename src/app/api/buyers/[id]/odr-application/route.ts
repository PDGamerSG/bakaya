import { json, rateLimit, route } from "@/lib/api";
import { buildOdrApplication } from "@/lib/odr";

export const dynamic = "force-dynamic";

/**
 * One ODR application for every overdue unpaid invoice to this buyer, laid out
 * as items a–h of the ODR Scheme Guidelines §12.1.4. Nothing is submitted.
 */
export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "odr", 30);
  return json(await buildOdrApplication(biz, params.id));
});
