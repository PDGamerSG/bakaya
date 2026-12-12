import { json, route } from "@/lib/api";
import { dashboard, tickAll } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Dashboard data. Pass ?tick=1 to run due ladder steps first. */
export const GET = route(async (req, { biz }) => {
  if (req.nextUrl.searchParams.get("tick") === "1") await tickAll(biz);
  return json(await dashboard(biz));
});
