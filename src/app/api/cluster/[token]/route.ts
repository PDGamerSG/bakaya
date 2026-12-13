import { json, publicRoute, rateLimit } from "@/lib/api";
import { clusterView } from "@/lib/cluster-data";
import { HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "cluster-view", 60);
  const view = await clusterView(params.token);
  if (!view) throw new HttpError(404, "Cluster not found");
  return json(view);
});
