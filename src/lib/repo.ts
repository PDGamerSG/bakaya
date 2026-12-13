import "server-only";
import type { Remittance } from "./portal-rules";
import { buildWorklist } from "./worklist";
import { limitationClock, paymentEvents, unwrittenPayments } from "./limitation";
import { dueDebits, noticeDue, type Mandate } from "./autopay";
import { draftReminder } from "./agent";
import { deliverReminder } from "./whatsapp";
import { offerExpired, offerOpen, type Offer } from "./offer-rules";
import { combinedMessage, planMessages, type Due } from "./consolidate";
import { earlyDiscountLine, earlyDiscountOffer, validLimits, type Proposal } from "./negotiate";
import { baseId, normDays, variantFor, variantLine } from "./experiments";
import { buyerNetworkSignal } from "./cluster-data";
import { creditCheck } from "./credit";
import { entryHash } from "./audit-chain";
import { NUDGE_WINDOW, nudgeKey, nudgeMessage, pickNudge } from "./nudges";
import { one, q } from "./db";
import { addDays, checkEligibility, invoicePrincipal, isCredit, isValidGstin, round2, settlement, statutoryDueDate, summarizeInvoice, type Payment } from "./legal";
import { ageing, buyerCost, buyerDeadlines, cashForecast, financingHint, scoreBuyer, settlementBand, type BuyerScore } from "./insights";
import { ladderFor, LADDER, STAGE_LABEL, type Stage } from "./ladder";
import { collectionVars, normLang, type Lang } from "./templates";
import { id, inr, payLink, todayIso, token } from "./util";
import type { Retention } from "./retention-rules";

export type Business = {
  id: string;
  name: string;
  owner_name: string;
  udyam_registered_on?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  udyam_no: string | null;
  category: string | null;
  nic_code: string | null;
  gstin: string | null;
  upi_id: string | null;
  language: string;
  clock_offset_days: number;
};
export type Buyer = {
  id: string;
  business_id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  language: string;
  risk_note: string | null;
  credit_limit: string | number | null; // pg returns NUMERIC as text
  credit_days: number | null;
  whatsapp_opt_in_at: string | null;
  whatsapp_opt_in_source: string | null;
};
export type Item = { description: string; qty: number; unit: string; rate: number; amount: number };
export type Invoice = {
  id: string;
  business_id: string;
  buyer_id: string;
  number: string;
  items: Item[];
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total: number;
  doc_type: string;
  invoice_date: string;
  acceptance_date: string;
  agreed_due_date: string | null;
  due_date: string;
  status: "unpaid" | "promised" | "paid" | "disputed" | "stopped";
  pay_token: string;
  source: string;
  transcript: string | null;
  language: string | null;
  promise_date: string | null;
  paid_at: string | null;
  paid_amount: number | null;
  payments: Payment[];
  remittances: Remittance[];
  dispute: Dispute | null;
  offer: Offer | null;
  proposal: (Proposal & { made_on: string; channel: string }) | null;
  interest_settled: { received: number; waived: number; on: string; option: string } | null;
  plan: PlanItem[] | null;
  mandate?: Mandate | null;
  retention?: Retention | null;
  supply_kind?: string | null;
  irn: string | null;
  irn_date: string | null;
  gateway_link_id: string | null;
  gateway_link_url: string | null;
  created_at: string;
};
export type PlanItem = { amount: number; date: string; paid_target: number; broken?: boolean };
export type Dispute = {
  status: "open" | "resolved";
  category: string;
  reason: string | null;
  channel: string;
  raised_on: string;
  resolution?: "resumed" | "credit_note" | "escalated" | "withdrawn";
  resolved_on?: string;
  credit_amount?: number;
  note?: string | null;
};

export type Step = { id: string; invoice_id: string; stage: Stage; seq: number; trigger_date: string; status: string; payload: unknown; done_at: string | null };

/** "Today" for a business: real date shifted by its demo clock. */
export function businessToday(b: Pick<Business, "clock_offset_days">): string {
  return addDays(todayIso(), Number(b.clock_offset_days || 0));
}

// One writer per business at a time, so each entry chains from the one before (single app instance).
const auditLocks = new Map<string, Promise<unknown>>();

