import { LANGS } from "./templates";

export const filters = ["Messages", "Calls", "Payments", "Promises", "Disputes", "Legal"] as const;
export type ActivityFilter = (typeof filters)[number];
type Kind = ActivityFilter | "Other";
type Detail = {
  kind?: string; stage?: string; delivery?: string; language?: string; intent?: string; outcome?: string;
  date?: string; promise_date?: string; promised?: string; today?: string;
  amount?: number; total?: number; credit_amount?: number; balance?: number; total_claim?: number;
  received?: number; method?: string; owner_followup?: boolean; wording?: string;
};

export type AuditRow = {
  id: number;
  at: string;
  action: string;
  detail: Detail | null;
  buyer_id?: string | null;
  buyer_name?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_total?: number | null;
  message_id?: string | null;
  body?: string | null;
  language?: string | null;
  combined?: string | null;
};

export function rupees(amount: number) {
  return "₹" + amount.toLocaleString("en-IN", { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export function indiaDay(at: string) {
  return new Date(Date.parse(at) + 330 * 60_000).toISOString().slice(0, 10);
}

export function eventTime(at: string) {
  return new Date(at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
}

function shortDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

const intents: Record<string, string> = {
  already_paid: "Says paid · check bank", partial_payment: "Part payment offered",
  document_request: "Document requested", dispute: "Dispute", needs_time: "Needs more time",
  request_human: "Callback requested", refuse: "Declined to pay", stop: "STOP",
  unclear: "Needs clarification", other: "Other reply", plan_agreed: "Plan agreed",
  paid_on_call: "Paid during call",
};

export function intentLabel(intent?: string | null, date?: string | null) {
  if (intent === "promise_to_pay") return date ? `Promised by ${shortDate(date)}` : "Payment promise";
  return intent && Object.hasOwn(intents, intent) ? intents[intent] : null;
}

type Description = [Kind, string];
const descriptions: Record<string, Description> = {
  "business.created": ["Other", "Business added to the ledger"],
  "buyer.created": ["Other", "Buyer added"],
  "buyer.credit_terms": ["Other", "Credit terms updated"],
  "buyer.risk_checked": ["Other", "Buyer risk note updated"],
  "invoice.created": ["Other", "Invoice created"],
  "invoice.imported": ["Other", "Invoice imported"],
  "invoices.imported": ["Other", "Invoice import completed"],
  "invoice.paid": ["Payments", "Final payment received"],
  "invoice.part_paid": ["Payments", "Part payment received"],
  "invoice.credited": ["Payments", "Credit applied"],
  "payment.reconciled": ["Payments", "Payment matched to bank statement"],
  "payment.claimed_by_buyer": ["Payments", "Buyer says they paid · check the bank"],
  "payment_link.created": ["Payments", "Payment link created"],
  "partial_payment.offered": ["Promises", "Buyer offered a part payment"],
  "plan.agreed": ["Promises", "Instalment plan agreed"],
  "negotiation.limits_set": ["Other", "Instalment limits updated"],
  "negotiation.accepted": ["Promises", "Buyer accepted the instalment proposal"],
  "negotiation.proposed": ["Promises", "Instalment plan proposed"],
  "settlement.offered": ["Payments", "Settlement offer prepared"],
  "settlement.withdrawn": ["Payments", "Settlement offer withdrawn"],
  "settlement.expired": ["Payments", "Settlement offer expired"],
  "settlement.accepted": ["Payments", "Settlement accepted"],
  "statement.created": ["Other", "Account statement prepared"],
  "balance.confirmed": ["Other", "Buyer confirmed the balance"],
  "balance.disputed": ["Disputes", "Buyer disputed the balance"],
  "dispute.opened": ["Disputes", "Dispute opened · reminders paused"],
  "dispute.escalated": ["Disputes", "Dispute escalated"],
  "dispute.resumed": ["Disputes", "Dispute resolved · reminders resumed"],
  "dispute.withdrawn": ["Disputes", "Buyer withdrew the dispute"],
  "dispute.credit_note": ["Disputes", "Dispute resolved with a credit note"],
  "call.started": ["Calls", "Voice call started"],
  "call.turn": ["Calls", "Buyer spoke on the call"],
  "call.ended": ["Calls", "Voice call ended"],
  "call.pay_link_sent": ["Calls", "Payment link shared during the call"],
  "call.paid_during_call": ["Calls", "Buyer paid during the call"],
  human_callback_requested: ["Calls", "Buyer asked for a callback"],
  contact_stopped: ["Calls", "Buyer asked to stop contact"],
  "whatsapp.opt_in": ["Messages", "Buyer opted in to WhatsApp"],
  "whatsapp.opt_out": ["Messages", "Buyer opted out of WhatsApp"],
  "whatsapp.unknown_sender": ["Messages", "WhatsApp message from an unknown sender"],
  "whatsapp.media_received": ["Messages", "Media received · review in WhatsApp"],
  "letter.drafted": ["Legal", "Demand letter drafted for review"],
  "letter.edited": ["Legal", "Demand letter edited"],
  "letter.approved": ["Legal", "Demand letter approved for the owner to send"],
  "packet.generated": ["Legal", "Filing packet generated"],
  "odr.application_prepared": ["Legal", "ODR application prepared"],
  "odr.case_updated": ["Legal", "ODR case updated"],
  "einvoice.checked": ["Other", "E-invoice details recorded"],
  "portal.link_created": ["Other", "Buyer portal link created"],
  "portal.link_rotated": ["Other", "Buyer portal link replaced"],
  "portal.paid": ["Payments", "Payment made through the buyer portal"],
  "voice.cloned": ["Other", "Voice clone created"],
  "voice.deleted": ["Other", "Voice clone removed"],
  "voice_note.transcribed": ["Other", "Voice note transcribed"],
  "voice_note.extracted": ["Other", "Sale details read from a voice note"],
  "photo.extracted": ["Other", "Sale details read from a photo"],
  "lab.audit_tamper": ["Other", "Guard lab simulated a change to the audit log"],
  "cron.tick": ["Other", "Scheduled follow-ups ran"],
};

function describe(action: string, d: Detail, language?: string): Description {
  const label = intentLabel(d.intent ?? d.outcome, d.promise_date);
  if (action === "invoice.paid" || action === "invoice.part_paid" || action === "invoice.credited") {
    if (d.method === "early_discount") return ["Payments", "Early payment discount applied"];
    if (d.method === "credit_note") return ["Payments", "Credit note applied"];
    if (d.method === "imported") return ["Payments", "Past payment imported"];
  }
  switch (action) {
    case "reminder.sent":
    case "message.sent":
    case "reminder.deadline": {
      const subject = action === "message.sent" ? "Message" : action === "reminder.deadline" ? "Deadline reminder"
        : d.stage === "invoice_sent" ? "Invoice message" : d.wording === "combined" ? "Combined reminder"
        : d.stage === "firm_reminder" ? "Firm reminder" : d.stage === "due_day_reminder" ? "Due date reminder"
        : d.stage === "pre_due_reminder" ? "Upcoming payment reminder" : "Reminder";
      const status = d.delivery === "simulated" ? "simulated" : d.delivery === "failed" ? "failed"
        : d.delivery === "skipped" ? "skipped" : "sent";
      return ["Messages", `${subject} ${status}${language ? " in " + language : ""}`];
    }
    case "document.sent": return ["Messages", d.owner_followup ? "Document request needs owner follow-up" : "Document details shared"];
    case "reply.received": return ["Messages", label ? `Buyer replied · ${label}` : "Buyer replied"];
    case "settlement.accepted":
      if (d.received) return ["Payments", `Settlement accepted · ${rupees(d.received)} interest received`];
      return descriptions[action];
    case "promise_to_pay": return ["Promises", d.date ? `Buyer promised payment by ${shortDate(d.date)}` : "Buyer promised payment"];
    case "promise.broken":
      if (d.kind === "instalment") return ["Promises", "Instalment missed"];
      return ["Promises", d.promised ? `Missed payment promised for ${shortDate(d.promised)}` : "Promised payment missed"];
    case "step.ready":
      if (d.stage === "voice_call") return ["Calls", "Ready to call the buyer"];
      if (d.stage === "demand_letter") return ["Legal", "Ready to draft a demand letter"];
      if (d.stage === "odr_packet") return ["Legal", "Ready to prepare the ODR packet"];
      return ["Other", "Follow-up ready for review"];
    case "clock.moved": return ["Other", d.today ? `Demo date moved to ${shortDate(d.today)}` : "Demo date changed"];
    case "call.turn":
    case "call.ended": return ["Calls", descriptions[action][1] + (label ? " · " + label : "")];
    default: return Object.hasOwn(descriptions, action) ? descriptions[action] : ["Other", "Ledger activity recorded"];
  }
}

// Apply the category before pagination. Ready steps depend on their stage,
// and a WhatsApp promise belongs in both Messages and Promises.
export function activityFilter(kind: ActivityFilter) {
  const actions = [
    ...Object.keys(descriptions), "reminder.sent", "message.sent", "reminder.deadline",
    "document.sent", "reply.received", "promise_to_pay", "promise.broken",
  ].filter((action) => describe(action, {})[0] === kind);
  const stages = ["voice_call", "demand_letter", "odr_packet"].filter((stage) => describe("step.ready", { stage })[0] === kind);
  const intents = kind === "Promises" ? ["promise_to_pay"] : kind === "Disputes" ? ["dispute"] : [];
  return { actions, stages, intents };
}

// A bank match, portal payment and call outcome can all describe a receipt
// already recorded against the invoice. Only count the underlying cash once.
export function cashReceipt({ action, detail }: AuditRow) {
  // Settlement amount includes the principal already logged on the invoice.
  if (action === "settlement.accepted") return detail?.received ?? 0;
  if (action !== "invoice.paid" && action !== "invoice.part_paid") return 0;
  if (detail?.method === "credit_note" || detail?.method === "early_discount" || detail?.method === "imported") return 0;
  return detail?.amount ?? 0;
}

export function activityLine(row: AuditRow) {
  const { action, at, id } = row;
  const d = row.detail ?? {};
  const language = LANGS.find((l) => l.code === (row.language ?? d.language))?.name;
  const [kind, line] = describe(action, d, language);
  const amount = action === "settlement.accepted" ? d.amount ?? null
    : action === "reminder.deadline" ? d.balance ?? row.invoice_total ?? null
    : d.amount ?? d.credit_amount ?? d.balance ?? d.total_claim ?? d.total ?? row.invoice_total ?? null;
  const text = row.body?.replace(/https?:\/\/\S+/gi, "[link]").replace(/\s+/g, " ").trim();
  const promise = action === "promise_to_pay" || (action === "reply.received" && d.intent === "promise_to_pay");
  const reminder = (action === "reminder.sent" || action === "reminder.deadline") &&
    d.stage !== "invoice_sent" && d.delivery !== "failed" && d.delivery !== "skipped";
  return {
    id, at, kind, line, amount, language,
    buyer_id: row.buyer_id, buyer_name: row.buyer_name,
    invoice_id: row.invoice_id, invoice_number: row.invoice_number,
    excerpt: text && text.length > 124 ? text.slice(0, 123) + "…" : text,
    reminder: reminder ? row.combined ?? String(id) : null,
    ready: action === "step.ready",
    missed: action === "promise.broken",
    missedInstalment: action === "promise.broken" && d.kind === "instalment",
    promise, received: cashReceipt(row),
  };
}

export type Activity = ReturnType<typeof activityLine>;

export function activitySummary(rows: Activity[]) {
  const reminders = rows.filter((r) => r.reminder);
  const count = new Set(reminders.map((r) => r.reminder)).size;
  const languages = [...new Set(reminders.flatMap((r) => r.language ? [r.language] : []))];
  const promises = rows.filter((r) => r.promise).length;
  const received = rows.reduce((sum, r) => sum + Math.round(r.received * 100), 0) / 100;
  const parts = [];
  if (count) parts.push(`${count} reminder${count === 1 ? "" : "s"}` + (languages.length ? " in " + new Intl.ListFormat("en-IN").format(languages) : ""));
  if (promises) parts.push(`${promises} promise${promises === 1 ? "" : "s"}`);
  if (received) parts.push(`${rupees(received)} received`);
  const missed = rows.filter((r) => r.missed && !r.missedInstalment).length;
  const instalments = rows.filter((r) => r.missedInstalment).length;
  const ready = rows.filter((r) => r.ready).length;
  if (missed) parts.push(`${missed} missed promise${missed === 1 ? "" : "s"}`);
  if (instalments) parts.push(`${instalments} missed instalment${instalments === 1 ? "" : "s"}`);
  if (ready) parts.push(`${ready} follow-up${ready === 1 ? "" : "s"} ready for review`);
  const other = rows.filter((r) => !r.reminder && !r.promise && !r.received && !r.ready && !r.missed).length;
  if (other) parts.push(`${other}${parts.length ? " other" : ""} update${other === 1 ? "" : "s"}`);
  return parts.join(" · ") || "No new activity during this move.";
}
