import { createHmac, timingSafeEqual } from "node:crypto";

/** Constant-time check of a hex HMAC-SHA256 signature over the raw body. */
export function verifyHexHmac(raw: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(signature.trim());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
