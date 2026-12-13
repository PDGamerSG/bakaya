import { rateLimit, route } from "@/lib/api";
import { download, gstr1For } from "@/lib/exports";
import { Gstr1Query } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export-gstr1", 20);
  const { period, format } = Gstr1Query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const csv = format === "csv";
  return download(await gstr1For(biz, period, csv ? "csv" : "json"), csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8", `bakaya-gstr1-${period}.${format}`);
});