/** Appends a hash-chained audit entry (lib/audit-chain.ts). */
export async function audit(businessId: string, invoiceId: string | null, actor: string, action: string, detail: unknown = null) {
  const prevLock = auditLocks.get(businessId) ?? Promise.resolve();
  const job = prevLock.then(async () => {
    const last = await one<{ hash: string | null }>(`SELECT hash FROM audit_log WHERE business_id = $1 AND hash IS NOT NULL ORDER BY id DESC LIMIT 1`, [businessId]);
    const at = new Date().toISOString();
    // Round-trip the detail through JSON so the hash matches what JSONB returns later.
    const stored = detail ? JSON.parse(JSON.stringify(detail)) : null;
    const hash = entryHash(last?.hash ?? null, { business_id: businessId, invoice_id: invoiceId, actor, action, detail: stored, at });
    const [entry] = await q<{ id: number }>(`INSERT INTO audit_log (business_id,invoice_id,actor,action,detail,at,prev_hash,hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [businessId, invoiceId, actor, action, stored ? JSON.stringify(stored) : null, at, last?.hash ?? null, hash]);
    return entry.id;
  });
  auditLocks.set(businessId, job.catch(() => {}));
  return job;
}

/**
 * Appends many past events in one write (seeded history for a new sandbox or a
 * reset). Same chain and lock as audit(), but each entry keeps its real time
 * and the whole batch costs two round trips instead of two per event.
 */
export async function auditBatch(
  businessId: string,
  events: { at: string; invoice_id: string | null; actor: string; action: string; detail: unknown }[],
) {
  if (!events.length) return;
  const prevLock = auditLocks.get(businessId) ?? Promise.resolve();
  const job = prevLock.then(async () => {
    const last = await one<{ hash: string | null }>(`SELECT hash FROM audit_log WHERE business_id = $1 AND hash IS NOT NULL ORDER BY id DESC LIMIT 1`, [businessId]);
    let previous = last?.hash ?? null;
    const rows = events.map((e) => {
      const detail = e.detail ? JSON.parse(JSON.stringify(e.detail)) : null;
      const hash = entryHash(previous, { business_id: businessId, invoice_id: e.invoice_id, actor: e.actor, action: e.action, detail, at: e.at });
      const row = { business_id: businessId, invoice_id: e.invoice_id, actor: e.actor, action: e.action, detail, at: e.at, created_at: e.at, prev_hash: previous, hash };
      previous = hash;
      return row;
    });
    await q(
      `INSERT INTO audit_log (business_id,invoice_id,actor,action,detail,at,created_at,prev_hash,hash)
       SELECT business_id,invoice_id,actor,action,detail,at,created_at,prev_hash,hash FROM jsonb_populate_recordset(NULL::audit_log, $1::jsonb)`,
      [JSON.stringify(rows)],
    );
  });
  auditLocks.set(businessId, job.catch(() => {}));
  await job;
}

export async function listBuyers(businessId: string) {
  return q<Buyer>(`SELECT * FROM buyers WHERE business_id = $1 ORDER BY name`, [businessId]);
}

export async function getBuyer(businessId: string, buyerId: string) {
  return one<Buyer>(`SELECT * FROM buyers WHERE business_id = $1 AND id = $2`, [businessId, buyerId]);
}

export async function createBuyer(businessId: string, b: { name: string; contact_name?: string | null; phone?: string | null; email?: string | null; address?: string | null; gstin?: string | null; language?: string | null }) {
  if (b.gstin && !isValidGstin(b.gstin)) throw new HttpError(400, `GSTIN ${b.gstin} is not valid (format or check digit). Leave it blank if unknown.`);
  const buyerId = id("buy");
  await q(`INSERT INTO buyers (id,business_id,name,contact_name,phone,email,address,gstin,language) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [
    buyerId,
    businessId,
    b.name.trim().slice(0, 200),
    b.contact_name ?? null,
    b.phone ?? null,
    b.email ?? null,
    b.address ?? null,
    b.gstin?.toUpperCase() ?? null,
    normLang(b.language),
  ]);
  await audit(businessId, null, "owner", "buyer.created", { buyerId, name: b.name });
  return (await getBuyer(businessId, buyerId))!;
}

type CreditInvoice = Pick<Invoice, "total" | "payments" | "status" | "due_date" | "paid_at">;

/** Read before creating a sale, then evaluate against the actual invoice total. */
export async function buyerCreditSnapshot(biz: Business, buyerId: string) {
  const buyer = await getBuyer(biz.id, buyerId);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const [rows, network_signal] = await Promise.all([
    q<CreditInvoice>(
      `SELECT total, payments, status, due_date, paid_at FROM invoices WHERE business_id = $1 AND buyer_id = $2`,
      [biz.id, buyerId],
    ),
    buyerNetworkSignal(biz.id, buyer.gstin, today),
  ]);
  const open = rows.filter((i) => i.status !== "paid").map((i) => ({ due_date: i.due_date, balance: invoicePrincipal(i, today).balance }));
  const history = rows.filter((i) => i.status === "paid");
  return {
    credit_days: buyer.credit_days,
    check: (amount: number) => ({ ...creditCheck(buyer, open, history, amount, today), network_signal }),
  };
}

export async function listInvoices(biz: Business) {
  const today = businessToday(biz);
  const rows = await q<Invoice & { buyer_name: string; buyer_language: string; ai_cost_usd: number; next_stage: string | null; next_date: string | null; open_action: string | null; open_action_status: string | null; odr_filed: boolean }>(
    `SELECT i.*, b.name AS buyer_name, b.language AS buyer_language,
       COALESCE((SELECT SUM(cost_usd) FROM ai_events e WHERE e.business_id = $1 AND e.invoice_id = i.id), 0) AS ai_cost_usd,
       upcoming.stage AS next_stage, upcoming.trigger_date AS next_date,
       actionable.stage AS open_action, actionable.status AS open_action_status,
       EXISTS (SELECT 1 FROM ladder_steps s WHERE s.business_id = $1 AND s.invoice_id = i.id
               AND s.stage = 'odr_packet' AND s.status = 'done' AND s.payload->>'case_id' IS NOT NULL) AS odr_filed
     FROM invoices i JOIN buyers b ON b.id = i.buyer_id AND b.business_id = $1
     LEFT JOIN LATERAL (
       SELECT stage, trigger_date FROM ladder_steps s
       WHERE s.business_id = $1 AND s.invoice_id = i.id AND s.status = 'pending'
       ORDER BY seq LIMIT 1
     ) upcoming ON i.status = 'unpaid'
     LEFT JOIN LATERAL (
       SELECT stage, status FROM ladder_steps s
       WHERE s.business_id = $1 AND s.invoice_id = i.id AND s.status IN ('ready','awaiting_approval')
       ORDER BY (status = 'awaiting_approval') DESC, seq DESC LIMIT 1
     ) actionable ON i.status NOT IN ('paid','stopped','disputed')
     WHERE i.business_id = $1 ORDER BY i.due_date ASC`,
    [biz.id],
  );
  return rows.map((r) => ({ ...r, ai_cost_usd: Number(r.ai_cost_usd), pay_url: payLink(r.pay_token), ...summarizeInvoice(r, today) }));
}

/** Lock the selection together so a concurrent payment cannot leave a partial promise. */
export async function recordPromise(businessId: string, buyerId: string, ids: string[], date: string) {
  const updated = await q(
    `WITH chosen AS (
       SELECT id FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND id = ANY($3::text[])
         AND status IN ('unpaid','promised') AND dispute->>'status' IS DISTINCT FROM 'open'
       ORDER BY id FOR UPDATE
     )
     UPDATE invoices SET status = 'promised', promise_date = $4
     WHERE business_id = $1 AND buyer_id = $2 AND id IN (SELECT id FROM chosen)
       AND (SELECT count(*) FROM chosen) = cardinality($3::text[]) RETURNING id`,
    [businessId, buyerId, ids, date],
  );
  return updated.length === ids.length;
}

export async function getInvoice(businessId: string, invoiceId: string) {
  return one<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND id = $2`, [businessId, invoiceId]);
}

/** Limitation clock for one invoice: part payments with a written trail and the buyer's signed balance confirmations restart it. */
async function invoiceLimitation(biz: Business, inv: Invoice, today: string) {
  const confirmed = await q<{ confirmed_at: string; lines: { number?: string; invoice?: string }[] }>(
    `SELECT confirmed_at, lines FROM statements WHERE business_id = $1 AND buyer_id = $2 AND confirmed_at IS NOT NULL`,
    [biz.id, inv.buyer_id],
  );
  const acks = confirmed
    .filter((st) => (st.lines ?? []).some((l) => l.number === inv.number || l.invoice === inv.number))
    .map((st) => ({ date: new Date(st.confirmed_at).toISOString().slice(0, 10), kind: "acknowledgement" as const }));
  return limitationClock(inv.due_date, [...paymentEvents(inv.payments), ...acks], today, unwrittenPayments(inv.payments));
}

export async function invoiceDetail(biz: Business, invoiceId: string, approvedOnly = false) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) return null;
  const today = businessToday(biz);
  const [buyer, steps, messages, calls, letters, aiEvents, log] = await Promise.all([
    getBuyer(biz.id, inv.buyer_id),
    q<Step>(`SELECT * FROM ladder_steps WHERE business_id = $1 AND invoice_id = $2 ORDER BY seq`, [biz.id, inv.id]),
    q(`SELECT * FROM messages WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at`, [biz.id, inv.id]),
    q(`SELECT * FROM calls WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at`, [biz.id, inv.id]),
    q<{ id: string; status: string; approved_at: Date | null }>(`SELECT * FROM letters WHERE business_id = $1 AND invoice_id = $2 AND (NOT $3::boolean OR status = 'approved') ORDER BY CASE WHEN $3 THEN approved_at END DESC NULLS LAST, created_at DESC LIMIT 1`, [biz.id, inv.id, approvedOnly]),
    q<{ feature: string; provider: string; model: string; input_tokens: number; output_tokens: number; audio_seconds: number; chars: number; cost_usd: number; via_gateway: string; receipt: unknown; created_at: string }>(
      `SELECT feature,provider,model,input_tokens,output_tokens,audio_seconds,chars,cost_usd,via_gateway,receipt,created_at FROM ai_events WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at`,
      [biz.id, inv.id],
    ),
    q<{ action: string; detail: unknown; created_at: Date }>(`SELECT * FROM audit_log WHERE business_id = $1 AND invoice_id = $2 ORDER BY id`, [biz.id, inv.id]),
  ]);
  const interestAsOf = inv.status === "paid" && inv.paid_at ? inv.paid_at : today;
  const account = settlement(inv, interestAsOf);
  const due = statutoryDueDate(inv.acceptance_date, inv.agreed_due_date);
  const aiCost = aiEvents.reduce((s, e) => s + Number(e.cost_usd), 0);
  return {
    invoice: { ...inv, pay_url: payLink(inv.pay_token), ...summarizeInvoice(inv, today, account) },
    buyer,
    today,
    due_rule: due.rule,
    interest: account.interest,
    eligibility: checkEligibility(biz),
    buyer_cost: buyerCost(inv, buyer?.name ?? "", today, checkEligibility(biz).eligible),
    buyer_deadlines: buyerDeadlines(inv, buyer?.name ?? "", today).map((d) => ({
      ...d,
      nudge_window_days: NUDGE_WINDOW[d.id] ?? null,
      nudged: messages.some((m) => m.stage === nudgeKey(d.id, d.date)),
    })),
    buyer_score: (await buyerScores(biz))[inv.buyer_id] ?? null,
    limitation: inv.status === "paid" ? null : await invoiceLimitation(biz, inv, today),
    settlement: inv.status === "paid" ? null : settlementBand(inv, today),
    financing: inv.status === "paid" ? null : financingHint({ ...inv, balance: account.remaining_principal }, buyer?.name ?? ""),
    ladder: steps.map((s) => ({ ...s, label: STAGE_LABEL[s.stage], kind: LADDER.find((l) => l.stage === s.stage)?.kind })),
    messages,
    calls,
    letter: letters[0] ?? null,
    cost: {
      total_usd: aiCost,
      total_inr: aiCost * usdInr(),
      events: aiEvents.map((e) => ({ ...e, cost_usd: Number(e.cost_usd) })),
      receipts: aiEvents.filter((e) => e.receipt).length,
    },
    audit: log,
  };
}

export function usdInr() {
  return Number(process.env.USD_INR ?? 85);
}

export async function createInvoice(
  biz: Business,
  input: {
    buyer_id: string;
    items: { description: string; qty: number; unit: string; rate: number }[];
    gst_rate: number;
    acceptance_date: string;
    agreed_due_date: string | null;
    source: string;
    transcript?: string | null;
    language?: string | null;
    /** Bulk import of an invoice issued before Bakaya: keeps its number and date. */
    imported?: { number: string | null; invoice_date: string };
  },
) {
  const buyer = await getBuyer(biz.id, input.buyer_id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const items: Item[] = input.items.map((i) => ({ ...i, amount: Math.round(i.qty * i.rate * 100) / 100 }));
  const subtotal = Math.round(items.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const gstRate = biz.gstin ? input.gst_rate : 0;
  const gstAmount = Math.round(subtotal * gstRate) / 100;
  const total = Math.round((subtotal + gstAmount) * 100) / 100;
  const today = businessToday(biz);
  const { dueDate } = statutoryDueDate(input.acceptance_date, input.agreed_due_date);
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM invoices WHERE business_id = $1`, [biz.id]);
  const prefix = biz.name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 3);
  const number = input.imported?.number || `${prefix}/26-27/${String(100 + Number(count?.n ?? 0) + 1).padStart(3, "0")}`;
  const invoiceDate = input.imported?.invoice_date ?? today;
  const invId = id("inv");
  const payTok = token();
  await q(
    `INSERT INTO invoices (id,business_id,buyer_id,number,items,subtotal,gst_rate,gst_amount,total,doc_type,invoice_date,acceptance_date,agreed_due_date,due_date,pay_token,source,transcript,language)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [invId, biz.id, buyer.id, number, JSON.stringify(items), subtotal, gstRate, gstAmount, total, biz.gstin ? "tax_invoice" : "bill_of_supply", invoiceDate, input.acceptance_date, input.agreed_due_date, dueDate, payTok, input.source, input.transcript ?? null, input.language ?? null],
  );
  const steps = ladderFor(invoiceDate, dueDate);
  // An imported invoice joins the ladder where it stands today: the invoice was
  // already sent, older reminders are skipped and only the latest one that has
  // come due goes out, so the buyer gets one message, not a backlog.
  const lastPastMessage = input.imported ? [...steps].reverse().find((st) => st.trigger_date <= today && st.stage !== "invoice_sent" && LADDER.find((l) => l.stage === st.stage)?.kind === "message") : undefined;
  for (const st of steps) {
    const skip = input.imported && st.trigger_date <= today && (st.stage === "invoice_sent" || (LADDER.find((l) => l.stage === st.stage)?.kind === "message" && st !== lastPastMessage));
    await q(`INSERT INTO ladder_steps (id,business_id,invoice_id,stage,seq,trigger_date,status,payload) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [
      id("step"),
      biz.id,
      invId,
      st.stage,
      st.seq,
      st.trigger_date,
      skip ? "skipped" : "pending",
      skip ? JSON.stringify({ imported: true }) : null,
    ]);
  }
  await audit(biz.id, invId, "owner", input.imported ? "invoice.imported" : "invoice.created", { number, total, due_date: dueDate, source: input.source });
  if (!input.imported) await tickInvoice(biz, invId);
  return invId;
}

