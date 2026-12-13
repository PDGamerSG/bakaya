import { publicRoute, rateLimit } from "@/lib/api";
import { exportMyData } from "@/lib/privacy";

export const dynamic = "force-dynamic";

/** The buyer downloads what the supplier's Bakaya holds about them (JSON). */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "my-data", 10);
  const data = await exportMyData(params.token);
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="my-data.json"', "Cache-Control": "no-store" },
  });
}, { checkOrigin: false });
