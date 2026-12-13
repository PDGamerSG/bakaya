import "server-only";
import { one, q } from "./db";
import { daysBetween, settlement } from "./legal";
import { offerOpen } from "./offer-rules";
import { applyPaymentEvent, signPayload, verifySignature, type PaymentEvent } from "./payments";
import { portalCsv, promiseInRange, validAdvice, type Remittance } from "./portal-rules";
import { audit, businessToday, HttpError, recordPromise, type Business, type Buyer, type Invoice } from "./repo";
import { appUrl, id, inr, token } from "./util";

/**
 * Buyer portal: one private link per buyer showing every open invoice from
 * this supplier, with balances, statutory interest, offers and disputes, and a
 * way to pay several invoices at once. The token is the capability; it shows
 * only this buyer's invoices with this supplier.
 */
export async function portalLink(biz: Business, buyerId: string) {
  const buyer = await one<Buyer & { portal_token: string | null }>(`SELECT * FROM buyers WHERE business_id = $1 AND id = $2`, [biz.id, buyerId]);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  let tok = buyer.portal_token;
  if (!tok) {
    tok = token();
    await q(`UPDATE buyers SET portal_token = $3 WHERE business_id = $1 AND id = $2`, [biz.id, buyerId, tok]);
    await audit(biz.id, null, "owner", "portal.link_created", { buyer_id: buyerId });
  }
  return { url: `${appUrl()}/portal/${tok}`, api: `/api/portal/${tok}`, token: tok };
}

/** Rotates the link (for example after it was forwarded to the wrong person). */
export async function rotatePortalLink(biz: Business, buyerId: string) {
  await q(`UPDATE buyers SET portal_token = NULL WHERE business_id = $1 AND id = $2`, [biz.id, buyerId]);
  await audit(biz.id, null, "owner", "portal.link_rotated", { buyer_id: buyerId });
  return portalLink(biz, buyerId);
}

