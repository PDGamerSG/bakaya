import QRCode from "qrcode";
import { publicRoute, rateLimit } from "@/lib/api";
import { one } from "@/lib/db";
import { HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** UPI QR (PNG) for the invoice amount. Payee and amount come from the database. */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "qr", 60);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) throw new HttpError(404, "Not found");
  const inv = await one<{ number: string; total: number; supplier: string; upi_id: string | null; payments: { amount: number }[] }>(
    `SELECT i.number, i.total, i.payments, b.name AS supplier, b.upi_id FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE i.pay_token = $1`,
    [params.token],
  );
  if (!inv || !inv.upi_id) throw new HttpError(404, "Not found");
  const balance = Math.max(0, inv.total - (inv.payments ?? []).reduce((s, p) => s + p.amount, 0));
  const uri = `upi://pay?pa=${encodeURIComponent(inv.upi_id)}&pn=${encodeURIComponent(inv.supplier)}&am=${balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${inv.number}`)}`;
  const png = await QRCode.toBuffer(uri, { type: "png", width: 360, margin: 1, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300" } });
});
