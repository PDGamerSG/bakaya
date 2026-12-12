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
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
export function inr(n: number): string {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 });
}
