import { json, publicRoute, rateLimit } from "@/lib/api";
import { settlement } from "@/lib/legal";
import { offerOpen } from "@/lib/offer-rules";
import { earlyOf, loadPayInvoice, payView } from "@/lib/pay-page";
import { applyPaymentEvent, signPayload, verifySignature, type PaymentEvent } from "@/lib/payments";
import { businessToday, HttpError } from "@/lib/repo";
import { PayBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay-view", 60);
  return json(await payView(params.token));
});

/**
 * Test-mode "Pay now". Builds the same signed event a gateway would send,
 * verifies it through the webhook path, and marks the invoice paid.
 */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay", 10);
  const inv = await loadPayInvoice(params.token);
  if (inv.status === "paid") return json({ ok: true, already_paid: true });
  const today = businessToday(inv);
  const { remaining_principal: balance } = settlement(inv, today);
  if (balance <= 0) return json({ ok: true, already_paid: true });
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
      if (!inv.offer || !offerOpen(inv.offer, today, balance)) throw new HttpError(409, "This offer is no longer open");
      const ev: PaymentEvent = { event: "payment_link.paid", pay_token: params.token, amount: inv.offer.amount, mode: "test", reference: `test_${Date.now().toString(36)}`, offer: true };
      const raw = JSON.stringify(ev);
      if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
      await applyPaymentEvent(ev);
      return json({ ok: true, reference: ev.reference, amount: ev.amount, full: true, settlement: true, interest_waived: inv.offer.interest_waived, mode: "test" });
    }
    if (parsed.data.take_discount) {
      const early = earlyOf(inv, today, balance);
      if (!early) throw new HttpError(409, "The early-payment discount is no longer open");
      const ev: PaymentEvent = { event: "payment_link.paid", pay_token: params.token, amount: early.pay_amount, mode: "test", reference: `test_${Date.now().toString(36)}` };
      const raw = JSON.stringify(ev);
      if (!verifySignature(raw, signPayload(raw))) throw new HttpError(500, "Signature check failed");
      await applyPaymentEvent(ev, early.amount_off);
      return json({ ok: true, reference: ev.reference, amount: early.pay_amount, full: true, discount: early.amount_off, mode: "test" });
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
