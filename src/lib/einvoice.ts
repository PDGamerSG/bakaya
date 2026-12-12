import { createPublicKey, verify } from "node:crypto";
import { z } from "zod";
import { isValidGstin } from "./legal";
import type { Business, Buyer, Invoice } from "./repo";

const numeric = z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number)]).pipe(z.number());
const qrFields = z.object({
  SellerGstin: z.string(),
  BuyerGstin: z.string(),
  DocNo: z.string().min(1),
  DocTyp: z.string().min(1),
  DocDt: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
  TotInvVal: numeric,
  ItemCnt: numeric.pipe(z.int().nonnegative()),
  MainHsnCode: z.union([z.string(), z.int()]).transform(String),
  Irn: z.string(),
  IrnDt: z.string().trim().min(1).max(64).refine((s) => !s.includes("\0")),
});
export type EinvoiceFields = z.infer<typeof qrFields>;

function signedParts(text: string) {
  const parts = text.trim().split(".");
  if (parts.length !== 3 || parts.some((s) => !/^[A-Za-z0-9_-]+$/.test(s))) return null;
  const [header, payload, signature] = parts;
  if (JSON.parse(Buffer.from(header, "base64url").toString("utf8"))?.alg !== "RS256") return null;
  return { header, payload, signature };
}

/** Decoding alone makes no claim about who signed the QR. */
export function decodeEinvoiceQr(text: string): EinvoiceFields | { error: string } {
  try {
    const parts = signedParts(text);
    if (!parts) return { error: "Not a signed e-invoice QR" };
    const { data } = JSON.parse(Buffer.from(parts.payload, "base64url").toString("utf8"));
    const parsed = qrFields.safeParse(typeof data === "string" ? JSON.parse(data) : data);
    if (!parsed.success) return { error: "Missing or invalid e-invoice QR fields" };
    return parsed.data;
  } catch {
    return { error: "Not a signed e-invoice QR" };
  }
}

export function verifySignature(text: string, publicKeyPem?: string) {
  if (!publicKeyPem?.trim()) return "not checked (no IRP public key configured)";
  try {
    const parts = signedParts(text);
    if (!parts) return "failed";
    const key = createPublicKey(publicKeyPem.replace(/\\n/g, "\n"));
    if (key.asymmetricKeyType !== "rsa") return "failed";
    const input = Buffer.from(`${parts.header}.${parts.payload}`);
    const signature = Buffer.from(parts.signature, "base64url");
    if (signature.toString("base64url") !== parts.signature) return "failed";
    return verify("RSA-SHA256", input, key, signature) ? "verified" : "failed";
  } catch {
    return "failed";
  }
}

export function compareToInvoice(
  fields: EinvoiceFields,
  invoice: Pick<Invoice, "number" | "invoice_date" | "total">,
  business: Pick<Business, "gstin">,
  buyer: Pick<Buyer, "gstin">,
) {
  const match = (check: string, actual: string, expected: string | null) => ({
    check,
    pass: actual === expected,
    detail: actual === expected ? actual : `QR shows ${actual || "no value"}. Ledger shows ${expected || "no value"}.`,
  });
  const date = invoice.invoice_date.split("-").reverse().join("/");
  const totalPaise = Math.round(invoice.total * 100);
  return [
    match("Seller GSTIN", fields.SellerGstin, business.gstin),
    match("Buyer GSTIN", fields.BuyerGstin, buyer.gstin),
    match("Invoice number", fields.DocNo, invoice.number),
    match("Invoice date", fields.DocDt, date),
    {
      check: "Invoice total",
      pass: fields.TotInvVal >= (totalPaise - 100) / 100 && fields.TotInvVal <= (totalPaise + 100) / 100,
      detail: `QR ₹${fields.TotInvVal.toFixed(2)} · Invoice ₹${invoice.total.toFixed(2)} · ₹1 tolerance`,
    },
    { check: "Seller GSTIN validity", pass: isValidGstin(fields.SellerGstin), detail: "Format and checksum" },
    { check: "Buyer GSTIN validity", pass: isValidGstin(fields.BuyerGstin), detail: "Format and checksum" },
    { check: "IRN format", pass: /^[a-f0-9]{64}$/i.test(fields.Irn), detail: "64 hexadecimal characters" },
  ];
}

export type EinvoiceResult = {
  fields: EinvoiceFields;
  signature: ReturnType<typeof verifySignature>;
  checks: ReturnType<typeof compareToInvoice>;
  saved: boolean;
};
