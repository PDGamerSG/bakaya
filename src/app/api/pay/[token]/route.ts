import { json, publicRoute, rateLimit } from "@/lib/api";
import { one } from "@/lib/db";
import { applyPaymentEvent, signPayload, verifySignature, type PaymentEvent } from "@/lib/payments";
import { HttpError } from "@/lib/repo";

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
  supplier: string;
  supplier_city: string | null;
  supplier_gstin: string | null;
  upi_id: string | null;
  buyer: string;
};

async function load(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new HttpError(404, "Not found");
  const inv = await one<PublicInvoice>(
    `SELECT i.number, i.total, i.subtotal, i.gst_rate, i.gst_amount, i.items, i.invoice_date, i.due_date, i.status, i.paid_at,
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
  const upi = inv.upi_id ? `upi://pay?pa=${encodeURIComponent(inv.upi_id)}&pn=${encodeURIComponent(inv.supplier)}&am=${inv.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${inv.number}`)}` : null;
  return json({ invoice: inv, upi_uri: upi, qr_url: `/api/pay/${params.token}/qr`, mode: "test" });
});

/**
 * Test-mode "Pay now". Builds the same signed event a gateway would send,
 * verifies it through the webhook path, and marks the invoice paid.
 */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay", 10);
  const inv = await load(params.token);
  if (inv.status === "paid") return json({ ok: true, already_paid: true });
  const ev: PaymentEvent = { event: "payment_link.paid", pay_token: params.token, amount: inv.total, mode: "test", reference: `test_${Date.now().toString(36)}` };
  const raw = JSON.stringify(ev);
  if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
  await applyPaymentEvent(ev);
  return json({ ok: true, reference: ev.reference, mode: "test" });
});
