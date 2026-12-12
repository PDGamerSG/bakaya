import { json, route } from "@/lib/api";
import { buyerOverview } from "@/lib/buyer-workspace";

export const dynamic = "force-dynamic";

export const GET = route<{ id: string }>(async (_req, { biz, params }) => json(await buyerOverview(biz, params.id)));
