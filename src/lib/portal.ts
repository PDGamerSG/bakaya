import "server-only";
import { one, q } from "./db";
import { addDays, daysBetween, invoiceInterest, splitPayments } from "./legal";
import { offerOpen, type Offer } from "./offer-rules";
import { applyPaymentEvent, signPayload, verifySignature, type PaymentEvent } from "./payments";
import { audit, HttpError, type Business, type Buyer, type Invoice } from "./repo";
import { appUrl, todayIso, token } from "./util";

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

async function load(tok: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(tok)) throw new HttpError(404, "Not found");
  const buyer = await one<Buyer & { business_id: string }>(`SELECT * FROM buyers WHERE portal_token = $1`, [tok]);
  if (!buyer) throw new HttpError(404, "Not found");
  const biz = (await one<Business>(`SELECT * FROM businesses WHERE id = $1`, [buyer.business_id]))!;
  const today = addDays(todayIso(), Number(biz.clock_offset_days || 0));
  const invs = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status NOT IN ('paid','stopped') ORDER BY due_date`, [biz.id, buyer.id]);
  return { buyer, biz, today, invs };
}

export async function portalView(tok: string) {
  const { buyer, biz, today, invs } = await load(tok);
  const rows = invs.map((i) => {
    const { cash, credited } = splitPayments(i.payments);
    const balance = Math.max(0, Math.round((i.total - cash - credited) * 100) / 100);
    const late = Math.max(0, daysBetween(i.due_date, today));
    const interest = late > 0 ? invoiceInterest(i, today).interest : 0;
    const offer = i.offer && offerOpen(i.offer as Offer, today) ? { amount: (i.offer as Offer).amount, pay_by: (i.offer as Offer).pay_by, interest_waived: (i.offer as Offer).interest_waived } : null;
    return {
      number: i.number,
      invoice_date: i.invoice_date,
      due_date: i.due_date,
      total: i.total,
      paid: cash,
      credited,
      balance,
      days_late: late,
      interest_so_far: interest,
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
    buyer: { name: buyer.name },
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
  const { buyer, biz, invs } = await load(tok);
  const chosen = invs.filter((i) => i.status !== "disputed" && (!numbers || numbers.includes(i.number)));
  if (!chosen.length) throw new HttpError(400, "No payable invoices selected (disputed invoices are on hold)");
  const paid: { number: string; amount: number; reference: string }[] = [];
  for (const i of chosen) {
    const { cash, credited } = splitPayments(i.payments);
    const balance = Math.round((i.total - cash - credited) * 100) / 100;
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
