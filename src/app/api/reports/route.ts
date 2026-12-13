import { json, route } from "@/lib/api";
import { collectionReport } from "@/lib/reports";
import { businessToday, listInvoices } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Twelve months of collection trends from this business's own ledger. */
export const GET = route(async (req, { biz }) => {
  const months = Math.min(12, Math.max(3, Number(req.nextUrl.searchParams.get("months")) || 12));
  return json(collectionReport(await listInvoices(biz), businessToday(biz), months));
});
