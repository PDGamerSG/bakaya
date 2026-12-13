import "server-only";
import { clusterToken, verifyClusterToken } from "./auth";
import { clusterSummary, consentText, networkSignal, type ClusterBuyer, type ClusterInvoice, type ClusterMember } from "./cluster";
import { one, q } from "./db";
import { addDays, todayIso } from "./legal";

// Membership alone never grants access across demo boundaries.
const sameWorkspace = `(b.id = c.demo_owner_id OR b.synthetic_cluster_id = c.id
  OR (c.demo_owner_id IS NULL AND b.sandbox_of IS NULL AND b.synthetic_cluster_id IS NULL))`;
const optedIn = `m.consent_at IS NOT NULL AND m.consent_scope @> '{"summary":true}'::jsonb`;

type Cluster = { id: string; name: string; kind: string; district: string; clock_offset_days: number };
const clusterFields = "c.id, c.name, c.kind, c.district, COALESCE(owner.clock_offset_days, 0) AS clock_offset_days";

export async function clusterSettings(businessId: string) {
  const row = await one<Cluster & { token: string; share: boolean }>(
    `SELECT ${clusterFields}, c.token, (${optedIn}) AS share
     FROM cluster_members m JOIN clusters c ON c.id = m.cluster_id
     JOIN businesses b ON b.id = m.business_id
     LEFT JOIN businesses owner ON owner.id = c.demo_owner_id
     WHERE m.business_id = $1 AND ${sameWorkspace}`, [businessId],
  );
  if (!row) return null;
  const { id, name, district, kind, share } = row;
  const token = share ? clusterToken(row.token) : null;
  return { id, name, district, kind, share, consent_text: consentText, token, url: token ? `/cluster/${token}` : null };
}

export type ClusterSettings = Awaited<ReturnType<typeof clusterSettings>>;

// One snapshot for consent, balances and buyer matches. Keep even members
// with an empty ledger, but fetch only matching invoices for credit checks.
async function ledger(clusterId: string, gstin: string | null = null) {
  type Row = ClusterMember & ClusterInvoice & { buyer_name: string; gstin: string | null };
  const rows = await q<Row>(
    `SELECT m.business_id, b.name, m.consent_at, m.consent_scope,
            i.buyer_id, i.total, i.payments, i.acceptance_date, i.due_date, i.status, i.paid_at,
            buyer.name AS buyer_name, buyer.gstin,
            EXISTS (SELECT 1 FROM ladder_steps s WHERE s.business_id = m.business_id AND s.invoice_id = i.id
                    AND s.stage = 'odr_packet' AND s.status IN ('ready','done')) AS odr_packet
     FROM cluster_members m JOIN clusters c ON c.id = m.cluster_id
     JOIN businesses b ON b.id = m.business_id
     LEFT JOIN invoices i ON i.business_id = m.business_id AND ($2::text IS NOT NULL OR i.status <> 'paid')
     LEFT JOIN buyers buyer ON buyer.business_id = m.business_id AND buyer.id = i.buyer_id
     WHERE m.cluster_id = $1 AND ${sameWorkspace} AND ${optedIn}
       AND ($2::text IS NULL OR upper(trim(buyer.gstin)) = $2)
     ORDER BY b.name, i.due_date`, [clusterId, gstin],
  );
  const members = new Map<string, ClusterMember>();
  const buyers = new Map<string, ClusterBuyer>();
  const invoices: ClusterInvoice[] = [];
  for (const row of rows) {
    members.set(row.business_id, row);
    if (!row.buyer_id) continue;
    buyers.set(row.buyer_id, { id: row.buyer_id, business_id: row.business_id, name: row.buyer_name, gstin: row.gstin });
    invoices.push(row);
  }
  return { members: [...members.values()], buyers: [...buyers.values()], invoices };
}

export async function clusterView(token: string) {
  const nonce = verifyClusterToken(token);
  if (!nonce) return null;
  const cluster = await one<Cluster>(
    `SELECT ${clusterFields} FROM clusters c LEFT JOIN businesses owner ON owner.id = c.demo_owner_id WHERE c.token = $1`, [nonce],
  );
  if (!cluster) return null;
  const { id, clock_offset_days, ...header } = cluster;
  const { members, invoices, buyers } = await ledger(id);
  return { ...header, ...clusterSummary(members, invoices, buyers, addDays(todayIso(), clock_offset_days)) };
}

export async function buyerNetworkSignal(businessId: string, gstin: string | null, today: string) {
  if (!gstin?.trim()) return null;
  const cluster = await clusterSettings(businessId);
  if (!cluster?.share) return null;
  const { members, invoices, buyers } = await ledger(cluster.id, gstin.trim().toUpperCase());
  return networkSignal(gstin, members, invoices, buyers, today);
}
