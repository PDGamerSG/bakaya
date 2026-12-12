import "server-only";
import { one, q } from "./db";
import { audit, businessToday, getBuyer, getInvoice, HttpError, recordPayment, type Business } from "./repo";
import { addDays, settlement } from "./legal";
import { appUrl, todayIso } from "./util";

/**
 * Razorpay Payment Links (standard links, test mode). Created on demand
 * because test mode allows only 30 links per business. UPI-only links are not
 * available in test mode, so these are standard links that accept part
 * payments (minimum ₹100). Payment state comes back only through the signed
 * webhook (/api/webhooks/razorpay).
 * Docs: https://razorpay.com/docs/api/payments/payment-links/create-standard/
 */
const API = "https://api.razorpay.com/v1";

export function razorpayEnabled() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function auth() {
  return "Basic " + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
}

export async function createPaymentLink(biz: Business, invoiceId: string) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") throw new HttpError(409, "Invoice is already paid");
  const balancePaise = Math.round(settlement(inv, businessToday(biz)).remaining_principal * 100);
  if (balancePaise < 100) throw new HttpError(409, "Balance is below ₹1");
  if (!razorpayEnabled()) throw new HttpError(503, "Razorpay is not configured (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)");
  if (inv.gateway_link_url) return { id: inv.gateway_link_id, short_url: inv.gateway_link_url, reused: true };
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const contact = (buyer.phone ?? "").replace(/[^\d+]/g, "");
  const body = {
    amount: balancePaise,
    currency: "INR",
    accept_partial: balancePaise > 10000,
    ...(balancePaise > 10000 ? { first_min_partial_amount: 10000 } : {}),
    description: `${biz.name}: invoice ${inv.number}`.slice(0, 2048),
    reference_id: `${inv.id}-${balancePaise}`.slice(0, 40),
    customer: { name: buyer.name.slice(0, 100), ...(contact.length >= 8 && contact.length <= 14 ? { contact } : {}), ...(buyer.email ? { email: buyer.email } : {}) },
    notify: { sms: false, email: false }, // Bakaya's ladder sends reminders
    reminder_enable: false,
    notes: { invoice_id: inv.id, business_id: biz.id, pay_token: inv.pay_token },
    callback_url: `${appUrl()}/pay/${inv.pay_token}`,
    callback_method: "get",
    expire_by: Math.floor(Date.parse(`${addDays(todayIso(), 180)}T00:00:00Z`) / 1000),
  };
  const res = await fetch(`${API}/payment_links/`, {
    method: "POST",
    headers: { Authorization: auth(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as { id?: string; short_url?: string; status?: string; error?: { description?: string } };
  if (!res.ok || !data.id || !data.short_url) throw new HttpError(502, `Razorpay: ${data.error?.description ?? res.status}`);
  const saved = await one(
    `UPDATE invoices SET gateway_link_id = $3, gateway_link_url = $4
     WHERE business_id = $1 AND id = $2 AND payments = $5::jsonb RETURNING id`,
    [biz.id, inv.id, data.id, data.short_url, JSON.stringify(inv.payments)],
  );
  if (!saved) throw new HttpError(409, "The balance changed. Create a new payment link.");
  await audit(biz.id, inv.id, "agent", "payment_link.created", { gateway: "razorpay", mode: "test", link_id: data.id, amount: balancePaise / 100 });
  return { id: data.id, short_url: data.short_url, reused: false };
}

type RzpEvent = {
  event: string;
  payload?: {
    payment_link?: { entity?: { id?: string; amount?: number; amount_paid?: number; status?: string; notes?: Record<string, string> | null } };
    payment?: { entity?: { id?: string; amount?: number; method?: string; status?: string } };
  };
};

/** Apply a verified Razorpay webhook event. Returns what happened, for the log. */
export async function applyRazorpayEvent(eventId: string | null, ev: RzpEvent) {
  if (eventId) {
    const seen = await one(`SELECT id FROM webhook_events WHERE id = $1`, [`rzp:${eventId}`]);
    if (seen) return { duplicate: true };
    await q(`INSERT INTO webhook_events (id, source) VALUES ($1, 'razorpay') ON CONFLICT DO NOTHING`, [`rzp:${eventId}`]);
  }
  if (!["payment_link.paid", "payment_link.partially_paid"].includes(ev.event)) return { ignored: ev.event };
  const link = ev.payload?.payment_link?.entity;
  const payment = ev.payload?.payment?.entity;
  const inv = await one<{ id: string; business_id: string; clock_offset_days: number }>(
    `SELECT i.id, i.business_id, b.clock_offset_days FROM invoices i JOIN businesses b ON b.id = i.business_id
      WHERE i.gateway_link_id = $1 OR ($2::text IS NOT NULL AND i.pay_token = $2)`,
    [link?.id ?? "", link?.notes?.pay_token ?? null],
  );
  if (!inv) return { unknown_link: link?.id ?? null };
  const amount = (payment?.amount ?? 0) / 100;
  if (!(amount > 0)) return { no_amount: true };
  const paidOn = addDays(todayIso(), Number(inv.clock_offset_days || 0));
  await recordPayment(inv.business_id, inv.id, amount, "razorpay_webhook", paidOn, payment?.method ? `razorpay_${payment.method}` : "razorpay", payment?.id);
  return { applied: amount, invoice_id: inv.id };
}
