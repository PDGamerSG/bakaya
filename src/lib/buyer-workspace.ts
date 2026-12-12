import "server-only";
import { buyerProfile, buyerTimeline, paymentSeries, type ProfileAudit, type ProfileCall, type ProfileInvoice, type ProfileMessage } from "./buyer-profile";
import { buyerNetworkSignal } from "./cluster-data";
import { q } from "./db";
import { buyerState } from "./gstr1";
import { businessToday, getBuyer, HttpError, listBuyers, type Business } from "./repo";

// Fetch one batch per record type, even for the full directory. Keep the
// business date on messages sent with the demo clock advanced.
async function histories(businessId: string, buyerId: string | null) {
  const params = [businessId, buyerId];
  const scope = "i.business_id = $1 AND ($2::text IS NULL OR i.buyer_id = $2)";
  const [invoices, audit, messages, calls] = await Promise.all([
    q<ProfileInvoice>(
      `SELECT i.id, i.buyer_id, i.number, i.subtotal, i.gst_amount, i.total, i.invoice_date, i.acceptance_date,
              i.due_date, i.status, i.paid_at, i.promise_date, i.payments, i.dispute, i.plan
       FROM invoices i WHERE ${scope} ORDER BY i.invoice_date DESC, i.number DESC`, params),
    q<ProfileAudit>(
      `SELECT a.invoice_id, a.action, a.detail, to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
       FROM audit_log a JOIN invoices i ON i.id = a.invoice_id
       WHERE a.business_id = $1 AND ${scope}
         AND (a.action IN ('promise_to_pay','promise.broken','plan.agreed') OR a.action LIKE 'dispute.%'
              OR (a.action = 'reply.received' AND a.detail->>'intent' = 'promise_to_pay'))
       ORDER BY a.id`, params),
    q<ProfileMessage>(
      `SELECT m.invoice_id, m.direction, m.stage, m.delivery->>'status' AS delivery,
              COALESCE(m.sent_on, to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) ||
              to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', '"T"HH24:MI:SS.MS') AS at
       FROM messages m JOIN invoices i ON i.id = m.invoice_id
       WHERE m.business_id = $1 AND ${scope}`, params),
    q<ProfileCall>(
      `SELECT c.invoice_id, c.outcome, to_char(COALESCE(c.ended_at,c.created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
       FROM calls c JOIN invoices i ON i.id = c.invoice_id
       WHERE c.business_id = $1 AND ${scope}`, params),
  ]);
  const byBuyer = Map.groupBy(invoices, (i) => i.buyer_id);
  const invoiceBuyer = new Map(invoices.map((i) => [i.id, i.buyer_id]));
  const owner = (e: { invoice_id: string }) => invoiceBuyer.get(e.invoice_id);
  const logs = Map.groupBy(audit, owner);
  const texts = Map.groupBy(messages, owner);
  const phone = Map.groupBy(calls, owner);
  return (id: string) => ({
    invoices: byBuyer.get(id) ?? [], audit: logs.get(id) ?? [], messages: texts.get(id) ?? [], calls: phone.get(id) ?? [],
  });
}

export async function listBuyerProfiles(biz: Business) {
  const [buyers, history] = await Promise.all([listBuyers(biz.id), histories(biz.id, null)]);
  const today = businessToday(biz);
  return buyers.map((buyer) => ({ ...buyer, ...buyerProfile(buyer, history(buyer.id), today).profile }));
}

export async function buyerOverview(biz: Business, id: string) {
  const buyer = await getBuyer(biz.id, id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const [lookup, network_signal] = await Promise.all([histories(biz.id, id), buyerNetworkSignal(biz.id, buyer.gstin, today)]);
  const history = lookup(id);
  const { profile, invoices } = buyerProfile(buyer, history, today);
  return {
    buyer: { ...buyer, state: buyerState(buyer.gstin, buyer.address) },
    profile: { ...profile, network_signal, series: paymentSeries(invoices, today) },
    invoices,
    timeline: buyerTimeline(history),
  };
}

export type BuyerOverview = Awaited<ReturnType<typeof buyerOverview>>;
export type BuyerRow = Awaited<ReturnType<typeof listBuyerProfiles>>[number];
