import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { compareToInvoice, decodeEinvoiceQr, verifySignature } from "@/lib/einvoice";
import { EinvoiceBody } from "@/lib/schemas";

const business = { gstin: "21ABCDE1234F1ZC" };
const buyer = { gstin: "24AAACS1234B1Z6" };
const invoice = { number: "UT/26-27/014", invoice_date: "2026-12-07", total: 49560.25 };
const fields = {
  SellerGstin: business.gstin,
  BuyerGstin: buyer.gstin,
  DocNo: invoice.number,
  DocTyp: "INV",
  DocDt: "07/12/2026",
  TotInvVal: invoice.total,
  ItemCnt: 2,
  MainHsnCode: "5208",
  Irn: "5aab13df".repeat(8),
  IrnDt: "08/12/2026 10:15:00",
};

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(data: unknown = JSON.stringify(fields), alg = "RS256") {
  const input = `${encode({ alg, typ: "JWT" })}.${encode({ data })}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`;
}

describe("GST e-invoice QR", () => {
  it("decodes nested JSON, object data and numeric strings", () => {
    expect(decodeEinvoiceQr(`  ${token()}\n`)).toEqual(fields);
    expect(decodeEinvoiceQr(token({ ...fields, ItemCnt: "2", MainHsnCode: 5208, TotInvVal: "49560.25" }))).toEqual(fields);
  });

  it("checks the original signed bytes with the configured RSA key", () => {
    const qr = token();
    expect(verifySignature(qr, pem)).toBe("verified");
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey;
    expect(verifySignature(qr, other.export({ type: "spki", format: "pem" }).toString())).toBe("failed");
    const [header, , signature] = qr.split(".");
    // Node's base64url decoder tolerates extra trailing bits.
    const alternateEnd = String.fromCharCode(qr.charCodeAt(qr.length - 1) + 1);
    expect(verifySignature(qr.slice(0, -1) + alternateEnd, pem)).toBe("failed");
    const edited = encode({ data: JSON.stringify({ ...fields, TotInvVal: 1 }) });
    expect(verifySignature(`${header}.${edited}.${signature}`, pem)).toBe("failed");
  });

  it("distinguishes an absent key from a broken key", () => {
    expect(verifySignature(token(), undefined)).toBe("not checked (no IRP public key configured)");
    expect(verifySignature(token(), "bad key")).toBe("failed");
  });

  it("rejects a different declared algorithm even with a valid RSA signature", () => {
    const qr = token(fields, "none");
    expect(decodeEinvoiceQr(qr)).toHaveProperty("error");
    expect(verifySignature(qr, pem)).toBe("failed");
  });

  it("returns clean errors for malformed tokens and missing or invalid data", () => {
    for (const qr of ["garbage", "a.b.c", token("{"), token({}), token({ ...fields, TotInvVal: null })]) {
      expect(decodeEinvoiceQr(qr)).toEqual({ error: expect.stringMatching(/e-invoice QR/) });
    }
    expect(verifySignature("a.b.c", pem)).toBe("failed");
    expect(EinvoiceBody.safeParse({ qr_text: "a".repeat(4001) }).success).toBe(false);
  });

  it("matches the invoice date and accepts differences up to one rupee in either direction", () => {
    for (const offset of [-1, 0, 1]) {
      const checks = compareToInvoice({ ...fields, TotInvVal: invoice.total + offset }, invoice, business, buyer);
      expect(checks).toHaveLength(8);
      expect(checks.filter((c) => !c.pass)).toEqual([]);
    }
  });

  it("flags the wrong number, date and total independently", () => {
    const wrong = { ...fields, DocNo: "UT/26-27/015", DocDt: "12/07/2026", TotInvVal: invoice.total + 1.01 };
    const failed = compareToInvoice(wrong, invoice, business, buyer).filter((c) => !c.pass);
    expect(failed.map((c) => c.check)).toEqual(["Invoice number", "Invoice date", "Invoice total"]);
  });

  it("checks GSTIN equality separately from checksums and rejects a non-hex IRN", () => {
    const wrong = { ...fields, SellerGstin: buyer.gstin, BuyerGstin: "24AAACS1234B1Z0", Irn: "g".repeat(64) };
    const failed = compareToInvoice(wrong, invoice, business, buyer).filter((c) => !c.pass);
    expect(failed.map((c) => c.check)).toEqual(["Seller GSTIN", "Buyer GSTIN", "Buyer GSTIN validity", "IRN format"]);
  });
});
