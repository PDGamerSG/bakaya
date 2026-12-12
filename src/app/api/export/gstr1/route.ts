import { rateLimit, route } from "@/lib/api";
import { q } from "@/lib/db";
import { gstr1, gstr1Csv, type Gstr1Invoice } from "@/lib/gstr1";
import { HttpError } from "@/lib/repo";
import { Gstr1Query } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export-gstr1", 20);
  const { period, format } = Gstr1Query.parse(Object.fromEntries(req.nextUrl.searchParams));
  if (!biz.gstin) throw new HttpError(400, "A supplier GSTIN is required to prepare GSTR-1.");
  const invoices = await q<Gstr1Invoice>(
    `SELECT i.number, i.invoice_date, i.subtotal, i.gst_rate, i.gst_amount, i.total,
            b.gstin AS buyer_gstin, b.address AS buyer_address
       FROM invoices i JOIN buyers b ON b.business_id = i.business_id AND b.id = i.buyer_id
      WHERE i.business_id = $1 AND i.invoice_date LIKE $2
      ORDER BY i.invoice_date, i.number`,
    [biz.id, `${period}-%`],
  );
  const data = gstr1({ gstin: biz.gstin }, invoices, period);
  const csv = format === "csv";
  return new Response(csv ? gstr1Csv(data) : JSON.stringify(data), {
    headers: {
      "Content-Type": csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bakaya-gstr1-${period}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
});
