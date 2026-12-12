import "server-only";
import { activityFilter, activityLine, type ActivityFilter, type AuditRow } from "./activity";
import { one, q } from "./db";
import { mergeThread, type Call, type Conversation, type Message, type Thread } from "./thread";

type Query = { kind?: ActivityFilter; buyer?: string; since?: string; limit?: number; offset?: number; afterId?: number; thread?: boolean };

// Page the audit log first. A message is stored before its audit entry, sometimes
// several seconds earlier during classification or delivery. Match direction and
// stage too, so an automatic answer cannot stand in for the buyer's own words.
async function events(businessId: string, options: Query) {
  const filter = options.kind ? activityFilter(options.kind) : null;
  const rows = await q<AuditRow>(`
    WITH page AS (
      SELECT a.id, a.action, a.detail, COALESCE(a.at::timestamptz, a.created_at) AS at,
             b.id AS buyer_id, b.name AS buyer_name,
             i.id AS invoice_id, i.number AS invoice_number, i.total AS invoice_total
      FROM audit_log a
      LEFT JOIN invoices i ON i.business_id = $1 AND i.id = a.invoice_id
      LEFT JOIN buyers b ON b.business_id = $1 AND b.id = COALESCE(i.buyer_id, a.detail->>'buyer_id', a.detail->>'buyerId')
      WHERE a.business_id = $1 AND ($2::text IS NULL OR b.id = $2)
        AND ($3::timestamptz IS NULL OR COALESCE(a.at::timestamptz, a.created_at) > $3)
        AND a.id > $4
        AND (NOT $5::boolean OR a.action IN ('reply.received','invoice.paid','invoice.part_paid','settlement.accepted'))
        AND ($8::text[] IS NULL OR a.action = ANY($8)
          OR (a.action = 'step.ready' AND a.detail->>'stage' = ANY($9::text[]))
          OR (a.action = 'reply.received' AND a.detail->>'intent' = ANY($10::text[])))
      ORDER BY at DESC, a.id DESC LIMIT $6 OFFSET $7
    )
    SELECT p.*, m.id AS message_id, m.body, m.language, m.delivery->>'combined' AS combined
    FROM page p
    LEFT JOIN LATERAL (
      SELECT id, body, language, delivery FROM messages
      WHERE business_id = $1 AND invoice_id = p.invoice_id
        AND CASE WHEN p.detail->>'message_id' IS NOT NULL THEN id = p.detail->>'message_id'
          ELSE created_at BETWEEN p.at - interval '5 minutes' AND p.at + interval '1 millisecond' END
        AND CASE
          WHEN p.action IN ('reply.received','whatsapp.media_received') THEN direction = 'in'
          WHEN p.action = 'reminder.sent' THEN direction = 'out' AND stage = p.detail->>'stage'
          WHEN p.action = 'reminder.deadline' THEN direction = 'out' AND stage LIKE 'deadline:%'
          WHEN p.action = 'document.sent' THEN direction = 'out' AND stage = 'document'
          WHEN p.action = 'call.pay_link_sent' THEN direction = 'out' AND stage = 'call_pay_link'
          WHEN p.action = 'settlement.offered' THEN direction = 'out' AND stage = 'settlement_offer'
          WHEN p.action = 'message.sent' THEN direction = 'out'
          ELSE false END
      ORDER BY created_at DESC, id DESC LIMIT 1
    ) m ON true
    ORDER BY p.at DESC, p.id DESC`,
    [businessId, options.buyer ?? null, options.since ?? null, options.afterId ?? 0,
      options.thread ?? false, options.limit ?? null, options.offset ?? 0,
      filter?.actions ?? null, filter?.stages ?? null, filter?.intents ?? null]);
  return rows.map((row) => ({ ...row, at: new Date(row.at).toISOString() }));
}

export async function listActivity(businessId: string, options: Query) {
  return (await events(businessId, options)).map(activityLine);
}

export async function buyerThread(businessId: string, buyer: string): Promise<Thread> {
  const params = [businessId, buyer];
  const [messages, calls, receiptsAndReplies, invoice] = await Promise.all([
    q<Message>(`SELECT m.id, m.invoice_id, i.number AS invoice_number, m.created_at AS at,
        m.direction, m.language, m.body, m.body_en, m.delivery->>'status' AS delivery, m.delivery->>'combined' AS combined
      FROM messages m JOIN invoices i ON i.id = m.invoice_id AND i.business_id = $1
      WHERE m.business_id = $1 AND i.buyer_id = $2 ORDER BY m.created_at, m.id`, params),
    q<Call>(`SELECT c.id, c.invoice_id, i.number AS invoice_number, c.created_at AS at,
        c.turns, c.status, c.outcome, c.promise_date
      FROM calls c JOIN invoices i ON i.id = c.invoice_id AND i.business_id = $1
      WHERE c.business_id = $1 AND i.buyer_id = $2`, params),
    events(businessId, { buyer, thread: true }),
    one<Thread["invoice"]>(`SELECT id, number FROM invoices WHERE business_id = $1 AND buyer_id = $2
      AND status NOT IN ('paid','stopped') ORDER BY invoice_date, created_at, id LIMIT 1`, params),
  ]);
  return { invoice, items: mergeThread(messages, calls, receiptsAndReplies) };
}

// Count open invoices whose latest reply still needs a person. This is a
// follow-up badge, independent of whether someone has viewed the thread.
export function conversations(businessId: string) {
  return q<Conversation>(`
    WITH latest AS (
      SELECT DISTINCT ON (i.buyer_id) i.buyer_id, m.body, m.created_at
      FROM messages m JOIN invoices i ON i.id = m.invoice_id AND i.business_id = $1
      WHERE m.business_id = $1 ORDER BY i.buyer_id, m.created_at DESC, m.id DESC
    ), replies AS (
      SELECT DISTINCT ON (i.id) i.buyer_id, i.status, a.action, a.detail->>'intent' AS intent,
             a.detail->>'owner_followup' AS followup
      FROM audit_log a JOIN invoices i ON i.id = a.invoice_id AND i.business_id = $1
      WHERE a.business_id = $1 AND a.action IN ('reply.received','whatsapp.media_received','dispute.opened','human_callback_requested')
        AND i.status NOT IN ('paid','stopped')
      ORDER BY i.id, a.id DESC
    )
    SELECT b.id, b.name, b.language, left(l.body, 100) AS preview,
      (SELECT count(*)::int FROM replies r WHERE r.buyer_id = b.id AND
        (r.status = 'disputed' OR r.followup = 'true' OR r.action IN ('whatsapp.media_received','human_callback_requested')
          OR (r.action = 'reply.received' AND r.intent IS NULL) OR r.intent IN ('already_paid','request_human','unclear','refuse','other'))) AS attention
    FROM buyers b LEFT JOIN latest l ON l.buyer_id = b.id
    WHERE b.business_id = $1 ORDER BY l.created_at DESC NULLS LAST, b.name`, [businessId]);
}
