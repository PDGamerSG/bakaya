import "server-only";
import { verifyChain, type AuditRow } from "./audit-chain";
import { one, q } from "./db";
import { gstOnInterest } from "./gst-interest";
import { collectionReport } from "./reports";
import { audit, businessToday, HttpError, listInvoices, type Business } from "./repo";
import { appUrl, token } from "./util";

/**
 * A read-only link for the owner's chartered accountant: debtors as of today,
 * interest accrued and received, the collection trend, the audit-chain check
 * and the accountant exports. The token is the capability; the owner can
 * revoke it at any time.
 */

export async function caLinkStatus(biz: Business) {
  const row = await one<{ ca_token: string | null; ca_token_at: string | null }>(`SELECT ca_token, ca_token_at FROM businesses WHERE id = $1`, [biz.id]);
  return row?.ca_token ? { active: true, url: `${appUrl()}/ca/${row.ca_token}`, path: `/ca/${row.ca_token}`, created_at: row.ca_token_at } : { active: false };
}

export async function createCaLink(biz: Business) {
  const tok = token();
  await q(`UPDATE businesses SET ca_token = $2, ca_token_at = $3 WHERE id = $1`, [biz.id, tok, new Date().toISOString()]);
  await audit(biz.id, null, "owner", "ca.link_created", {});
  return caLinkStatus(biz);
}

export async function revokeCaLink(biz: Business) {
  await q(`UPDATE businesses SET ca_token = NULL, ca_token_at = NULL WHERE id = $1`, [biz.id]);
  await audit(biz.id, null, "owner", "ca.link_revoked", {});
  return { active: false };
}

export async function businessForCa(tok: string): Promise<Business> {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(tok)) throw new HttpError(404, "Not found");
  const biz = await one<Business>(`SELECT * FROM businesses WHERE ca_token = $1`, [tok]);
  if (!biz) throw new HttpError(404, "Not found");
  return biz;
}

export async function caSummary(biz: Business) {
  const today = businessToday(biz);
  const invoices = await listInvoices(biz);
  const open = invoices.filter((i) => i.status !== "paid" && i.balance > 0);
  const byBuyer = new Map<string, { buyer: string; invoices: number; open: number; overdue: number; interest: number; oldest_days: number }>();
  for (const i of open) {
    const b = byBuyer.get(i.buyer_id) ?? { buyer: i.buyer_name, invoices: 0, open: 0, overdue: 0, interest: 0, oldest_days: 0 };
    b.invoices += 1;
    b.open += i.balance;
    if (i.days_overdue > 0) b.overdue += i.balance;
    b.interest += i.interest_accrued;
    b.oldest_days = Math.max(b.oldest_days, i.days_overdue);
    byBuyer.set(i.buyer_id, b);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const debtors = [...byBuyer.values()].map((b) => ({ ...b, open: r2(b.open), overdue: r2(b.overdue), interest: r2(b.interest) })).sort((a, b) => b.open - a.open);
  const interestReceived = r2(invoices.reduce((s, i) => s + Number(i.interest_settled?.received ?? 0), 0));
  const interestWaived = r2(invoices.reduce((s, i) => s + Number(i.interest_settled?.waived ?? 0), 0));
  const credits = r2(invoices.reduce((s, i) => s + (i.payments ?? []).filter((p) => p.method === "credit_note" || p.method === "early_discount").reduce((t, p) => t + Number(p.amount), 0), 0));
  const rows = await q<AuditRow>(`SELECT id, business_id, invoice_id, actor, action, detail, at, prev_hash, hash FROM audit_log WHERE business_id = $1 ORDER BY id`, [biz.id]);
  const notes = await q<{ detail: { text: string }; at: string }>(`SELECT detail, at FROM audit_log WHERE business_id = $1 AND action = 'ca.note' ORDER BY id DESC LIMIT 20`, [biz.id]);
  const report = collectionReport(invoices, today, 6);
  const tds = invoices.flatMap((i) => (i.payments ?? []).filter((p) => p.method === "tds").map((p) => ({ invoice: i.number, buyer: i.buyer_name, amount: Number(p.amount), date: p.date, kind: p.reference ?? null })));
  return {
    business: { name: biz.name, gstin: biz.gstin, udyam_no: biz.udyam_no, city: biz.city, state: biz.state },
    as_of: today,
    totals: {
      open: r2(open.reduce((s, i) => s + i.balance, 0)),
      overdue: r2(open.filter((i) => i.days_overdue > 0).reduce((s, i) => s + i.balance, 0)),
      interest_accrued: r2(open.reduce((s, i) => s + i.interest_accrued, 0)),
      interest_received: interestReceived,
      interest_waived: interestWaived,
      credits,
      invoices_open: open.length,
    },
    debtors,
    months: report.months.map((m) => ({ label: m.label, invoiced: m.invoiced, collected: m.collected, receivables_end: m.receivables_end })),
    chain: verifyChain(rows),
    tds,
    gst_on_interest: gstOnInterest(invoices),
    notes: notes.map((n) => ({ text: n.detail?.text ?? "", at: n.at })),
    notices: [
      "Read-only. Every figure is computed by code from the supplier's ledger.",
      "s.16 interest received is income when received; s.23 bars the buyer from deducting it.",
      "Exports prepare data; the owner or accountant files the returns.",
    ],
  };
}

export async function addCaNote(biz: Business, text: string) {
  await audit(biz.id, null, "ca", "ca.note", { text });
}
