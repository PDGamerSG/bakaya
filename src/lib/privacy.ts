import "server-only";
import { one, q } from "./db";
import { dataExport, ERASED_FIELDS, erasurePlan } from "./privacy-rules";
import { audit, HttpError, type Business, type Buyer } from "./repo";

async function byToken(tok: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(tok)) throw new HttpError(404, "Not found");
  const buyer = await one<Buyer & Record<string, unknown>>(`SELECT * FROM buyers WHERE portal_token = $1`, [tok]);
  if (!buyer) throw new HttpError(404, "Not found");
  const biz = (await one<Business>(`SELECT * FROM businesses WHERE id = $1`, [buyer.business_id as string]))!;
  return { buyer, biz };
}

export async function exportMyData(tok: string) {
  const { buyer, biz } = await byToken(tok);
  const [invoices, messages, calls] = await Promise.all([
    q<{ number: string; invoice_date: string; due_date: string; total: number; status: string }>(`SELECT number, invoice_date, due_date, total, status FROM invoices WHERE business_id = $1 AND buyer_id = $2 ORDER BY invoice_date`, [biz.id, buyer.id]),
    q<{ channel: string; direction: string; body: string; created_at: string }>(`SELECT m.channel, m.direction, m.body, m.created_at FROM messages m JOIN invoices i ON i.id = m.invoice_id WHERE i.business_id = $1 AND i.buyer_id = $2 ORDER BY m.created_at`, [biz.id, buyer.id]),
    q<{ created_at: string; status: string; turns: unknown }>(`SELECT c.created_at, c.status, c.turns FROM calls c JOIN invoices i ON i.id = c.invoice_id WHERE i.business_id = $1 AND i.buyer_id = $2 ORDER BY c.created_at`, [biz.id, buyer.id]),
  ]);
  await audit(biz.id, null, "buyer", "privacy.export", { buyer_id: buyer.id });
  return dataExport({ supplier: biz.name, buyer, invoices, messages, calls });
}

/** Stops automated contact and removes contact details; keeps what a legal claim needs. */
export async function requestErasure(tok: string) {
  const { buyer, biz } = await byToken(tok);
  const plan = erasurePlan(buyer);
  await q(`UPDATE invoices SET status = 'stopped' WHERE business_id = $1 AND buyer_id = $2 AND status NOT IN ('paid','stopped')`, [biz.id, buyer.id]);
  await q(`UPDATE ladder_steps SET status = 'skipped' WHERE business_id = $1 AND invoice_id IN (SELECT id FROM invoices WHERE business_id = $1 AND buyer_id = $2) AND status IN ('pending','ready')`, [biz.id, buyer.id]);
  await q(`UPDATE buyers SET ${ERASED_FIELDS.map((f) => `${f} = NULL`).join(", ")}, erased_at = now() WHERE business_id = $1 AND id = $2`, [biz.id, buyer.id]);
  await audit(biz.id, null, "buyer", "privacy.erasure", { buyer_id: buyer.id, removed: plan.removed, kept: plan.kept });
  return plan;
}
