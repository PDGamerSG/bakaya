import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { one } from "./db";
import type { Business } from "./repo";

/**
 * Demo sign-in: the visitor picks one of the seeded businesses. The session
 * cookie is HMAC-signed, httpOnly, SameSite=Lax and Secure in production.
 * Every API route resolves the business from this cookie, never from the request
 * body, so one tenant cannot act on another tenant's data.
 */
export const SESSION_COOKIE = "bk_session";
export { DEMO_BUSINESSES } from "./schemas";
import { DEMO_BUSINESSES } from "./schemas";

const g = globalThis as unknown as { __bkSecret?: string };
function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  g.__bkSecret ??= randomBytes(32).toString("hex");
  return g.__bkSecret;
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

// Domain separation keeps read-only cluster links distinct from login cookies.
export function clusterToken(nonce: string): string {
  return `${nonce}.${sign(`cluster:${nonce}`)}`;
}

export function verifyClusterToken(value: string): string | null {
  if (!/^[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const nonce = value.slice(0, 24);
  return timingSafeEqual(Buffer.from(value), Buffer.from(clusterToken(nonce))) ? nonce : null;
}

export function sessionValue(businessId: string): string {
  const issued = Date.now().toString(36);
  const payload = `${businessId}.${issued}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySession(raw: string | undefined): string | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [biz, issued, sig] = parts;
  const expected = Buffer.from(sign(`${biz}.${issued}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const ageMs = Date.now() - parseInt(issued, 36);
  if (!(ageMs >= 0 && ageMs < 7 * 86_400_000)) return null;
  return biz;
}

export async function setSession(businessId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionValue(businessId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 86_400,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentBusiness(): Promise<Business | null> {
  const bizId = verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!bizId) return null;
  // Session and dashboard responses include this object. Keep private embeddings out.
  return one<Business>(
    `SELECT id,name,owner_name,phone,email,address,city,state,udyam_no,category,nic_code,
            gstin,upi_id,language,clock_offset_days,created_at,wa_phone_number_id,sandbox_of,negotiation,udyam_registered_on
       FROM businesses WHERE id = $1`, [bizId],
  );
}