/**
 * Run every ladder step whose date has arrived. Code decides when; the model
 * only writes the words. Calls, letters and packets wait for the owner.
 */
export async function tickInvoice(biz: Business, invoiceId: string, opts: { defer?: Due[] } = {}) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) return { ran: [] as string[] };
  const today = businessToday(biz);
  const ran: string[] = [];
  if (inv.status === "paid" || inv.status === "stopped") return { ran };
  // A dispute pauses the ladder until the owner resolves it (lib/disputes.ts).
  if (inv.status === "disputed") return { ran };
  // UPI AutoPay (test mode): debit instalments that have fallen due, and send the pre-debit notice.
  if (inv.plan?.length && inv.mandate?.status === "active") {
    const paidNow = round2(inv.total - settlement(inv, today).remaining_principal);
    for (const d of dueDebits(inv.plan, paidNow, today, settlement(inv, today).remaining_principal)) {
      await recordPayment(biz.id, inv.id, d.amount, "agent", d.date, "upi_autopay_test", `${inv.mandate.id}:${d.date}`);
      await audit(biz.id, inv.id, "agent", "mandate.debited", { amount: d.amount, date: d.date, needs_buyer_approval: d.needs_approval, mode: "test" });
      ran.push("autopay_debit");
    }
    const fresh = await getInvoice(biz.id, inv.id);
    if (fresh) Object.assign(inv, fresh);
    if ((inv.status as string) === "paid") return { ran };
    const paidAfter = round2(inv.total - settlement(inv, today).remaining_principal);
    const notice = inv.mandate && noticeDue(inv.plan ?? [], paidAfter, today, inv.mandate.notified ?? []);
    if (notice && inv.mandate) {
      inv.mandate = { ...inv.mandate, notified: [...(inv.mandate.notified ?? []), notice.date] };
      await q(`UPDATE invoices SET mandate = $3 WHERE business_id = $1 AND id = $2`, [biz.id, inv.id, JSON.stringify(inv.mandate)]);
      await audit(biz.id, inv.id, "agent", "mandate.pre_debit_notice", { date: notice.date, amount: round2(notice.paid_target - paidAfter) });
      ran.push("autopay_notice");
    }
  }
  if (inv.plan?.length && (await checkPlan(biz, inv, today))) {
    inv.status = "unpaid";
    ran.push("instalment_missed");
  }
  // A promise date that has passed without payment is a broken promise: log it,
  // count it against the buyer's score, and resume the ladder.
  if (inv.status === "promised" && !inv.plan?.length && inv.promise_date && today > inv.promise_date) {
    await q(`UPDATE invoices SET status = 'unpaid' WHERE id = $1 AND business_id = $2`, [inv.id, biz.id]);
    await audit(biz.id, inv.id, "agent", "promise.broken", { promised: inv.promise_date, buyer_id: inv.buyer_id });
    inv.status = "unpaid";
    ran.push("promise_broken");
  }
  // An open settlement offer holds contact until its date; then it lapses.
  if (offerExpired(inv.offer, today)) {
    const { expireOffer } = await import("./settlement");
    await expireOffer(biz.id, inv.id, inv.offer!, today);
    inv.offer = { ...inv.offer!, status: "expired" };
    ran.push("offer_expired");
  }
  const offerHold = offerOpen(inv.offer, today, settlement(inv, today).remaining_principal);
  // Reminders are collected and sent together, one message per buyer (sendPlanned).
  const defer = opts.defer ?? [];
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const steps = await q<Step>(`SELECT * FROM ladder_steps WHERE invoice_id = $1 AND business_id = $2 AND status = 'pending' AND trigger_date <= $3 ORDER BY seq`, [inv.id, biz.id, today]);
  for (const step of steps) {
    // Keep legal escalation on hold while the buyer is following an agreed plan.
    if (inv.status === "promised" && inv.plan?.length && inv.promise_date && today <= inv.promise_date) continue;
    // A promise to pay pauses message reminders until the promised date passes.
    if (inv.status === "promised" && inv.promise_date && today <= inv.promise_date && ["pre_due_reminder", "due_day_reminder", "firm_reminder", "voice_call"].includes(step.stage)) continue;
    if (offerHold && ["firm_reminder", "voice_call", "demand_letter", "odr_packet"].includes(step.stage)) continue;
    const kind = LADDER.find((l) => l.stage === step.stage)?.kind;
    if (kind === "message") {
      defer.push({ invoiceId: inv.id, buyerId: inv.buyer_id, stepId: step.id, seq: step.seq, stage: step.stage });
    } else {
      await q(`UPDATE ladder_steps SET status = 'ready' WHERE id = $1 AND business_id = $2`, [step.id, biz.id]);
      await audit(biz.id, inv.id, "agent", `step.ready`, { stage: step.stage });
    }
    ran.push(step.stage);
  }
  if (!opts.defer) await sendPlanned(biz, defer);
  const nudged = offerHold ? null : await deadlineNudge(biz, inv, buyer, today);
  if (nudged) ran.push(nudged);
  return { ran };
}

