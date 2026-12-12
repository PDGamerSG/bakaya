import "server-only";
import { one, q } from "./db";
import { guessCategory, type DisputeCategory } from "./dispute-rules";
import { audit, businessToday, getInvoice, HttpError, recordPayment, type Business, type Dispute } from "./repo";

/**
 * Opens a dispute: the invoice moves to `disputed` and the ladder pauses until
 * the owner resolves it. Interest under s.16 keeps running by law; a credit
 * note later corrects the principal from the due date.
 */
export async function openDispute(biz: Business, invoiceId: string, input: { reason: string | null; category?: DisputeCategory; channel: string }) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") return { opened: false as const, reason: "already paid" };
  if (inv.status === "disputed" && inv.dispute?.status === "open") return { opened: false as const, reason: "already disputed" };
  const dispute: Dispute = {
    status: "open",
    category: input.category ?? guessCategory(input.reason),
    reason: input.reason?.slice(0, 1000) ?? null,
    channel: input.channel,
    raised_on: businessToday(biz),
  };
  await q(`UPDATE invoices SET status = 'disputed', dispute = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, JSON.stringify(dispute)]);
  await audit(biz.id, inv.id, "buyer", "dispute.opened", { category: dispute.category, channel: input.channel });
  return { opened: true as const, dispute };
}

/**
 * Owner's decision on an open dispute.
 * - resume: the claim does not hold; the ladder picks up where it paused.
 * - credit_note: part of the claim holds; the principal drops by `amount`
 *   from the due date (no interest on it), then the ladder resumes on the rest.
 * - escalate: no agreement; the ODR filing step becomes ready, since
 *   conciliation is where the MSMED Act sends disputed dues.
 * - withdrawn: the buyer took the dispute back.
 */
export async function resolveDispute(biz: Business, invoiceId: string, input: { action: "resume" | "credit_note" | "escalate" | "withdrawn"; amount?: number | null; note?: string | null }) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status !== "disputed") throw new HttpError(409, "This invoice has no open dispute");
  const today = businessToday(biz);
  const base: Dispute = inv.dispute ?? { status: "open", category: "other", reason: null, channel: "unknown", raised_on: today };
  if (input.action === "escalate") {
    const resolved: Dispute = { ...base, resolution: "escalated", resolved_on: today, note: input.note ?? null };
    await q(`UPDATE invoices SET dispute = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, JSON.stringify(resolved)]);
    await q(`UPDATE ladder_steps SET status = 'ready' WHERE invoice_id = $1 AND business_id = $2 AND stage = 'odr_packet' AND status IN ('pending','skipped')`, [inv.id, biz.id]);
    await audit(biz.id, inv.id, "owner", "dispute.escalated", { note: input.note ?? null });
    return { status: "disputed", dispute: resolved };
  }
  let credit: number | undefined;
  if (input.action === "credit_note") {
    if (!input.amount || input.amount <= 0) throw new HttpError(400, "A credit note needs a positive amount");
    const paid = (inv.payments ?? []).reduce((s, p) => s + p.amount, 0);
    const balance = Math.round((inv.total - paid) * 100) / 100;
    if (input.amount > balance + 0.5) throw new HttpError(400, `The credit note is more than the balance of ₹${balance}`);
    credit = Math.round(input.amount * 100) / 100;
    // Dated on the due date so the credited part never accrues s.16 interest.
    await recordPayment(biz.id, inv.id, credit, "owner", inv.due_date, "credit_note", input.note ?? undefined);
  }
  const resolved: Dispute = { ...base, status: "resolved", resolution: input.action === "credit_note" ? "credit_note" : input.action === "withdrawn" ? "withdrawn" : "resumed", resolved_on: today, note: input.note ?? null, ...(credit ? { credit_amount: credit } : {}) };
  const after = await one<{ status: string }>(`SELECT status FROM invoices WHERE id = $1 AND business_id = $2`, [inv.id, biz.id]);
  const status = after?.status === "paid" ? "paid" : inv.promise_date && inv.promise_date >= today ? "promised" : "unpaid";
  await q(`UPDATE invoices SET status = $3, dispute = $4 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, status, JSON.stringify(resolved)]);
  await audit(biz.id, inv.id, "owner", `dispute.${resolved.resolution}`, { credit_amount: credit ?? null, note: input.note ?? null });
  return { status, dispute: resolved };
}

/** Buyer raises a dispute from the pay page; the token is the capability. */
export async function openDisputeByToken(token: string, input: { category: DisputeCategory; reason: string }) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new HttpError(404, "Not found");
  const row = await one<{ id: string; business_id: string }>(`SELECT id, business_id FROM invoices WHERE pay_token = $1`, [token]);
  if (!row) throw new HttpError(404, "Not found");
  const biz = await one<Business>(`SELECT * FROM businesses WHERE id = $1`, [row.business_id]);
  const out = await openDispute(biz!, row.id, { reason: input.reason, category: input.category, channel: "pay_page" });
  if (!out.opened && out.reason === "already paid") throw new HttpError(409, "This invoice is already paid");
  if (!out.opened) throw new HttpError(409, "A dispute is already open on this invoice");
  return { ok: true, category: out.dispute.category, raised_on: out.dispute.raised_on };
}
