import QRCode from "qrcode";
import { publicRoute, rateLimit } from "@/lib/api";
import { one } from "@/lib/db";
import { businessToday, HttpError } from "@/lib/repo";
import { settlement, type Payment } from "@/lib/legal";

export const dynamic = "force-dynamic";

/** UPI QR (PNG) for the invoice amount. Payee and amount come from the database. */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "qr", 60);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) throw new HttpError(404, "Not found");
  const inv = await one<{ number: string; total: number; supplier: string; upi_id: string | null; payments: Payment[]; due_date: string; status: string; clock_offset_days: number }>(
    `SELECT i.number, i.total, i.payments, i.due_date, i.status, b.clock_offset_days, b.name AS supplier, b.upi_id FROM invoices i JOIN businesses b ON b.id = i.business_id WHERE i.pay_token = $1`,
    [params.token],
  );
  if (!inv || !inv.upi_id) throw new HttpError(404, "Not found");
  const { remaining_principal: balance } = settlement(inv, businessToday(inv));
  if (inv.status === "paid" || !balance) throw new HttpError(409, "This invoice is already settled.");
  const uri = `upi://pay?pa=${encodeURIComponent(inv.upi_id)}&pn=${encodeURIComponent(inv.supplier)}&am=${balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${inv.number}`)}`;
  const png = await QRCode.toBuffer(uri, { type: "png", width: 360, margin: 1, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
});
