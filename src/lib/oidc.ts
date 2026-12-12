/**
 * Verifies GitHub Actions OIDC tokens, so a scheduled workflow can call the
 * daily tick without any shared secret. GitHub signs a short-lived JWT for the
 * job; we check the signature against GitHub's published keys, then the
 * claims: issuer, audience, expiry, repository and branch.
 *
 * Node's crypto only, no extra dependency. The claim check is pure and tested.
 */
import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

export const GITHUB_ISSUER = "https://token.actions.githubusercontent.com";

export type OidcConfig = { audience: string; repository: string; refs: string[] };

export function oidcConfig(): OidcConfig {
  return {
    audience: process.env.CRON_OIDC_AUDIENCE || "bakaya-cron",
    repository: process.env.CRON_OIDC_REPOSITORY || "PDGamerSG/bakaya",
    refs: (process.env.CRON_OIDC_REFS || "refs/heads/main,refs/heads/release").split(",").map((r) => r.trim()).filter(Boolean),
  };
}

export type Claims = { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; iat?: number; repository?: string; ref?: string; event_name?: string; workflow_ref?: string };

/** Returns null when the claims are acceptable, else the reason. */
export function checkClaims(c: Claims, nowSec: number, cfg: OidcConfig): string | null {
  if (c.iss !== GITHUB_ISSUER) return "issuer";
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(cfg.audience)) return "audience";
  if (typeof c.exp !== "number" || c.exp < nowSec - 30) return "expired";
  if (typeof c.nbf === "number" && c.nbf > nowSec + 30) return "not yet valid";
  if (c.repository !== cfg.repository) return "repository";
  if (!c.ref || !cfg.refs.includes(c.ref)) return "ref";
  if (c.event_name && !["schedule", "workflow_dispatch"].includes(c.event_name)) return "event";
  return null;
}

const b64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

let jwksCache: { at: number; keys: (JsonWebKey & { kid?: string })[] } | null = null;

async function githubKeys(force = false) {
  if (!force && jwksCache && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const res = await fetch(`${GITHUB_ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys: (JsonWebKey & { kid?: string })[] };
  jwksCache = { at: Date.now(), keys: body.keys };
  return body.keys;
}

export async function verifyGithubOidc(token: string, cfg = oidcConfig()): Promise<{ ok: true; claims: Claims } | { ok: false; reason: string }> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  let header: { alg?: string; kid?: string };
  let claims: Claims;
  try {
    header = JSON.parse(b64(parts[0]).toString("utf8"));
    claims = JSON.parse(b64(parts[1]).toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (header.alg !== "RS256" || !header.kid) return { ok: false, reason: "algorithm" };
  let keys = await githubKeys();
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await githubKeys(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return { ok: false, reason: "unknown key" };
  const signed = verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: "jwk" }), b64(parts[2]));
  if (!signed) return { ok: false, reason: "signature" };
  const bad = checkClaims(claims, Math.floor(Date.now() / 1000), cfg);
  return bad ? { ok: false, reason: bad } : { ok: true, claims };
}
