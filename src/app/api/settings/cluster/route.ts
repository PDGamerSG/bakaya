import { body, json, rateLimit, route } from "@/lib/api";
import { consentScope } from "@/lib/cluster";
import { clusterSettings } from "@/lib/cluster-data";
import { one } from "@/lib/db";
import { audit, HttpError } from "@/lib/repo";
import { ClusterConsentBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { biz }) => json(await clusterSettings(biz.id)));

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "cluster-consent", 30);
  const { share } = await body(req, ClusterConsentBody);
  const cluster = await clusterSettings(biz.id);
  if (!cluster) throw new HttpError(404, "No association assigned");
  // Retain the invitation so only this business can opt back in.
  const scope = share ? consentScope : {};
  const changed = await one(
    `UPDATE cluster_members SET consent_at = CASE WHEN $3 THEN now() ELSE NULL END, consent_scope = $4::jsonb
     WHERE business_id = $1 AND cluster_id = $2
       AND ((consent_at IS NOT NULL) <> $3 OR consent_scope <> $4::jsonb) RETURNING cluster_id`,
    [biz.id, cluster.id, share, JSON.stringify(scope)],
  );
  if (changed) await audit(biz.id, null, "owner", share ? "cluster.consent" : "cluster.left", { cluster_id: cluster.id, scope });
  return json(await clusterSettings(biz.id));
});
