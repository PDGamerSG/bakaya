import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { json, publicRoute, rateLimit } from "@/lib/api";
import { verifyHexHmac } from "@/lib/hmac";
import { HttpError } from "@/lib/repo";
import { applyWhatsappEvents } from "@/lib/wa-inbound";
import { parseWhatsappWebhook } from "@/lib/wa-parse";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Meta's subscription check: echo hub.challenge when the verify token matches. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || "";
  const given = p.get("hub.verify_token") || "";
  const ok = p.get("hub.mode") === "subscribe" && expected.length >= 16 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new NextResponse("Forbidden", { status: 403 });
  return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
}

/**
 * Inbound WhatsApp messages and delivery statuses. X-Hub-Signature-256 =
 * "sha256=" + hex HMAC-SHA256(raw body, WHATSAPP_APP_SECRET), checked before
 * parsing. Replies feed the same pipeline as the simulator; STOP withdraws
 * consent, START gives it.
 */
export const POST = publicRoute(
  async (req) => {
    rateLimit(req, "wa-webhook", 600);
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) throw new HttpError(503, "Webhook not configured");
    const raw = await req.text();
    if (raw.length > 200_000) throw new HttpError(413, "Payload too large");
    const sig = (req.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
    if (!verifyHexHmac(raw, sig, secret)) throw new HttpError(401, "Invalid signature");
    const results = await applyWhatsappEvents(parseWhatsappWebhook(JSON.parse(raw)));
    return json({ ok: true, results });
  },
  { checkOrigin: false },
);
