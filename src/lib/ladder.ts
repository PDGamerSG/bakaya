import { addDays } from "./legal";

export function callBlockReason(
  invoice: { status: string; dispute?: { status: string } | null; promise_date: string | null },
  balance: number,
  today: string,
  consentSource: string | null,
) {
  if (invoice.status === "paid" || balance <= 0) return "This invoice is already settled.";
  if (invoice.status === "stopped" || consentSource === "withdrawn: STOP") return "The buyer asked to stop contact.";
  if (invoice.status === "disputed" || invoice.dispute?.status === "open") return "Resolve the open dispute before calling.";
  if (invoice.promise_date && invoice.promise_date > today) return `The buyer promised payment by ${invoice.promise_date}. Wait until then to call.`;
  return null;
}

/**
 * The reminder ladder. Code decides WHEN each step runs (offsets from the
 * statutory due date). The model only decides wording.
 */
export type Stage =
  | "invoice_sent"
  | "pre_due_reminder"
  | "due_day_reminder"
  | "firm_reminder"
  | "voice_call"
  | "demand_letter"
  | "odr_packet";

export const LADDER: { stage: Stage; offset: number; label: string; kind: "message" | "call" | "letter" | "packet" | "info" }[] = [
  { stage: "invoice_sent", offset: Number.NaN, label: "Invoice sent with payment link", kind: "message" },
  { stage: "pre_due_reminder", offset: -3, label: "Polite reminder, 3 days before due", kind: "message" },
  { stage: "due_day_reminder", offset: 0, label: "Due-day reminder", kind: "message" },
  { stage: "firm_reminder", offset: 3, label: "Firm reminder citing MSMED Act s.15–16", kind: "message" },
  { stage: "voice_call", offset: 7, label: "AI voice call to buyer in their language", kind: "call" },
  { stage: "demand_letter", offset: 15, label: "Demand letter drafted for owner approval", kind: "letter" },
  { stage: "odr_packet", offset: 30, label: "MSME ODR filing packet prepared", kind: "packet" },
];

export const STAGE_LABEL: Record<Stage, string> = Object.fromEntries(LADDER.map((l) => [l.stage, l.label])) as Record<Stage, string>;

export function ladderFor(invoiceDate: string, dueDate: string) {
  return LADDER.map((l, seq) => ({
    stage: l.stage,
    seq,
    trigger_date: l.stage === "invoice_sent" ? invoiceDate : addDays(dueDate, l.offset),
  }));
}

/** Step statuses:
 * pending            not yet reached
 * done               message sent / step finished
 * ready              call or packet available; waits for the owner
 * awaiting_approval  demand letter drafted; owner must approve
 * approved           demand letter approved by owner
 * skipped            invoice paid or buyer said STOP before this step
 */
export type StepStatus = "pending" | "done" | "ready" | "awaiting_approval" | "approved" | "skipped";
