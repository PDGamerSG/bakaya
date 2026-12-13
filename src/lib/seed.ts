import { consentScope } from "./cluster";
import { entryHash } from "./audit-chain";
import { renderDemandLetter } from "./demand-letter";
import { normDays, variantFor, variantLine } from "./experiments";
import { buyerCost } from "./insights";
import { ladderFor, type StepStatus } from "./ladder";
import { addDays, checkEligibility, invoiceInterest, round2, settlement, statutoryDueDate } from "./legal";
import { businesses, buyers, demoInvoices, type SandboxTemplate } from "./seed-data";
import { callOpening, templateMessage, type Lang } from "./templates";
import { id, inr, payLink, todayIso, token } from "./util";

export { SANDBOX_TEMPLATES, type SandboxTemplate } from "./seed-data";

type Run = (sql: string, params?: unknown[]) => Promise<unknown[]>;
type Row = Record<string, unknown>;
type Event = { at: string; invoice_id: string | null; actor: string; action: string; detail: Row };

// All rows of a batch have the same keys, defined below. Only seed code supplies
// identifiers. Postgres converts the JSON values to the table's own column types.
async function insert(run: Run, table: string, rows: Row[]) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]).join(",");
  await run(`INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, [JSON.stringify(rows)]);
}

async function historyLog(run: Run, business_id: string, events: Event[], boot: boolean) {
  events.sort((a, b) => a.at.localeCompare(b.at));
  if (!boot) {
    // Sandboxes and resets: one batched write that continues the existing chain.
    const { auditBatch } = await import("./repo");
    await auditBatch(business_id, events);
    return;
  }
  // Initial boot is inside db.ready. Calling audit() here would wait on
  // this very seed. Start each empty ledger with the same canonical hashes.
  await insert(run, "audit_log", initialHistory(business_id, events));
}

function initialHistory(business_id: string, events: Event[]) {
  let previous: string | null = null;
  return events.map((event) => {
    const prev_hash = previous;
    const hash = entryHash(prev_hash, { business_id, ...event });
    previous = hash;
    return { business_id, ...event, created_at: event.at, prev_hash, hash };
  });
}

function callReply(lang: Lang, promise: string | null, reason?: string) {
  if (reason) return [reason, "I’ve recorded the quality issue. We’ll pause reminders while the owner reviews it."];
  if (lang === "hi-IN") return [`हम ${promise} को भुगतान करेंगे।`, "धन्यवाद, तारीख दर्ज कर ली है।"];
  if (lang === "bn-IN") return [`আমরা ${promise} তারিখে পেমেন্ট করব।`, "ধন্যবাদ, তারিখটি লিখে রাখলাম।"];
  return [`We’ll transfer the full amount on ${promise}.`, "Thank you. I’ve recorded the payment date."];
}

/** A sandbox gets its own business, buyer ids, invoice ids and payment links. */
export async function seed(run: Run, opts: { only?: SandboxTemplate; suffix?: string; boot?: boolean } = {}) {
  const today = todayIso();
  const suffix = opts.suffix ? `_${opts.suffix}` : "";
  for (const biz of businesses) {
    if (opts.only && opts.only !== biz.id) continue;
    const business_id = biz.id + suffix;
    const ledger = demoInvoices(biz.id, today);
    const eligible = checkEligibility(biz).eligible;
    const events: Event[] = [];
    const invoices: Row[] = [];
    const messages: Row[] = [];
    const steps: Row[] = [];
    const calls: Row[] = [];
    const letters: Row[] = [];
    const cases: Row[] = [];
    const created_at = `${ledger[0].invoice_date}T08:00:00Z`;
    // Keep businesses.created_at at the actual creation time for sandbox expiry.
    await insert(run, "businesses", [{ ...biz, id: business_id, sandbox_of: suffix ? biz.id : null }]);
    events.push({ at: created_at, invoice_id: null, actor: "system", action: "business.created", detail: { template: biz.id } });
    const customers = buyers[biz.id].map(({ id, name, contact, phone, gstin, address, lang }) => {
      const buyerId = id + suffix;
      events.push({ at: created_at, invoice_id: null, actor: "system", action: "buyer.created", detail: { buyerId, name } });
      return { id: buyerId, business_id, name, contact_name: contact, phone, gstin, address, language: lang, created_at };
    });
    await insert(run, "buyers", customers);

    for (const { buyer, history, callDate, callPromise, ...inv } of ledger) {
      const customer = buyers[biz.id].find((b) => b.id === buyer)!;
      const buyer_id = buyer + suffix;
      const invoice_id = id("inv");
      const ref = { business_id, invoice_id };
      const pay_token = token();
      const language = customer.lang;
      const { number, total, invoice_date, due_date, paid_at } = inv;
      const log = (at: string, actor: string, action: string, detail: Row) => {
        events.push({ at, invoice_id, actor, action, detail });
      };
      const issued = `${invoice_date}T09:00:00Z`;
      invoices.push({
        ...inv, business_id, buyer_id, id: invoice_id, pay_token, doc_type: "tax_invoice",
        language: biz.language, source: "seed", created_at: issued,
      });
      log(issued, "system", "invoice.created", { number, total, due_date, source: "seed" });

      const vars = { buyer: customer.contact, supplier: biz.name, number, amount: inr(total), due: due_date, link: payLink(pay_token) };
      const variant = variantFor(buyer);
      const callId = history.call ? id("call") : null;
      const outcome = inv.dispute ? "dispute" : "promise_to_pay";
      for (const step of ladderFor(invoice_date, due_date)) {
        const { stage, trigger_date } = step;
        const at = `${trigger_date}T10:00:00Z`;
        let status: StepStatus = paid_at ? "skipped" : "pending";
        let payload = null;
        let completedAt = at;
        if (trigger_date <= (paid_at ?? today)) {
          if (stage === "voice_call") {
            if (callId) {
              status = "done";
              payload = { call_id: callId, outcome, promise_date: callPromise };
            } else if (!paid_at && !inv.plan) {
              status = "ready";
              log(at, "agent", "step.ready", { stage });
            }
          } else if (stage === "demand_letter" && inv.status === "unpaid") {
            // An approval records the owner's decision, never proof of dispatch.
            const letter_id = id("let");
            const { payments, interest } = settlement(inv, trigger_date);
            const draft = renderDemandLetter({
              business: biz, buyer: { ...customer, contact_name: customer.contact },
              invoice: inv, today: trigger_date, payments, interest,
            });
            const approved_at = history.legal ? `${trigger_date}T11:00:00Z` : null;
            letters.push({
              ...ref, id: letter_id, body: draft.body, status: approved_at ? "approved" : "draft", created_at: at, approved_at,
            });
            payload = { letter_id };
            status = approved_at ? "approved" : "awaiting_approval";
            log(at, "agent", "letter.drafted", { letter_id, wording: draft.source, interest: interest.interest });
            if (approved_at) {
              completedAt = approved_at;
              log(approved_at, "owner", "letter.approved", { letter_id, delivery: "simulated" });
            }
          } else if (stage === "odr_packet" && inv.status === "unpaid") {
            if (history.legal === "filed") {
              const case_id = id("odr");
              const filed_on = addDays(today, -40);
              const filedAt = `${filed_on}T11:00:00Z`;
              cases.push({ id: case_id, business_id, buyer_id, events: { filed_on }, created_at: filedAt, updated_at: filedAt });
              status = "done";
              payload = { case_id };
              completedAt = `${filed_on}T10:00:00Z`;
              log(completedAt, "owner", "packet.generated", { simulated: true });
              log(filedAt, "owner", "odr.case_updated", { buyer_id, filed_on });
            } else {
              status = "ready";
              log(at, "agent", "step.ready", { stage });
            }
          } else if (stage !== "demand_letter" && stage !== "odr_packet") {
            status = "done";
            const interest = stage === "firm_reminder" ? inr(invoiceInterest(inv, trigger_date).interest) : undefined;
            const text = templateMessage(stage, language, { ...vars, interest });
            const tax = buyerCost({ ...inv, status: "unpaid" }, customer.name, trigger_date, eligible).items.find((i) => i.id === "s43bh");
            const extra = stage === "invoice_sent" ? null : variantLine(variant, language, {
              owner: biz.owner_name, supplier: biz.name, taxCost: tax?.amount ?? null,
              normDays: normDays(ledger.filter((i) => i.paid_at && i.paid_at < trigger_date)),
            });
            const wording = stage === "invoice_sent" ? null : variant;
            messages.push({
              ...ref, id: id("msg"), direction: "out", channel: "whatsapp", stage, language,
              body: extra ? `${text}\n${extra.line}` : text, created_at: at, variant: wording, sent_on: trigger_date,
            });
            log(at, "agent", "reminder.sent", { stage, language, variant: wording, delivery: "simulated" });
          }
        }
        steps.push({ ...ref, ...step, id: id("step"), status, payload, done_at: status === "done" || status === "approved" ? completedAt : null });
      }

      if (history.reply) {
        const at = `${due_date}T11:00:00Z`;
        messages.push({
          ...ref, id: id("msg"), direction: "in", channel: "whatsapp", stage: null, language,
          body: history.reply, created_at: at, variant: null, sent_on: due_date,
        });
        log(at, "buyer", "reply.received", { channel: "whatsapp" });
      }
      if (callId) {
        const start = `${callDate}T10:00:00Z`;
        const reply = `${callDate}T10:00:22Z`;
        const end = `${callDate}T10:00:34Z`;
        const [answer, closing] = callReply(language, callPromise, inv.dispute?.reason);
        const turns = [
          { role: "agent", text: callOpening(language, vars), at: start },
          { role: "buyer", text: answer, at: reply, intent: outcome },
          { role: "agent", text: closing, at: end },
        ];
        calls.push({ ...ref, id: callId, language, turns, status: "ended", outcome, promise_date: callPromise, created_at: start, ended_at: end });
        log(start, "agent", "call.started", { call_id: callId, language, simulated: "seed" });
        if (inv.dispute) log(reply, "buyer", "dispute.opened", { category: inv.dispute.category, channel: "voice_call" });
        if (callPromise) log(reply, "buyer", "promise_to_pay", { date: callPromise, amount: total, via: "voice_call" });
        log(end, "agent", "call.ended", { call_id: callId, outcome, promise_date: callPromise, turns: turns.length });
        if (history.call === "broken" && callPromise) {
          log(`${addDays(callPromise, 1)}T09:00:00Z`, "agent", "promise.broken", { promised: callPromise, buyer_id });
        }
      }
      let balance = total;
      for (const payment of inv.payments) {
        balance = round2(balance - payment.amount);
        const credited = payment.method === "credit_note" || payment.method === "early_discount";
        const action = credited ? "invoice.credited" : balance ? "invoice.part_paid" : "invoice.paid";
        log(`${payment.date}T12:00:00Z`, payment.method === "upi_test" ? "payment_webhook" : "owner", action, {
          ...payment, balance_after: balance, mode: "test",
        });
      }
      if (inv.interest_settled) log(`${paid_at}T12:01:00Z`, "buyer", "settlement.accepted", inv.interest_settled);
      if (inv.plan) log(`${addDays(due_date, 5)}T12:05:00Z`, "owner", "plan.agreed", { instalments: inv.plan });
    }
    await insert(run, "invoices", invoices);
    // These only depend on the invoices, so they share the pool instead of queuing:
    // each insert is a cross-region round trip on the hosted database.
    await Promise.all([
      insert(run, "ladder_steps", steps),
      insert(run, "messages", messages),
      insert(run, "calls", calls),
      insert(run, "letters", letters),
      insert(run, "odr_cases", cases),
      biz.id === "biz_utkal" ? seedCluster(run, business_id, today, events) : Promise.resolve(),
    ]);
    await historyLog(run, business_id, events, opts.boot ?? !opts.only);
  }
}

// Each demo gets a fresh capability and four private ledgers. No synthetic
// business is a sign-in template or a standalone sandbox for quota/expiry.
async function seedCluster(run: Run, owner: string, today: string, events: Event[]) {
  const cluster_id = id("cluster");
  const at = new Date().toISOString();
  const consent = { at, invoice_id: null, actor: "system", action: "cluster.consent", detail: { cluster_id, scope: consentScope, demo: true } };
  events.push({ at, invoice_id: null, actor: "system", action: "cluster.created", detail: { cluster_id } }, consent);
  const weavers = ["Nuapatna Ikat Studio", "Maniabandha Looms", "Athagarh Cotton Weavers", "Banki Handwoven"].map((name) => ({
    id: id("weaver"), name, owner_name: name, city: "Cuttack", state: "Odisha", category: "micro",
    sandbox_of: owner, synthetic_cluster_id: cluster_id,
  }));
  const customers: Row[] = [];
  const invoices: Row[] = [];
  const logs: Row[] = [];
  const [textiles, garments, puri, mahanadi, sutra] = buyers.biz_utkal;
  for (const [index, { id: business_id }] of weavers.entries()) {
    const history: Event[] = [{ at, invoice_id: null, actor: "system", action: "business.created", detail: { cluster_id } }];
    const clients = [textiles, index < 2 ? garments : sutra, index === 0 ? puri : mahanadi].map(({ name, gstin }) => {
      const buyerId = id("buy");
      customers.push({ id: buyerId, business_id, name, gstin });
      history.push({ at, invoice_id: null, actor: "system", action: "buyer.created", detail: { buyerId, name } });
      return buyerId;
    });
    for (const [n, age] of [98, 83, 66, 49, 31, 12].entries()) {
      const invoice_id = id("inv");
      const number = `CHC/${index + 1}/0${n + 1}`;
      const invoice_date = addDays(today, -age + index * 3);
      const agreed_due_date = addDays(invoice_date, 30);
      const { dueDate: due_date } = statutoryDueDate(invoice_date, agreed_due_date);
      const qty = 10 + 3 * index + n;
      const subtotal = qty * 1250;
      const gst_amount = round2(subtotal * 0.05);
      const total = subtotal + gst_amount;
      const paid_at = n === 0 ? addDays(due_date, 6 + index * 4) : null;
      invoices.push({
        id: invoice_id, business_id, buyer_id: clients[n % clients.length], number, pay_token: token(), source: "seed",
        items: [{ description: "Handwoven cotton sarees", qty, unit: "pcs", rate: 1250, amount: subtotal }],
        subtotal, gst_rate: 5, gst_amount, total, invoice_date, acceptance_date: invoice_date, agreed_due_date, due_date,
        status: paid_at ? "paid" : "unpaid", paid_at, paid_amount: paid_at ? total : null,
        payments: paid_at ? [{ date: paid_at, amount: total, method: "upi_test" }] : [],
      });
      history.push({ at, invoice_id, actor: "system", action: "invoice.created", detail: { number, total, due_date, source: "seed" } });
      if (paid_at) history.push({ at, invoice_id, actor: "system", action: "invoice.paid", detail: { amount: total, date: paid_at } });
    }
    logs.push(...initialHistory(business_id, [...history, consent]));
  }
  await insert(run, "clusters", [{ id: cluster_id, name: "Cuttack Handloom Cluster", kind: "weavers_society", district: "Cuttack", token: token(), demo_owner_id: owner }]);
  await insert(run, "businesses", weavers);
  await insert(run, "buyers", customers);
  await insert(run, "invoices", invoices);
  await insert(run, "audit_log", logs);
  await insert(run, "cluster_members", [owner, ...weavers.map((w) => w.id)].map((business_id) => ({
    cluster_id, business_id, consent_at: at, consent_scope: consentScope,
  })));
}
