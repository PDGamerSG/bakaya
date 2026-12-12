import { json, publicRoute, rateLimit } from "@/lib/api";
import { verifyHexHmac } from "@/lib/hmac";
import { applyRazorpayEvent } from "@/lib/razorpay";
import { HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook. X-Razorpay-Signature = hex HMAC-SHA256(raw body,
 * RAZORPAY_WEBHOOK_SECRET). Verified before parsing; duplicate deliveries are
 * dropped by x-razorpay-event-id.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "rzp-webhook", 300);
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, "Webhook not configured");
    const raw = await req.text();
    if (raw.length > 100_000) throw new HttpError(413, "Payload too large");
    if (!verifyHexHmac(raw, req.headers.get("x-razorpay-signature"), secret)) throw new HttpError(401, "Invalid signature");
    const result = await applyRazorpayEvent(req.headers.get("x-razorpay-event-id"), JSON.parse(raw));
    return json({ ok: true, ...result });
  },
  { checkOrigin: false },
);
