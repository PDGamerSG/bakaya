import { body, json, rateLimit, route } from "@/lib/api";
import { openDispute, resolveDispute } from "@/lib/disputes";
import { HttpError, invoiceDetail } from "@/lib/repo";
import { OwnerDisputeBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * Owner records a dispute the buyer raised offline, or decides an open one:
 * resume the ladder, issue a credit note, escalate to ODR, or mark it withdrawn.
 */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "dispute", 30);
  const input = await body(req, OwnerDisputeBody);
  if (input.action === "open") {
    const out = await openDispute(biz, params.id, { reason: input.reason, category: input.category, channel: "owner" });
    if (!out.opened) throw new HttpError(409, out.reason === "already paid" ? "This invoice is already paid" : "A dispute is already open");
  } else {
    await resolveDispute(biz, params.id, input.action === "credit_note" ? { action: "credit_note", amount: input.amount, note: input.note } : { action: input.action, note: input.note });
  }
  return json(await invoiceDetail(biz, params.id));
});