/** Sends at most one buyer-deadline nudge (lib/nudges.ts) for an open invoice. */
async function deadlineNudge(biz: Business, inv: Invoice, buyer: Buyer, today: string): Promise<string | null> {
  const sent = await q<{ stage: string }>(`SELECT stage FROM messages WHERE invoice_id = $1 AND business_id = $2 AND stage LIKE 'deadline:%'`, [inv.id, biz.id]);
  const nudge = pickNudge(inv, buyer.name, today, checkEligibility(biz).eligible, new Set(sent.map((s) => s.stage)));
  if (!nudge) return null;
  const lang = normLang(buyer.language) as Lang;
  const balance = settlement(inv, today).remaining_principal;
  if (!balance) return null;
  const { body, english } = nudgeMessage(nudge, lang, { buyer: buyer.contact_name || buyer.name, supplier: biz.name, number: inv.number, link: payLink(inv.pay_token) }, inv, today);
  const msgId = id("msg");
  const key = nudgeKey(nudge.id, nudge.date);
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp',$4,$5,$6,$7)`, [msgId, biz.id, inv.id, key, buyer.language, body, english]);
  const delivery = await deliverReminder({
    messageId: msgId,
    stage: "deadline_nudge",
    to: buyer.phone,
    optedIn: Boolean(buyer.whatsapp_opt_in_at),
    language: buyer.language,
    params: { buyer: buyer.contact_name || buyer.name, supplier: biz.name, invoice: inv.number, amount: `₹${inr(balance)}`, due: nudge.date, link: payLink(inv.pay_token) },
  });
  await audit(biz.id, inv.id, "agent", "reminder.deadline", { deadline: nudge.id, date: nudge.date, in_days: nudge.in_days, amount: nudge.amount, delivery: delivery.status });
  return key;
}


