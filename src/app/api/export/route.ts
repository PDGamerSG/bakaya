import { rateLimit, route } from "@/lib/api";
import { download, ledgerCsv } from "@/lib/exports";

export const dynamic = "force-dynamic";

/** Receivables ledger as CSV for the owner's accountant. */
export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export", 20);
  return download(await ledgerCsv(biz), "text/csv; charset=utf-8", `bakaya-receivables-${new Date().toISOString().slice(0, 10)}.csv`);
});
