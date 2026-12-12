import { cashReceipt, intentLabel, type AuditRow } from "./activity";

export type Conversation = {
  id: string;
  name: string;
  language: string;
  preview: string | null;
  attention: number;
};

type Base = { id: string; invoice_id: string; invoice_number: string; at: string };
export type Message = Base & {
  direction: "in" | "out";
  language: string | null;
  body: string;
  body_en: string | null;
  delivery: string | null;
  combined: string | null;
};
export type Call = Base & {
  turns: { role: "agent" | "buyer"; text: string }[];
  outcome: string | null;
  promise_date: string | null;
  status: string;
};
export type ThreadItem =
  | (Message & { type: "message"; intent: string | null })
  | (Call & { type: "call"; intent: string | null })
  | (Base & { type: "payment"; amount: number; partial: boolean; interest: boolean });

export type Thread = {
  items: ThreadItem[];
  invoice: { id: string; number: string } | null;
};

export function mergeThread(messages: Message[], calls: Call[], events: AuditRow[]): ThreadItem[] {
  const items: ThreadItem[] = [];
  const replies = new Map<string, string | null>();
  for (const event of events) {
    if (event.message_id && event.action === "reply.received") {
      replies.set(event.message_id, intentLabel(event.detail?.intent, event.detail?.promise_date));
    }
    const amount = cashReceipt(event);
    if (amount && event.invoice_id && event.invoice_number) {
      items.push({
        type: "payment", id: `payment-${event.id}`, at: event.at, amount,
        invoice_id: event.invoice_id, invoice_number: event.invoice_number,
        partial: event.action === "invoice.part_paid", interest: event.action === "settlement.accepted",
      });
    }
  }
  // A consolidated WhatsApp message has one stored copy per invoice.
  const combined = new Set<string>();
  for (const m of messages) {
    if (m.combined && combined.has(m.combined)) continue;
    if (m.combined) combined.add(m.combined);
    items.push({ ...m, type: "message", intent: m.direction === "in" ? replies.get(m.id) ?? null : null });
  }
  for (const c of calls) {
    items.push({ ...c, type: "call", intent: intentLabel(c.outcome, c.promise_date) });
  }
  return items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