/** Writes, stores and delivers one ladder reminder for one invoice. */
async function sendLadderMessage(biz: Business, inv: Invoice, buyer: Buyer, step: Step, today: string) {
  const prev = await q<{ body: string }>(`SELECT body FROM messages WHERE invoice_id = $1 AND business_id = $2 AND direction = 'out' ORDER BY created_at`, [inv.id, biz.id]);
  const account = settlement(inv, today);
  const vars = { ...collectionVars(inv, account, buyer.contact_name || buyer.name, biz.name), link: payLink(inv.pay_token) };
  const cost = step.stage === "firm_reminder" ? buyerCost(inv, buyer.name, today, checkEligibility(biz).eligible) : null;
  const leverage = cost?.applies
    ? [cost.headline, ...cost.items.filter((i) => i.status === "now" && (i.id === "s43bh" || i.id === "msme_form_1")).map((i) => i.label)].join(" ")
    : null;
  const draft = await draftReminder(
    { businessId: biz.id, invoiceId: inv.id },
    { stage: step.stage, lang: normLang(buyer.language), vars, previous: prev.map((p) => p.body), leverage },
  );
  // Reminder experiment: one wording variant per buyer, the added line written by code.
  const variant = variantFor(baseId(buyer.id));
  let body = draft.body;
  let english = draft.english;
  // Optional early-payment discount on the first two messages (owner setting, off by default).
  if (step.stage === "invoice_sent" || step.stage === "pre_due_reminder") {
    const limits = validLimits(((biz as Business & { negotiation?: object | null }).negotiation ?? {}) as object);
    const early = earlyDiscountOffer({ total: inv.total, due_date: inv.due_date, status: inv.status, paid_so_far: account.cash_received + account.credited }, today, { pct: limits.early_discount_pct, days_before_due: limits.early_days });
    if (early) {
      body = `${body}\n${earlyDiscountLine(normLang(buyer.language) as Lang, early)}`;
      english = english ? `${english}\n${earlyDiscountLine("en-IN", early)}` : english;
    }
  }
  if (step.stage !== "invoice_sent") {
    const paidRows = await q<{ due_date: string; paid_at: string | null }>(`SELECT due_date, paid_at FROM invoices WHERE business_id = $1 AND status = 'paid'`, [biz.id]);
    const tax = buyerCost(inv, buyer.name, today, checkEligibility(biz).eligible).items.find((i) => i.id === "s43bh");
    const extra = variantLine(variant, normLang(buyer.language) as Lang, { owner: biz.owner_name ?? biz.name, supplier: biz.name, normDays: normDays(paidRows), today, taxCost: tax?.status === "now" ? tax.amount : null });
    if (extra) {
      body = `${body}\n${extra.line}`;
      english = english ? `${english}\n${extra.english}` : english;
    }
  }
  const msgId = id("msg");
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en,variant,sent_on) VALUES ($1,$2,$3,'out','whatsapp',$4,$5,$6,$7,$8,$9)`, [msgId, biz.id, inv.id, step.stage, buyer.language, body, english, step.stage === "invoice_sent" ? null : variant, today]);
  const delivery = await deliverReminder({
    messageId: msgId,
    stage: step.stage,
    to: buyer.phone,
    optedIn: Boolean(buyer.whatsapp_opt_in_at),
    language: buyer.language,
    params: { buyer: vars.buyer, supplier: vars.supplier, invoice: vars.number, amount: `₹${vars.amount}`, due: vars.due, link: vars.link },
  });
  await q(`UPDATE ladder_steps SET status = 'done', done_at = now(), payload = $2 WHERE id = $1 AND business_id = $3`, [step.id, JSON.stringify({ source: draft.source, simulated_channel: "whatsapp" }), biz.id]);
  await audit(biz.id, inv.id, "agent", `reminder.sent`, { stage: step.stage, language: buyer.language, wording: draft.source, delivery: delivery.status });
}

export async function tickAll(biz: Business) {
  const open = await q<{ id: string }>(`SELECT id FROM invoices WHERE business_id = $1 AND status NOT IN ('paid','stopped')`, [biz.id]);
  const results: Record<string, string[]> = {};
  const deferred: Due[] = [];
  for (const inv of open) {
    const { ran } = await tickInvoice(biz, inv.id, { defer: deferred });
    if (ran.length) results[inv.id] = ran;
  }
  await sendPlanned(biz, deferred);
  return results;
}

/** Sends the deferred reminders: one message per buyer (lib/consolidate.ts). */
async function sendPlanned(biz: Business, deferred: Due[]) {
  if (!deferred.length) return;
  const today = businessToday(biz);
  for (const group of planMessages(deferred)) {
    for (const { step, by } of group.superseded) {
      await q(`UPDATE ladder_steps SET status = 'done', done_at = now(), payload = $2 WHERE id = $1`, [step.stepId, JSON.stringify({ superseded_by: by.stage })]);
    }
    const buyer = (await getBuyer(biz.id, group.buyerId))!;
    const pending = await Promise.all(
      group.send.map(async (d) => ({ d, inv: (await getInvoice(biz.id, d.invoiceId))!, step: (await one<Step>(`SELECT * FROM ladder_steps WHERE id = $1 AND business_id = $2`, [d.stepId, biz.id]))! })),
    );
    const items = pending.filter(({ inv }) => inv.status !== "paid" && settlement(inv, today).remaining_principal > 0);
    if (!items.length) continue;
    if (items.length === 1) {
      await sendLadderMessage(biz, items[0].inv, buyer, items[0].step, today);
      continue;
    }
    const lines = items.map(({ inv }) => {
      const s = summarizeInvoice(inv, today);
      return { number: inv.number, balance: s.balance, due: inv.due_date, daysLate: s.days_overdue, link: payLink(inv.pay_token) };
    });
    const lang = normLang(buyer.language) as Lang;
    const { portalLink } = await import("./portal");
    const portal = (await portalLink(biz, buyer.id)).url;
    const body = combinedMessage(lang, { buyer: buyer.contact_name || buyer.name, supplier: biz.name, lines, portal });
    const english = combinedMessage("en-IN", { buyer: buyer.contact_name || buyer.name, supplier: biz.name, lines, portal });
    const groupId = id("grp");
    const msgIds: string[] = [];
    for (const { inv, step } of items) {
      const msgId = id("msg");
      msgIds.push(msgId);
      await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp',$4,$5,$6,$7)`, [msgId, biz.id, inv.id, step.stage, buyer.language, body, english]);
    }
    const total = lines.reduce((s, l) => s + l.balance, 0);
    const delivery = await deliverReminder({
      messageId: msgIds[0],
      stage: "combined_reminder",
      to: buyer.phone,
      optedIn: Boolean(buyer.whatsapp_opt_in_at),
      language: buyer.language,
      params: { buyer: buyer.contact_name || buyer.name, supplier: biz.name, invoice: `${lines.length} invoices`, amount: `₹${inr(total)}`, due: lines.map((l) => l.due).sort()[0], link: portal },
    });
    await q(`UPDATE messages SET delivery = $2 WHERE id = ANY($1::text[])`, [msgIds, JSON.stringify({ ...delivery, combined: groupId, invoices: lines.length })]);
    for (const { inv, step } of items) {
      await q(`UPDATE ladder_steps SET status = 'done', done_at = now(), payload = $2 WHERE id = $1`, [step.id, JSON.stringify({ source: "template", combined: groupId, simulated_channel: "whatsapp" })]);
      await audit(biz.id, inv.id, "agent", "reminder.sent", { stage: step.stage, language: buyer.language, wording: "combined", invoices: lines.length, delivery: delivery.status });
    }
  }
}

