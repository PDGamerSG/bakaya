import { creditCheck } from "./credit";
import { paymentTiming, scoreBuyer } from "./insights";
import { daysBetween, round2, splitPayments, summarizeInvoice } from "./legal";
import type { Invoice } from "./repo";

export type ProfileInvoice = Pick<Invoice,
  "id" | "buyer_id" | "number" | "subtotal" | "gst_amount" | "total" | "invoice_date" | "acceptance_date" |
  "due_date" | "status" | "paid_at" | "promise_date" | "payments" | "dispute" | "plan"
>;

type Dated = { invoice_id: string; at: string };
export type ProfileAudit = Dated & {
  action: string;
  detail: {
    filed_on?: string; intent?: string; date?: string; promise_date?: string; promised?: string; amount?: number;
    kind?: string; instalments?: { date: string; amount: number; paid_target?: number }[];
  } | null;
};
export type ProfileMessage = Dated & { direction: string; stage: string | null; delivery: string | null };
export type ProfileCall = Dated & { outcome: string | null };
export type BuyerHistory = {
  invoices: ProfileInvoice[];
  audit: ProfileAudit[];
  messages: ProfileMessage[];
  calls: ProfileCall[];
};

const money = (value: number) => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const disputeLines: Record<string, string> = {
  "dispute.opened": "Buyer raised a dispute",
  "dispute.escalated": "Dispute escalated",
  "dispute.resumed": "Dispute closed and reminders resumed",
  "dispute.withdrawn": "Buyer withdrew the dispute",
  "dispute.credit_note": "Dispute resolved with a credit note",
};

function promiseDate({ action, detail }: ProfileAudit) {
  if (action === "promise_to_pay") return detail?.date;
  if (action === "reply.received" && detail?.intent === "promise_to_pay") return detail.promise_date;
}

function promiseCounts(invoice: ProfileInvoice, audit: ProfileAudit[]) {
  const broken = audit.filter((e) => e.action === "promise.broken");
  const missedDates = new Set(broken.map((e) => e.detail?.promised));
  let made = 0;
  let kept = 0;
  for (const entry of audit) {
    const date = promiseDate(entry);
    if (!date) continue;
    made++;
    if (missedDates.has(date)) continue;
    const amount = entry.detail?.amount;
    const cash = splitPayments(invoice.payments.filter((p) => p.date >= entry.at.slice(0, 10) && p.date <= date)).cash;
    const settled = invoice.paid_at && invoice.paid_at >= entry.at.slice(0, 10) && invoice.paid_at <= date;
    const paidInFull = settled && (cash > 0 || !invoice.payments.length);
    if (amount && amount > 0 ? cash >= amount : paidInFull) kept++;
  }

  // Plan targets include payments made before the agreement. One ladder run
  // can flag multiple missed instalments in a single promise.broken event.
  const plan = invoice.plan ?? [];
  const agreed = audit.filter((e) => e.action === "plan.agreed");
  const instalments = agreed.reduce((sum, e) => sum + (e.detail?.instalments?.length ?? 0), 0);
  made += Math.max(instalments, plan.length);
  let missed = 0;
  for (const item of plan) {
    const { cash, credited } = splitPayments(invoice.payments.filter((p) => p.date <= item.date));
    if (item.broken) missed++;
    else if (cash > 0 && round2(cash + credited) >= item.paid_target) kept++;
  }
  const loggedMisses = broken.filter((e) => e.detail?.kind === "instalment").length;
  const failures = broken.length + Math.max(0, missed - loggedMisses);
  return { made: Math.max(made, kept + failures), kept, broken: failures };
}

type ProfileHistory = BuyerHistory | (Pick<BuyerHistory, "invoices" | "audit"> & { last_contact: string | null });

function lastContact(history: ProfileHistory) {
  if ("last_contact" in history) return history.last_contact;
  const contacts = [...history.messages.filter((m) => m.delivery !== "failed" && m.delivery !== "skipped"), ...history.calls];
  return contacts.reduce((latest, event) => event.at > latest ? event.at : latest, "").slice(0, 10) || null;
}

