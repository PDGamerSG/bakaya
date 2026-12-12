import { randomBytes } from "node:crypto";

export function id(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}
export function token(): string {
  return randomBytes(18).toString("base64url");
}
export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
export function payLink(payToken: string): string {
  return `${appUrl()}/pay/${payToken}`;
}
/** Today's date in India (IST, UTC+5:30), which is the date the law and the owner use. */
export function todayIso(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}
export function inr(n: number): string {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 });
}
