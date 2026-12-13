import { json, publicRoute, rateLimit } from "@/lib/api";
import { portalExport } from "@/lib/portal";

export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "portal-export", 20);
  if (req.nextUrl.searchParams.get("format") !== "csv") return json({ error: "Choose format=csv" }, 400);
  return new Response(await portalExport(params.token), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="invoices.csv"',
      "Cache-Control": "private, no-store",
    },
  });
});
