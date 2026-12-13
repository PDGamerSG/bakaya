import { json, publicRoute, rateLimit } from "@/lib/api";
import { businessForCa, caSummary } from "@/lib/ca-share";

export const dynamic = "force-dynamic";

/** Read-only summary for the owner's accountant (token link). */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "ca", 60);
  return json(await caSummary(await businessForCa(params.token)));
}, { checkOrigin: false });