export async function setStepStatus(businessId: string, invoiceId: string, stage: Stage, status: string, payload?: unknown) {
  await q(`UPDATE ladder_steps SET status = $4::text, done_at = CASE WHEN $4::text IN ('done','approved') THEN now() ELSE done_at END, payload = COALESCE($5, payload) WHERE business_id = $1 AND invoice_id = $2 AND stage = $3`, [
    businessId,
    invoiceId,
    stage,
    status,
    payload ? JSON.stringify(payload) : null,
  ]);
}

/**
 * Record a payment (full or part). The invoice is paid once its principal is
 * covered; any statutory interest earned stays visible as a claim.
 */
export async function recordPayment(
  businessId: string,
  invoiceId: string,
  amount: number | null,
  actor: string,
  paidOn: string,
  method: string,
  reference?: string,
  terms: { discount?: number; offer?: Offer } = {},
) {
  const inv = await getInvoice(businessId, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (method === "bank") {
    if (inv.payments.some((p) => p.reference === reference)) throw new HttpError(409, "Reference already recorded");
    if (inv.status === "paid") throw new HttpError(409, "Invoice already paid");
    if (paidOn < inv.invoice_date) throw new HttpError(409, "Credit predates the invoice");
  }
  if (inv.status === "paid") return inv;
  // A backdated bank entry or credit must still respect all later receipts.
  const through = inv.payments.reduce((date, p) => p.date > date ? p.date : date, paidOn);
  const { remaining_principal: balance } = settlement(inv, through);
  if (method === "bank" && amount !== null && amount > balance) throw new HttpError(409, "Amount exceeds the current balance");
  const { discount = 0, offer } = terms;
  if (discount && (inv.payments.length || round2((amount ?? 0) + discount) !== balance)) {
    throw new HttpError(409, "The balance changed. Check the discount again.");
  }
  if (offer && (offer.principal !== balance || !offerOpen(inv.offer, paidOn, balance) || inv.offer?.amount !== offer.amount)) {
    throw new HttpError(409, "The settlement offer changed. Check the payment link again.");
  }
  const amt = round2(Math.min(amount ?? balance, balance));
  if (!(amt > 0)) throw new HttpError(400, "Nothing left to pay on this invoice");
  const entry = { amount: amt, date: paidOn, method, reference };
  const payments = [...inv.payments];
  if (discount) payments.push({ amount: discount, date: paidOn, method: "early_discount" });
  payments.push(entry);
  const after = settlement({ ...inv, payments }, through);
  const full = after.remaining_principal === 0;
  const settled = offer ? { received: offer.interest_included, waived: offer.interest_waived, on: paidOn, option: offer.option } : null;
  const nextOffer = inv.offer?.status === "open"
    ? { ...inv.offer, status: offer ? "accepted" : "withdrawn", closed_on: paidOn }
    : inv.offer;
  // Commit cash, credits and any accepted offer together against the same ledger snapshot.
  const updated = await one(
    `UPDATE invoices SET payments = $3, status = $4, paid_at = $5, paid_amount = $6,
       gateway_link_url = NULL, gateway_link_id = NULL, proposal = NULL, offer = $9, interest_settled = $10
     WHERE business_id = $1 AND id = $2 AND payments = $7::jsonb AND status = $8
       AND offer IS NOT DISTINCT FROM $11::jsonb RETURNING id`,
    [businessId, invoiceId, JSON.stringify(payments), full ? "paid" : inv.status, full ? through : null, after.cash_received,
      JSON.stringify(inv.payments), inv.status, nextOffer && JSON.stringify(nextOffer), settled && JSON.stringify(settled), inv.offer && JSON.stringify(inv.offer)],
  );
  if (!updated) throw new HttpError(409, "Invoice changed. Check its balance and try again.");
  if (full) await q(`UPDATE ladder_steps SET status = 'skipped' WHERE business_id = $1 AND invoice_id = $2 AND status IN ('pending','ready')`, [businessId, invoiceId]);
  if (discount) await audit(businessId, invoiceId, "buyer", "invoice.credited", { amount: discount, method: "early_discount" });
  await audit(businessId, invoiceId, actor, isCredit(entry) ? "invoice.credited" : full ? "invoice.paid" : "invoice.part_paid", { amount: amt, balance_after: after.remaining_principal, method, mode: "test" });
  if (offer) await audit(businessId, invoiceId, "buyer", "settlement.accepted", { amount: offer.amount, ...settled });
  else if (inv.offer?.status === "open") await audit(businessId, invoiceId, actor, "settlement.withdrawn", { reason: "balance changed" });
  return getInvoice(businessId, invoiceId);
}

/** Kept for existing callers: full payment. */
export async function markPaid(businessId: string, invoiceId: string, amount: number | null, actor: string, paidOn: string) {
  return recordPayment(businessId, invoiceId, amount, actor, paidOn, actor === "payment_webhook" ? "upi_test" : "recorded_by_owner");
}

/** Instalment plan agreed with the buyer. Amounts must add up to the balance. */
export async function setPlan(biz: Business, invoiceId: string, instalments: { amount: number; date: string }[], actor = "owner") {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") throw new HttpError(409, "Invoice is already paid");
  const today = businessToday(biz);
  const { remaining_principal: balance } = settlement(inv, today);
  const sorted = instalments.map((it) => ({ ...it, amount: round2(it.amount) })).sort((a, b) => a.date.localeCompare(b.date));
  const sum = round2(sorted.reduce((s, i) => s + i.amount, 0));
  if (sum !== balance) throw new HttpError(400, `Instalments add up to ₹${sum}, but the balance is ₹${balance}`);
  if (sorted[0].date < today) throw new HttpError(400, "Instalment dates must be today or later");
  if (sorted[sorted.length - 1].date > addDays(today, 180)) throw new HttpError(400, "Keep the plan within 180 days");
  // paid_target = total that must have been paid by each date, counting earlier payments.
  let target = round2(inv.total - balance);
  const plan: PlanItem[] = sorted.map((it) => ({ ...it, paid_target: Math.round((target += it.amount) * 100) / 100 }));
  await q(`UPDATE invoices SET plan = $3, status = 'promised', promise_date = $4, proposal = NULL WHERE business_id = $1 AND id = $2`, [biz.id, invoiceId, JSON.stringify(plan), plan[0].date]);
  await audit(biz.id, invoiceId, actor, "plan.agreed", { instalments: sorted });
  return getInvoice(biz.id, invoiceId);
}

/** Mark instalments whose date passed while the paid total is short. */
async function checkPlan(biz: Business, inv: Invoice, today: string): Promise<boolean> {
  if (!inv.plan?.length) return false;
  const paid = round2(inv.total - settlement(inv, today).remaining_principal);
  let brokeNow = false;
  const plan = inv.plan.map((it) => {
    if (!it.broken && it.date < today && paid < it.paid_target) {
      brokeNow = true;
      return { ...it, broken: true };
    }
    return it;
  });
  const next = plan.find((it) => it.paid_target > paid && it.date >= today);
  await q(`UPDATE invoices SET plan = $3, promise_date = $4, status = $5 WHERE business_id = $1 AND id = $2`, [
    biz.id,
    inv.id,
    JSON.stringify(plan),
    next?.date ?? inv.promise_date,
    brokeNow ? "unpaid" : inv.status,
  ]);
  if (brokeNow) await audit(biz.id, inv.id, "agent", "promise.broken", { kind: "instalment", buyer_id: inv.buyer_id, paid });
  return brokeNow;
}

export async function dashboard(biz: Business) {
  const today = businessToday(biz);
  const invoices = await listInvoices(biz);
  const open = invoices.filter((i) => i.status !== "paid" && i.balance > 0);
  const paid = invoices.filter((i) => i.status === "paid");
  const costRow = await one<{ usd: number; n: number }>(`SELECT COALESCE(SUM(cost_usd),0) AS usd, count(*)::int AS n FROM ai_events WHERE business_id = $1`, [biz.id]);
  const paidCost = paid.reduce((s, i) => s + i.ai_cost_usd, 0);
  const byBuyer = new Map<string, { buyer_id: string; buyer_name: string; outstanding: number; max_days_overdue: number; invoices: number }>();
  for (const i of open) {
    const cur = byBuyer.get(i.buyer_id) ?? { buyer_id: i.buyer_id, buyer_name: i.buyer_name, outstanding: 0, max_days_overdue: 0, invoices: 0 };
    cur.outstanding = round2(cur.outstanding + i.balance);
    cur.max_days_overdue = Math.max(cur.max_days_overdue, i.days_overdue);
    cur.invoices += 1;
    byBuyer.set(i.buyer_id, cur);
  }
  const recent = await q(`SELECT * FROM audit_log WHERE business_id = $1 ORDER BY id DESC LIMIT 30`, [biz.id]);
  const scores = await buyerScores(biz);
  return {
    business: biz,
    today,
    clock_offset_days: biz.clock_offset_days,
    eligibility: checkEligibility(biz),
    kpis: {
      outstanding: round(open.reduce((s, i) => s + i.balance, 0)),
      overdue: round(open.filter((i) => i.days_overdue > 0).reduce((s, i) => s + i.balance, 0)),
      overdue_count: open.filter((i) => i.days_overdue > 0).length,
      interest_accrued: round(open.reduce((s, i) => s + i.interest_accrued, 0)),
      // Money that came in while Bakaya was chasing it: excludes credit notes and amounts already paid before an import.
      recovered: round(invoices.reduce((sum, i) => {
        const imported = i.payments.filter((p) => p.method === "imported").reduce((total, p) => total + p.amount, 0);
        return sum + i.amount_paid - imported + (i.interest_settled?.received ?? 0);
      }, 0)),
      interest_waived: round(invoices.reduce((s, i) => s + Number(i.interest_settled?.waived ?? 0), 0)),
      disputes_open: open.filter((i) => i.status === "disputed").length,
      part_paid_count: open.filter((i) => i.amount_paid > 0).length,
      recovered_count: paid.length,
      ai_cost_usd: Number(costRow?.usd ?? 0),
      ai_cost_inr: Number(costRow?.usd ?? 0) * usdInr(),
      ai_calls: Number(costRow?.n ?? 0),
      cost_per_recovery_inr: paid.length ? (paidCost * usdInr()) / paid.length : null,
      actions_waiting: open.filter((i) => i.open_action).length,
    },
    buyers: [...byBuyer.values()].map((b) => ({ ...b, score: scores[b.buyer_id] ?? null })).sort((a, b) => b.outstanding - a.outstanding),
    buyer_scores: scores,
    ageing: ageing(invoices, today),
    worklist: buildWorklist(open, scores, today),
    cash_forecast: cashForecast(
      open.map((i) => ({ ...i, buyer_score: scores[i.buyer_id]?.score ?? 60 })),
      today,
    ),
    invoices,
    audit: recent,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Payment-behaviour score per buyer, from this supplier's history only. */
export async function buyerScores(biz: Business): Promise<Record<string, BuyerScore>> {
  const today = businessToday(biz);
  const invs = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1`, [biz.id]);
  const broken = await q<{ buyer_id: string; n: number }>(
    `SELECT detail->>'buyer_id' AS buyer_id, count(*)::int AS n FROM audit_log WHERE business_id = $1 AND action = 'promise.broken' GROUP BY 1`,
    [biz.id],
  );
  const brokenBy = Object.fromEntries(broken.map((b) => [b.buyer_id, Number(b.n)]));
  const by = new Map<string, Invoice[]>();
  for (const i of invs) by.set(i.buyer_id, [...(by.get(i.buyer_id) ?? []), i]);
  return Object.fromEntries([...by.entries()].map(([buyerId, list]) => [buyerId, scoreBuyer(list, brokenBy[buyerId] ?? 0, today)]));
}
