import { body, json, publicRoute, rateLimit } from "@/lib/api";
import type { Mandate } from "@/lib/autopay";
import { one, q } from "@/lib/db";
import { audit, HttpError } from "@/lib/repo";
import { MandateBody } from "@/lib/schemas";
import { token as newId } from "@/lib/util";

export const dynamic = "force-dynamic";

/** Buyer sets up (or cancels) UPI AutoPay for an agreed instalment plan. Test mode: no bank mandate is created. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "mandate", 10);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) throw new HttpError(404, "Not found");
  const { action } = await body(req, MandateBody);
  const inv = await one<{ id: string; business_id: string; plan: unknown[] | null; mandate: Mandate | null; status: string }>(
    `SELECT id, business_id, plan, mandate, status FROM invoices WHERE pay_token = $1`, [params.token]);
  if (!inv) throw new HttpError(404, "Not found");
  if (action === "create") {
    if (!inv.plan?.length || inv.status === "paid") throw new HttpError(409, "AutoPay is only for an agreed instalment plan that is still open");
    if (inv.mandate?.status === "active") return json({ status: "active" });
    const mandate: Mandate = { status: "active", id: `test_mandate_${newId().slice(0, 12)}`, created_at: new Date().toISOString(), notified: [] };
    await q(`UPDATE invoices SET mandate = $2 WHERE id = $1`, [inv.id, JSON.stringify(mandate)]);
    await audit(inv.business_id, inv.id, "buyer", "mandate.created", { mode: "test", id: mandate.id });
    return json({ status: "active" }, 201);
  }
  if (inv.mandate?.status !== "active") return json({ status: inv.mandate?.status ?? "none" });
  await q(`UPDATE invoices SET mandate = $2 WHERE id = $1`, [inv.id, JSON.stringify({ ...inv.mandate, status: "revoked", revoked_at: new Date().toISOString() })]);
  await audit(inv.business_id, inv.id, "buyer", "mandate.revoked", { id: inv.mandate.id });
  return json({ status: "revoked" });
});