async function load(tok: string, includePaid = false) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(tok)) throw new HttpError(404, "Not found");
  const buyer = await one<Buyer & { business_id: string }>(`SELECT * FROM buyers WHERE portal_token = $1`, [tok]);
  if (!buyer) throw new HttpError(404, "Not found");
  const biz = (await one<Business>(`SELECT * FROM businesses WHERE id = $1`, [buyer.business_id]))!;
  const today = businessToday(biz);
  const invs = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status <> 'stopped' AND ($3::boolean OR status <> 'paid') ORDER BY due_date, number`, [biz.id, buyer.id, includePaid]);
  return { buyer, biz, today, invs };
}

export async function portalView(tok: string) {
  const { buyer, biz, today, invs } = await load(tok);
  const rows = invs.map((i) => {
    const { cash_received: cash, credited, remaining_principal: balance, interest_so_far } = settlement(i, today);
    const late = Math.max(0, daysBetween(i.due_date, today));
    const offer = i.offer && offerOpen(i.offer, today, balance) ? { amount: i.offer.amount, pay_by: i.offer.pay_by, interest_waived: i.offer.interest_waived } : null;
    return {
      id: i.id,
      number: i.number,
      promise_date: i.status === "promised" ? i.promise_date : null,
      invoice_date: i.invoice_date,
      due_date: i.due_date,
      total: i.total,
      paid: cash,
      credited,
      balance,
      days_late: late,
      interest_so_far,
      status: i.status,
      offer,
      dispute: i.dispute ? { status: i.dispute.status, category: i.dispute.category } : null,
      pay_token: i.pay_token,
      invoice_copy: `/api/pay/${i.pay_token}/invoice`,
    };
  });
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    supplier: { name: biz.name, city: biz.city, gstin: biz.gstin, udyam_no: biz.udyam_no, upi_id: biz.upi_id },
    buyer: { name: buyer.name, language: buyer.language },
    as_of: today,
    totals: { balance: r2(rows.reduce((s, r) => s + r.balance, 0)), overdue: r2(rows.filter((r) => r.days_late > 0).reduce((s, r) => s + r.balance, 0)), interest_so_far: r2(rows.reduce((s, r) => s + r.interest_so_far, 0)), invoices: rows.length },
    invoices: rows,
    whatsapp_opted_in: Boolean(buyer.whatsapp_opt_in_at),
    note: "Interest under MSMED Act s.16 applies to amounts paid after the due date. Disputed invoices are on hold until the supplier responds.",
    mode: "test",
  };
}

/** Test-mode payment of several invoices in full, each through the signed payment path. */
export async function portalPay(tok: string, numbers: string[] | null) {
  const { buyer, biz, today, invs } = await load(tok);
  const chosen = invs.filter((i) => i.status !== "disputed" && (!numbers || numbers.includes(i.number)));
  if (!chosen.length) throw new HttpError(400, "No payable invoices selected (disputed invoices are on hold)");
  const paid: { number: string; amount: number; reference: string }[] = [];
  for (const i of chosen) {
    const { remaining_principal: balance } = settlement(i, today);
    if (balance <= 0) continue;
    const ev: PaymentEvent = { event: "payment_link.paid", pay_token: i.pay_token, amount: balance, mode: "test", reference: `test_${Date.now().toString(36)}_${paid.length}` };
    const raw = JSON.stringify(ev);
    if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
    await applyPaymentEvent(ev);
    paid.push({ number: i.number, amount: balance, reference: ev.reference });
  }
  await audit(biz.id, null, "buyer", "portal.paid", { buyer_id: buyer.id, invoices: paid.length, amount: paid.reduce((s, p) => s + p.amount, 0) });
  return { ok: true, paid, total: Math.round(paid.reduce((s, p) => s + p.amount, 0) * 100) / 100, mode: "test" };
}

export async function portalPromise(tok: string, invoiceIds: string[], date: string) {
  const { biz, buyer, invs, today } = await load(tok);
  const chosen = invs.filter((i) => invoiceIds.includes(i.id));
  if (chosen.length !== invoiceIds.length) throw new HttpError(404, "Invoice not found");
  if (!promiseInRange(date, today)) throw new HttpError(400, "Choose today or a date within the next 60 days");
  if (chosen.some((i) => i.status === "disputed" || settlement(i, today).remaining_principal <= 0)) {
    throw new HttpError(400, "Choose open invoices that are not on hold");
  }
  if (!await recordPromise(biz.id, buyer.id, invoiceIds, date)) throw new HttpError(409, "The invoices changed. Refresh and try again.");
  for (const i of chosen) {
    await audit(biz.id, i.id, "buyer", "promise_to_pay", { date, via: "portal" });
  }
  return { ok: true, invoice_ids: invoiceIds, date };
}

export async function portalRemittance(tok: string, invoiceId: string, advice: Remittance) {
  const { biz, buyer, invs, today } = await load(tok);
  const inv = invs.find((i) => i.id === invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const { remaining_principal, interest_so_far } = settlement(inv, today);
  if (!validAdvice(advice, today, remaining_principal, interest_so_far)) {
    throw new HttpError(400, "Check the payment date and amount against the balance and interest");
  }

  // Keep advice and its inbox message together. Neither is a payment event.
  const messageId = id("msg");
  const message = `Buyer says paid: UTR ${advice.reference}, ₹${inr(advice.amount)}, ${advice.date}. Check the bank before recording payment.`;
  const saved = await one(
    `WITH reported AS (
       UPDATE invoices SET remittances = remittances || $4::jsonb
       WHERE business_id = $1 AND buyer_id = $2 AND id = $3 AND status NOT IN ('paid','stopped')
         AND payments = $5::jsonb
         AND NOT EXISTS (SELECT FROM jsonb_array_elements(remittances) AS r WHERE lower(r->>'reference') = lower($6))
       RETURNING business_id, id
     )
     INSERT INTO messages (business_id,invoice_id,id,direction,channel,language,body,sent_on)
       SELECT business_id,id,$7,'in','portal','en-IN',$8,$9 FROM reported RETURNING id`,
    [biz.id, buyer.id, inv.id, JSON.stringify([advice]), JSON.stringify(inv.payments), advice.reference, messageId, message, today],
  );
  if (!saved) throw new HttpError(409, "This reference was already reported or the invoice changed");
  await audit(biz.id, inv.id, "buyer", "payment.claimed_by_buyer", { ...advice, via: "portal", needs_owner_check: true });
  await audit(biz.id, inv.id, "buyer", "reply.received", { message_id: messageId, channel: "portal", intent: "already_paid", owner_followup: true });
  return { ok: true, invoice_id: inv.id, needs_owner_check: true };
}

export async function portalExport(tok: string) {
  const { invs, today } = await load(tok, true);
  return portalCsv(invs, today);
}
