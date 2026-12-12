import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { one } from "./db";
import { addDays } from "./legal";
import { todayIso } from "./util";
import { getInvoice, recordPayment, type Invoice } from "./repo";

/**
 * Test-mode payment rail shaped like a gateway webhook: the event is signed
 * with HMAC-SHA256 over the raw body and verified before anything changes.
 * Swapping in Razorpay's payment_link.paid webhook means changing only the
 * secret and the payload parser.
 */
const g = globalThis as unknown as { __bkWebhook?: string };
export function webhookSecret(): string {
  if (process.env.PAYMENT_WEBHOOK_SECRET) return process.env.PAYMENT_WEBHOOK_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("PAYMENT_WEBHOOK_SECRET must be set in production");
  g.__bkWebhook ??= randomBytes(32).toString("hex");
  return g.__bkWebhook;
}

export function signPayload(raw: string): string {
  return createHmac("sha256", webhookSecret()).update(raw).digest("hex");
}

export function verifySignature(raw: string, signature: string | null): boolean {
  if (!signature) return false;
  const a = Buffer.from(signPayload(raw));
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type PaymentEvent = { event: "payment_link.paid" | "payment_link.partially_paid"; pay_token: string; amount: number; mode: "test"; reference: string; offer?: boolean };

export async function applyPaymentEvent(ev: PaymentEvent) {
  const inv = await one<Invoice & { clock_offset_days: number }>(
    `SELECT i.*, b.clock_offset_days FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE i.pay_token = $1`,
    [ev.pay_token],
  );
  if (!inv) return null;
  const paidOn = addDays(todayIso(), Number(inv.clock_offset_days || 0));
  if (ev.offer) {
    const { payOffer } = await import("./settlement");
    await payOffer(inv.id, ev.amount, paidOn, ev.reference);
    return getInvoice(inv.business_id, inv.id);
  }
  return recordPayment(inv.business_id, inv.id, ev.amount, "payment_webhook", paidOn, "upi_test", ev.reference);
}
