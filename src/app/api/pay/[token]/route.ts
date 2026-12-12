import { json, publicRoute, rateLimit } from "@/lib/api";
import { one } from "@/lib/db";
import { applyPaymentEvent, signPayload, verifySignature, type PaymentEvent } from "@/lib/payments";
import { HttpError } from "@/lib/repo";
import { PayBody } from "@/lib/schemas";
import { addDays } from "@/lib/legal";
import { offerOpen, type Offer } from "@/lib/offer-rules";
import { todayIso } from "@/lib/util";

export const dynamic = "force-dynamic";

type PublicInvoice = {
  number: string;
  total: number;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  items: unknown;
  invoice_date: string;
  due_date: string;
  status: string;
  paid_at: string | null;
  payments: { amount: number; date: string; method?: string }[];
  dispute: { status: string; category: string; raised_on: string; resolution?: string } | null;
  offer: Offer | null;
  clock_offset_days: number;
  gateway_link_url: string | null;
  supplier: string;
  supplier_city: string | null;
  supplier_gstin: string | null;
  upi_id: string | null;
  buyer: string;
};

async function load(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new HttpError(404, "Not found");
  const inv = await one<PublicInvoice>(
    `SELECT i.number, i.total, i.subtotal, i.gst_rate, i.gst_amount, i.items, i.invoice_date, i.due_date, i.status, i.paid_at, i.payments, i.dispute, i.offer, b.clock_offset_days, i.gateway_link_url,
            b.name AS supplier, b.city AS supplier_city, b.gstin AS supplier_gstin, b.upi_id, y.name AS buyer
       FROM invoices i JOIN businesses b ON b.id = i.business_id JOIN buyers y ON y.id = i.buyer_id
      WHERE i.pay_token = $1`,
    [token],
  );
  if (!inv) throw new HttpError(404, "Not found");
  return inv;
}

/** Buyer-facing invoice (no login; the unguessable token is the capability). Minimal fields only. */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay-view", 60);
  const inv = await load(params.token);
  const balance = balanceOf(inv);
  const upi = inv.upi_id ? `upi://pay?pa=${encodeURIComponent(inv.upi_id)}&pn=${encodeURIComponent(inv.supplier)}&am=${balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${inv.number}`)}` : null;
  const { payments, gateway_link_url, dispute, offer, clock_offset_days, ...pub } = inv;
  const today = addDays(todayIso(), Number(clock_offset_days || 0));
  const credited = Math.round(payments.filter((p) => p.method === "credit_note").reduce((s, p) => s + p.amount, 0) * 100) / 100;
  return json({
    invoice: {
      ...pub,
      amount_paid: Math.round((inv.total - balance - credited) * 100) / 100,
      credited,
      balance,
      part_payments: payments.filter((p) => p.method !== "credit_note").length,
      dispute: dispute ? { status: dispute.status, category: dispute.category, raised_on: dispute.raised_on, resolution: dispute.resolution ?? null } : null,
      offer: offer && offerOpen(offer, today) ? { amount: offer.amount, pay_by: offer.pay_by, interest_waived: offer.interest_waived } : null,
    }, upi_uri: upi, qr_url: `/api/pay/${params.token}/qr`, gateway_url: gateway_link_url, mode: "test" });
});

/**
 * Test-mode "Pay now". Builds the same signed event a gateway would send,
 * verifies it through the webhook path, and marks the invoice paid.
 */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay", 10);
  const inv = await load(params.token);
  if (inv.status === "paid") return json({ ok: true, already_paid: true });
  const balance = balanceOf(inv);
  let amount = balance;
  const raw0 = await req.text();
  if (raw0) {
    let data: unknown;
    try {
      data = JSON.parse(raw0);
    } catch {
      throw new HttpError(400, "Body must be JSON");
    }
    const parsed = PayBody.safeParse(data);
    if (!parsed.success) throw new HttpError(400, "amount must be a positive number");
    if (parsed.data.accept_offer) {
      const today = addDays(todayIso(), Number(inv.clock_offset_days || 0));
      if (!inv.offer || !offerOpen(inv.offer, today)) throw new HttpError(409, "This offer is no longer open");
      const ev: PaymentEvent = { event: "payment_link.paid", pay_token: params.token, amount: inv.offer.amount, mode: "test", reference: `test_${Date.now().toString(36)}`, offer: true };
      const raw = JSON.stringify(ev);
      if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
      await applyPaymentEvent(ev);
      return json({ ok: true, reference: ev.reference, amount: ev.amount, full: true, settlement: true, interest_waived: inv.offer.interest_waived, mode: "test" });
    }
    if (parsed.data.amount) amount = Math.min(Math.round(parsed.data.amount * 100) / 100, balance);
  }
  if (amount < Math.min(100, balance)) throw new HttpError(400, "Minimum part payment is ₹100");
  const ev: PaymentEvent = { event: amount >= balance ? "payment_link.paid" : "payment_link.partially_paid", pay_token: params.token, amount, mode: "test", reference: `test_${Date.now().toString(36)}` };
  const raw = JSON.stringify(ev);
  if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
  await applyPaymentEvent(ev);
  return json({ ok: true, reference: ev.reference, amount, full: ev.event === "payment_link.paid", mode: "test" });
});

function balanceOf(inv: PublicInvoice) {
  const paid = (inv.payments ?? []).reduce((s, p) => s + p.amount, 0);
  return Math.max(0, Math.round((inv.total - paid) * 100) / 100);
}
