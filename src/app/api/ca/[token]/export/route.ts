import { publicRoute, rateLimit } from "@/lib/api";
import { businessForCa } from "@/lib/ca-share";
import { download, gstr1For, ledgerCsv, tallyFor } from "@/lib/exports";
import { businessToday, HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The same exports the owner downloads, through the accountant's link. */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "ca-export", 30);
  const biz = await businessForCa(params.token);
  const p = req.nextUrl.searchParams;
  const kind = p.get("kind");
  const today = businessToday(biz);
  if (kind === "ledger") return download(await ledgerCsv(biz), "text/csv; charset=utf-8", `receivables-${today}.csv`);
  if (kind === "tally") {
    const from = p.get("from") ?? `${today.slice(0, 4)}-04-01`;
    const to = p.get("to") ?? today;
    if (!ISO.test(from) || !ISO.test(to) || from > to) throw new HttpError(400, "Use from and to as yyyy-mm-dd");
    return download(await tallyFor(biz, from, to), "application/xml; charset=utf-8", `tally-${from}-${to}.xml`);
  }
  if (kind === "gstr1") {
    const period = p.get("period") ?? "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new HttpError(400, "Use period as yyyy-mm");
    const csv = p.get("format") === "csv";
    return download(await gstr1For(biz, period, csv ? "csv" : "json"), csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8", `gstr1-${period}.${csv ? "csv" : "json"}`);
  }
  throw new HttpError(400, "kind must be ledger, tally or gstr1");
}, { checkOrigin: false });
