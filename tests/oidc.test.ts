import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkClaims, GITHUB_ISSUER, verifyGithubOidc } from "@/lib/oidc";

const cfg = { audience: "bakaya-cron", repository: "PDGamerSG/bakaya", refs: ["refs/heads/main"] };
const now = 1_800_000_000;
const good = { iss: GITHUB_ISSUER, aud: "bakaya-cron", exp: now + 300, nbf: now - 10, repository: "PDGamerSG/bakaya", ref: "refs/heads/main", event_name: "schedule" };

describe("GitHub OIDC claims", () => {
  it("accepts a scheduled run on main", () => expect(checkClaims(good, now, cfg)).toBeNull());
  it("rejects other repos, branches, audiences, events and expired tokens", () => {
    expect(checkClaims({ ...good, repository: "someone/fork" }, now, cfg)).toBe("repository");
    expect(checkClaims({ ...good, ref: "refs/heads/feature" }, now, cfg)).toBe("ref");
    expect(checkClaims({ ...good, aud: "other" }, now, cfg)).toBe("audience");
    expect(checkClaims({ ...good, event_name: "pull_request" }, now, cfg)).toBe("event");
    expect(checkClaims({ ...good, exp: now - 120 }, now, cfg)).toBe("expired");
    expect(checkClaims({ ...good, iss: "https://evil" }, now, cfg)).toBe("issuer");
  });
});

describe("GitHub OIDC signature", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = (claims: object, key = privateKey, kid = "k1") => {
    const head = `${enc({ alg: "RS256", kid, typ: "JWT" })}.${enc(claims)}`;
    return `${head}.${sign("RSA-SHA256", Buffer.from(head), key).toString("base64url")}`;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("verifies a token signed by a published key and rejects a forged one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }))));
    const t = Math.floor(Date.now() / 1000);
    const claims = { ...good, exp: t + 300, nbf: t - 10 };
    expect(await verifyGithubOidc(jwt(claims), cfg)).toMatchObject({ ok: true });
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    expect(await verifyGithubOidc(jwt(claims, other), cfg)).toEqual({ ok: false, reason: "signature" });
    expect(await verifyGithubOidc(jwt({ ...claims, repository: "x/y" }), cfg)).toEqual({ ok: false, reason: "repository" });
    expect(await verifyGithubOidc("a.b", cfg)).toEqual({ ok: false, reason: "malformed" });
  });
});
