import { z } from "zod";
import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { one, q } from "@/lib/db";
import { audit, HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/**
 * Buyer opts in (or out) of WhatsApp payment reminders from the supplier
 * named on the invoice page. Meta requires a clear opt-in that names the
 * business; this records when and how it was given.
 */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "opt-in", 10);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) throw new HttpError(404, "Not found");
  const { consent } = await body(req, z.object({ consent: z.boolean() }));
  const inv = await one<{ id: string; business_id: string; buyer_id: string; supplier: string }>(
    `SELECT i.id, i.business_id, i.buyer_id, b.name AS supplier FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE i.pay_token = $1`,
    [params.token],
  );
  if (!inv) throw new HttpError(404, "Not found");
  await q(`UPDATE buyers SET whatsapp_opt_in_at = $3, whatsapp_opt_in_source = $4 WHERE id = $1 AND business_id = $2`, [
    inv.buyer_id,
    inv.business_id,
    consent ? new Date().toISOString() : null,
    consent ? `pay page: "Send me payment reminders from ${inv.supplier} on WhatsApp"` : "withdrawn on pay page",
  ]);
  await audit(inv.business_id, inv.id, "buyer", consent ? "whatsapp.opt_in" : "whatsapp.opt_out", { source: "pay page" });
  return json({ ok: true, consent, supplier: inv.supplier });
});
