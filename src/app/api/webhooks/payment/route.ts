import { json, publicRoute, rateLimit } from "@/lib/api";
import { applyPaymentEvent, verifySignature, type PaymentEvent } from "@/lib/payments";
import { HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/**
 * Payment webhook. Header X-Bakaya-Signature = hex HMAC-SHA256(raw body, PAYMENT_WEBHOOK_SECRET).
 * Unsigned or badly signed requests are rejected before any parsing.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "webhook", 120);
    const raw = await req.text();
    if (raw.length > 10_000) throw new HttpError(413, "Payload too large");
    if (!verifySignature(raw, req.headers.get("x-bakaya-signature"))) throw new HttpError(401, "Invalid signature");
    const ev = JSON.parse(raw) as PaymentEvent;
    if (!["payment_link.paid", "payment_link.partially_paid"].includes(ev.event) || typeof ev.pay_token !== "string" || typeof ev.amount !== "number") throw new HttpError(400, "Unsupported event");
    const inv = await applyPaymentEvent(ev);
    if (!inv) throw new HttpError(404, "Unknown payment link");
    return json({ ok: true });
  },
  { checkOrigin: false },
);
