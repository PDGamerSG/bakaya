import "server-only";
import { q } from "./db";
import type { Stage } from "./ladder";

/**
 * WhatsApp Cloud API delivery, built around Meta's rules:
 * - Meta's Business Messaging Policy prohibits debt collection as a business
 *   type. Bakaya therefore never messages as a collector: reminders go from the
 *   supplier's own WhatsApp Business number, about the supplier's own invoice,
 *   as UTILITY templates from Meta's Template Library (PAYMENTS topic:
 *   PAYMENT_DUE_REMINDER, PAYMENT_OVERDUE).
 * - Only to buyers who opted in, with the supplier named at opt-in. STOP
 *   withdraws it.
 * - Messages outside the 24-hour service window must be templates.
 * Without WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID, messages are stored and
 * shown but not delivered (simulated).
 * Docs: developers.facebook.com/documentation/business-messaging/whatsapp
 */
const GRAPH = "https://graph.facebook.com/v27.0";

export function whatsappEnabled() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Stage → approved utility template name (created from the Template Library). */
export type DeliveryStage = Stage | "deadline_nudge" | "settlement_offer" | "combined_reminder";

export const TEMPLATE_FOR: Partial<Record<DeliveryStage, string>> = {
  invoice_sent: process.env.WA_TEMPLATE_INVOICE || "bakaya_invoice_issued",
  pre_due_reminder: process.env.WA_TEMPLATE_DUE || "bakaya_payment_due_reminder",
  due_day_reminder: process.env.WA_TEMPLATE_DUE || "bakaya_payment_due_reminder",
  firm_reminder: process.env.WA_TEMPLATE_OVERDUE || "bakaya_payment_overdue",
  deadline_nudge: process.env.WA_TEMPLATE_DEADLINE || "bakaya_payment_deadline",
  settlement_offer: process.env.WA_TEMPLATE_OFFER || "bakaya_settlement_offer",
  combined_reminder: process.env.WA_TEMPLATE_COMBINED || "bakaya_open_invoices",
};

const WA_LANG: Record<string, string> = { "hi-IN": "hi", "bn-IN": "bn", "en-IN": "en", "od-IN": "or" };

export type Delivery = { channel: "whatsapp"; status: "sent" | "delivered" | "read" | "simulated" | "skipped" | "failed"; status_at?: string; error?: string | null; reason?: string; message_id?: string; template?: string; at: string };

export async function deliverReminder(opts: {
  messageId: string;
  stage: DeliveryStage;
  to: string | null;
  optedIn: boolean;
  language: string;
  params: { buyer: string; supplier: string; invoice: string; amount: string; due: string; link: string };
}): Promise<Delivery> {
  const at = new Date().toISOString();
  const template = TEMPLATE_FOR[opts.stage];
  let d: Delivery;
  if (!whatsappEnabled()) d = { channel: "whatsapp", status: "simulated", reason: "WhatsApp Cloud API not configured", at };
  else if (!opts.optedIn) d = { channel: "whatsapp", status: "skipped", reason: "buyer has not opted in", at };
  else if (!opts.to) d = { channel: "whatsapp", status: "skipped", reason: "no buyer phone", at };
  else if (!template) d = { channel: "whatsapp", status: "skipped", reason: `no template for ${opts.stage}`, at };
  else {
    try {
      const res = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: opts.to.replace(/[^\d]/g, ""),
          type: "template",
          template: {
            name: template,
            language: { code: WA_LANG[opts.language] ?? "en" },
            components: [
              {
                type: "body",
                parameters: [opts.params.buyer, opts.params.supplier, opts.params.invoice, opts.params.amount, opts.params.due, opts.params.link].map((text) => ({ type: "text", text })),
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json()) as { messages?: { id: string }[]; error?: { message?: string } };
      d = res.ok && data.messages?.[0]?.id
        ? { channel: "whatsapp", status: "sent", message_id: data.messages[0].id, template, at }
        : { channel: "whatsapp", status: "failed", reason: data.error?.message ?? String(res.status), template, at };
    } catch (e) {
      d = { channel: "whatsapp", status: "failed", reason: e instanceof Error ? e.message : "error", template, at };
    }
  }
  await q(`UPDATE messages SET delivery = $2 WHERE id = $1`, [opts.messageId, JSON.stringify(d)]);
  return d;
}

