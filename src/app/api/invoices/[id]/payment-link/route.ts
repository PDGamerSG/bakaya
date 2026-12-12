import { json, rateLimit, route } from "@/lib/api";
import { createPaymentLink } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

/** Create (or reuse) a Razorpay test-mode payment link for the invoice balance. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "rzp-link", 10);
  return json(await createPaymentLink(biz, params.id), 201);
});
