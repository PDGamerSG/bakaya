import { paymentTiming } from "./insights";
import { daysBetween, round2, settlement } from "./legal";

export const consentText = "I agree to share my business name, outstanding and overdue totals, interest and ODR case counts with anyone who has the association link. My buyer balances and payment timing contribute to group totals and member credit checks. Buyers are named only when at least three members report them. I can stop sharing at any time.";
export const consentScope = { summary: true, text: consentText };
const minimumSuppliers = 3;

export type ClusterMember = {
  business_id: string;
  name: string;
  consent_at: string | Date | null;
  consent_scope: { summary?: boolean } | null;
};
export type ClusterInvoice = Parameters<typeof settlement>[0] & {
  business_id: string;
  buyer_id: string;
  acceptance_date: string;
  status: string;
  odr_packet?: boolean;
};
export type ClusterBuyer = { id: string; business_id: string; name: string; gstin: string | null };

function consenting(members: ClusterMember[]) {
  return members.filter((m) => m.consent_at && m.consent_scope?.summary === true);
}

const emptyTotals = () => ({ open: 0, overdue: 0, past_45: 0, interest_so_far: 0, odr_ready: 0 });

function addTotals(row: ReturnType<typeof emptyTotals>, amounts: ReturnType<typeof emptyTotals>) {
  row.open = round2(row.open + amounts.open);
  row.overdue = round2(row.overdue + amounts.overdue);
  row.past_45 = round2(row.past_45 + amounts.past_45);
  row.interest_so_far = round2(row.interest_so_far + amounts.interest_so_far);
  row.odr_ready += amounts.odr_ready;
}

const registration = (value: string | null) => value?.trim().toUpperCase();

/** Keep GSTINs, internal identifiers and individual invoice details out of the public result. */
export function clusterSummary(members: ClusterMember[], invoices: ClusterInvoice[], buyers: ClusterBuyer[], today: string) {
  const rows = new Map(consenting(members).map((m) => [m.business_id, { name: m.name, ...emptyTotals() }]));
  const customers = new Map(buyers.map((b) => [b.id, b]));
  const groups = new Map<string, { name: string; suppliers: Set<string>; owed: number; late: number[] }>();
  const totals = emptyTotals();
  for (const inv of invoices) {
    const row = rows.get(inv.business_id);
    if (!row || inv.status === "paid") continue;
    const { remaining_principal: open, interest_so_far } = settlement(inv, today);
    if (!open) continue;
    const late = daysBetween(inv.due_date, today);
    addTotals(row, {
      open, interest_so_far, overdue: late > 0 ? open : 0,
      past_45: daysBetween(inv.acceptance_date, today) > 45 ? open : 0,
      odr_ready: late > 0 && (inv.odr_packet || late > 30) ? 1 : 0,
    });

    const buyer = customers.get(inv.buyer_id);
    const gstin = registration(buyer?.gstin ?? null);
    if (!buyer || buyer.business_id !== inv.business_id || !gstin) continue;
    let group = groups.get(gstin);
    if (!group) {
      group = { name: buyer.name, suppliers: new Set(), owed: 0, late: [] };
      groups.set(gstin, group);
    }
    group.suppliers.add(inv.business_id);
    group.owed = round2(group.owed + open);
    if (late > 0) group.late.push(late);
  }
  const suppliers = [...rows.values()].sort((a, b) => b.past_45 - a.past_45 || b.overdue - a.overdue);
  for (const row of suppliers) addTotals(totals, row);
  const grouped = [...groups.values()].map(({ name, suppliers, owed, late }) => {
    const n = suppliers.size;
    return {
      name: n >= minimumSuppliers ? name : `Buyer (${n} ${n === 1 ? "member" : "members"})`,
      members_owed: n, total_owed: owed,
      avg_days_late: late.length ? Math.round(late.reduce((a, b) => a + b, 0) / late.length) : 0,
    };
  }).sort((a, b) => b.members_owed - a.members_owed || b.total_owed - a.total_owed);
  return {
    as_of: today, totals, members: suppliers, buyers: grouped,
    camp_candidates: suppliers.filter((m) => m.odr_ready).map(({ name, odr_ready }) => ({ name, odr_ready })),
  };
}

/** Use the credit check's timing convention, counting each contributing business once for privacy. */
export function networkSignal(gstin: string | null, members: ClusterMember[], invoices: ClusterInvoice[], buyers: ClusterBuyer[], today: string) {
  const key = registration(gstin);
  if (!key) return null;
  const allowed = new Set(consenting(members).map((m) => m.business_id));
  const customers = new Map(buyers.filter((b) => registration(b.gstin) === key).map((b) => [b.id, b.business_id]));
  const records = invoices.filter((i) => allowed.has(i.business_id) && customers.get(i.buyer_id) === i.business_id &&
    (i.status === "paid" ? i.paid_at : i.due_date < today && settlement(i, today).remaining_principal > 0));
  const suppliers = new Set(records.map((i) => i.business_id)).size;
  if (suppliers < minimumSuppliers) return null;
  const timing = paymentTiming(records.map((i) => ({ ...i, paid_at: i.paid_at ?? null })), today);
  return { suppliers, avg_days_late: Math.round(timing.avgLate) };
}
