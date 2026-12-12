import "server-only";
import { timingSafeEqual } from "node:crypto";
import { verifyGithubOidc } from "./oidc";

function secretOk(token: string): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Auth for machine-only routes (daily tick, eval runs): a GitHub Actions OIDC
 * token for this repository's main or release branch, or `CRON_SECRET` if one
 * is set. Returns who called, or null when the bearer token is missing or bad.
 */
export async function machineCaller(req: Request, label: string): Promise<string | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  if (secretOk(token)) return "secret";
  const v = await verifyGithubOidc(token).catch(() => ({ ok: false as const, reason: "verification failed" }));
  if (!v.ok) {
    console.warn(`${label} rejected:`, v.reason);
    return null;
  }
  return `github:${v.claims.workflow_ref ?? v.claims.repository}`;
}
