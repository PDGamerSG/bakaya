import { rateLimit, route } from "@/lib/api";
import { q } from "@/lib/db";
import { msme1Csv, msme1Html, msme1Statement, statementEnd, type StatementInvoice } from "@/lib/msme1";
import { businessToday, getBuyer, HttpError } from "@/lib/repo";
import { Msme1Query } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "msme1", 20);
  const buyer = await getBuyer(biz.id, params.id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const { period, format } = Msme1Query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const today = businessToday(biz);
  const end = statementEnd(today, period);
  const invoices = await q<StatementInvoice>(
    `SELECT buyer_id, number, invoice_date, acceptance_date, agreed_due_date, total, payments, paid_at
       FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND invoice_date <= $3
      ORDER BY invoice_date, number`,
    [biz.id, buyer.id, end],
  );
  const statement = msme1Statement({ name: biz.name, udyam_no: biz.udyam_no, today }, buyer, invoices, end);
  if (format === "csv") {
    return new Response(msme1Csv(statement), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bakaya-msme1-${buyer.id}-${end}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(msme1Html(statement), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
});