export function buyerProfile(buyer: { credit_limit: number | string | null }, history: ProfileHistory, today: string) {
  const { invoices, audit } = history;
  const rows = invoices.map((i) => ({ ...i, ...summarizeInvoice(i, today) }));
  const settled = rows.filter((i) => i.status === "paid");
  const open = rows.filter((i) => i.status !== "paid");
  const credit = creditCheck(buyer, open, settled, 0, today);
  const timing = paymentTiming(settled, today);
  const byInvoice = Map.groupBy(audit, (entry) => entry.invoice_id);
  const promises = { made: 0, kept: 0, broken: 0 };
  for (const invoice of invoices) {
    const counts = promiseCounts(invoice, byInvoice.get(invoice.id) ?? []);
    promises.made += counts.made;
    promises.kept += counts.kept;
    promises.broken += counts.broken;
  }
  const decided = promises.kept + promises.broken;
  // Keep the score aligned with the dashboard, which uses audit event counts.
  const breaks = audit.filter((e) => e.action === "promise.broken").length;
  const rating = invoices.length ? scoreBuyer(invoices, breaks, today) : null;
  const profile = {
    as_of: today,
    balance: credit.exposure,
    overdue: round2(open.reduce((sum, i) => sum + (i.days_overdue ? i.balance : 0), 0)),
    interest_accrued: round2(open.reduce((sum, i) => sum + i.interest_accrued, 0)),
    invoice_count: invoices.length,
    settled_count: timing.paid,
    oldest_days_late: credit.worstOpenDaysOverdue,
    avg_days_late: timing.paid ? Math.round(timing.avgLate) : null,
    on_time_share: credit.onTimeShare,
    promises: { ...promises, kept_share: decided ? promises.kept / decided : null },
    open_disputes: open.filter((i) => i.dispute?.status === "open" || i.status === "disputed").length,
    last_contact: lastContact(history),
    grade: rating?.grade ?? null,
    score: rating?.score ?? null,
    credit,
  };
  return { profile, invoices: rows };
}

export function paymentSeries(invoices: ProfileInvoice[], today: string) {
  return [...invoices].sort((a, b) => a.invoice_date.localeCompare(b.invoice_date)).map((i) => ({
    invoice_date: i.invoice_date, number: i.number, amount: i.total,
    days_late: i.status === "paid" && i.paid_at ? Math.max(0, daysBetween(i.due_date, i.paid_at)) : null,
    days_overdue_so_far: i.status !== "paid" ? Math.max(0, daysBetween(i.due_date, today)) : null,
  }));
}

export type TimelineEntry = {
  at: string; invoice_id: string; number: string; line: string;
  kind: "invoice" | "payment" | "credit" | "message" | "call" | "promise" | "dispute" | "plan" | "legal";
};

export function buyerTimeline({ invoices, audit, calls, messages }: BuyerHistory) {
  const events: TimelineEntry[] = [];
  const numbers = new Map(invoices.map((i) => [i.id, i.number]));
  function add(invoice_id: string, at: string, kind: TimelineEntry["kind"], line: string) {
    const number = numbers.get(invoice_id);
    if (number) events.push({ at, invoice_id, number, kind, line });
  }
  for (const i of invoices) {
    add(i.id, i.invoice_date, "invoice", `Invoice issued for ${money(i.total)}`);
    for (const p of i.payments) {
      if (splitPayments([p]).credited) {
        add(i.id, p.date, "credit", `${p.method === "early_discount" ? "Early payment discount" : "Credit note"} of ${money(p.amount)}`);
      } else {
        add(i.id, p.date, "payment", `Payment of ${money(p.amount)} recorded`);
      }
    }
  }
  for (const m of messages) {
    const label = m.stage === "invoice_sent" ? "Invoice message" : m.stage?.includes("reminder") ? "Reminder" : "Message";
    add(m.invoice_id, m.at, "message", m.direction === "in" ? "Buyer replied" : `${label} ${m.delivery ?? "recorded"}`);
  }
  for (const c of calls) {
    add(c.invoice_id, c.at, "call", c.outcome ? `Voice call · ${c.outcome.replaceAll("_", " ")}` : "Voice call recorded");
  }
  for (const e of audit) {
    const date = promiseDate(e);
    if (date) add(e.invoice_id, e.at, "promise", `Buyer promised payment by ${date}`);
    if (e.action === "promise.broken") add(e.invoice_id, e.at, "promise", "Buyer missed a promised payment");
    if (e.action === "plan.agreed") {
      const count = e.detail?.instalments?.length;
      add(e.invoice_id, e.at, "plan", count ? `Payment plan agreed for ${count} instalments` : "Instalment plan agreed");
    }
    if (e.action === "letter.drafted") add(e.invoice_id, e.at, "legal", "Demand letter drafted");
    if (e.action === "letter.approved") add(e.invoice_id, e.at, "legal", "Owner approved the demand letter");
    if (e.action === "packet.generated") add(e.invoice_id, e.at, "legal", "ODR filing packet prepared");
    if (e.action === "odr.case_updated" && e.detail?.filed_on) add(e.invoice_id, e.at, "legal", "ODR case filed");
    if (disputeLines[e.action]) add(e.invoice_id, e.at, "dispute", disputeLines[e.action]);
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
