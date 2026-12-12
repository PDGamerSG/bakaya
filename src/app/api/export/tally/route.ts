import { rateLimit, route } from "@/lib/api";
import { q } from "@/lib/db";
import { TallyQuery } from "@/lib/schemas";
import { tallyXml, type TallyInvoice } from "@/lib/tally";

export const dynamic = "force-dynamic";

export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export-tally", 20);
  const { from, to } = TallyQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  const invoices = await q<TallyInvoice>(
    `SELECT i.number, i.invoice_date, i.subtotal, i.gst_amount, i.total, i.payments,
            b.name AS buyer_name, b.gstin AS buyer_gstin
       FROM invoices i JOIN buyers b ON b.id = i.buyer_id AND b.business_id = i.business_id
      WHERE i.business_id = $1 AND (i.invoice_date BETWEEN $2 AND $3 OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(i.payments) p WHERE p->>'date' BETWEEN $2 AND $3
      ))
      ORDER BY i.invoice_date, i.number`,
    [biz.id, from, to],
  );
  return new Response(tallyXml(biz, invoices, from, to), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="bakaya-tally-${from}-${to}.xml"`,
      "Cache-Control": "no-store",
    },
  });
});
