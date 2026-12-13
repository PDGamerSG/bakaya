import { rateLimit, route } from "@/lib/api";
import { download, tallyFor } from "@/lib/exports";
import { TallyQuery } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (req, { biz }) => {
  rateLimit(req, "export-tally", 20);
  const { from, to } = TallyQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  return download(await tallyFor(biz, from, to), "application/xml; charset=utf-8", `bakaya-tally-${from}-${to}.xml`);
});
