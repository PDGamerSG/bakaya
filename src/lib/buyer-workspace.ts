import "server-only";
import { buyerProfile, buyerTimeline, paymentSeries, type BuyerHistory, type ProfileCall, type ProfileMessage } from "./buyer-profile";
import { buyerNetworkSignal } from "./cluster-data";
import { q } from "./db";
import { buyerState } from "./gstr1";
import { businessToday, HttpError, type Business, type Buyer } from "./repo";

// One snapshot for the directory. Aggregate each source separately so messages
// and audit events never multiply invoice rows. Only detail needs the timeline.
function profiles(businessId: string, buyerId: string | null) {
  return q<Buyer & Pick<BuyerHistory, "invoices" | "audit"> & { last_contact: string | null }>(
    `WITH scoped AS (
       SELECT id, buyer_id, number, subtotal, gst_amount, total, invoice_date, acceptance_date,
              due_date, status, paid_at, promise_date, payments, dispute, plan
       FROM invoices WHERE business_id = $1 AND ($2::text IS NULL OR buyer_id = $2)
     ), logs AS (
       SELECT i.buyer_id, a.invoice_id, a.action, a.detail,
              to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
       FROM audit_log a JOIN scoped i ON i.id = a.invoice_id
       WHERE a.business_id = $1 AND (
         a.action IN ('promise_to_pay','promise.broken','plan.agreed')
         OR (a.action = 'reply.received' AND a.detail->>'intent' = 'promise_to_pay')
         OR ($2 IS NOT NULL AND (a.action LIKE 'dispute.%'
             OR a.action IN ('letter.drafted','letter.approved','packet.generated','odr.case_updated')))
       )
     ), contacts AS (
       SELECT i.buyer_id, COALESCE(m.sent_on, to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) AS day
       FROM messages m JOIN scoped i ON i.id = m.invoice_id
       WHERE m.business_id = $1 AND COALESCE(m.delivery->>'status','') NOT IN ('failed','skipped')
       UNION ALL
       SELECT i.buyer_id, to_char(COALESCE(c.ended_at,c.created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
       FROM calls c JOIN scoped i ON i.id = c.invoice_id WHERE c.business_id = $1
     )
     SELECT b.*, COALESCE(sales.invoices, '[]') AS invoices, COALESCE(events.audit, '[]') AS audit, recent.last_contact
     FROM buyers b
     LEFT JOIN (SELECT buyer_id, json_agg(i ORDER BY invoice_date DESC, number DESC) AS invoices FROM scoped i GROUP BY buyer_id) sales ON sales.buyer_id = b.id
     LEFT JOIN (SELECT buyer_id, json_agg(l) AS audit FROM logs l GROUP BY buyer_id) events ON events.buyer_id = b.id
     LEFT JOIN (SELECT buyer_id, max(day) AS last_contact FROM contacts GROUP BY buyer_id) recent ON recent.buyer_id = b.id
     WHERE b.business_id = $1 AND ($2 IS NULL OR b.id = $2) ORDER BY b.name`,
    [businessId, buyerId],
  );
}

export async function listBuyerProfiles(biz: Business) {
  const rows = await profiles(biz.id, null);
  const today = businessToday(biz);
  return rows.map(({ invoices, audit, last_contact, ...buyer }) => ({
    ...buyer, ...buyerProfile(buyer, { invoices, audit, last_contact }, today).profile,
  }));
}

export async function buyerOverview(biz: Business, id: string) {
  const [row] = await profiles(biz.id, id);
  if (!row) throw new HttpError(404, "Buyer not found");
  const { invoices: sales, audit, last_contact, ...buyer } = row;
  const today = businessToday(biz);
  const params = [biz.id, id];
  const [messages, calls, network_signal] = await Promise.all([
    q<ProfileMessage>(
      `SELECT m.invoice_id, m.direction, m.stage, m.delivery->>'status' AS delivery,
              COALESCE(m.sent_on, to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) ||
              to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', '"T"HH24:MI:SS.MS') AS at
       FROM messages m JOIN invoices i ON i.id = m.invoice_id
       WHERE m.business_id = $1 AND i.business_id = $1 AND i.buyer_id = $2`, params),
    q<ProfileCall>(
      `SELECT c.invoice_id, c.outcome, to_char(COALESCE(c.ended_at,c.created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at
       FROM calls c JOIN invoices i ON i.id = c.invoice_id
       WHERE c.business_id = $1 AND i.business_id = $1 AND i.buyer_id = $2`, params),
    buyerNetworkSignal(biz.id, buyer.gstin, today),
  ]);
  const { profile, invoices } = buyerProfile(buyer, { invoices: sales, audit, last_contact }, today);
  return {
    buyer: { ...buyer, state: buyerState(buyer.gstin, buyer.address) },
    profile: { ...profile, network_signal, series: paymentSeries(invoices, today) },
    invoices,
    timeline: buyerTimeline({ invoices: sales, audit, messages, calls }),
  };
}

export type BuyerOverview = Awaited<ReturnType<typeof buyerOverview>>;
export type BuyerRow = Awaited<ReturnType<typeof listBuyerProfiles>>[number];
