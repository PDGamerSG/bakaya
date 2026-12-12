import { body, json, rateLimit, route } from "@/lib/api";
import { q } from "@/lib/db";
import { compareToInvoice, decodeEinvoiceQr, verifySignature, type EinvoiceResult } from "@/lib/einvoice";
import { audit, getBuyer, getInvoice, HttpError } from "@/lib/repo";
import { EinvoiceBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "einvoice", 20);
  const invoice = await getInvoice(biz.id, params.id);
  if (!invoice) throw new HttpError(404, "Invoice not found");
  const buyer = await getBuyer(biz.id, invoice.buyer_id);
  if (!buyer) throw new HttpError(404, "Buyer not found");

  const { qr_text } = await body(req, EinvoiceBody);
  const fields = decodeEinvoiceQr(qr_text);
  if ("error" in fields) throw new HttpError(400, fields.error);
  const signature = verifySignature(qr_text, process.env.EINVOICE_PUBLIC_KEY);
  const checks = compareToInvoice(fields, invoice, biz, buyer);
  const saved = signature !== "failed" && checks.every((c) => c.pass);
  if (saved) {
    await q("UPDATE invoices SET irn = $1, irn_date = $2 WHERE business_id = $3 AND id = $4", [fields.Irn, fields.IrnDt, biz.id, invoice.id]);
    await audit(biz.id, invoice.id, "owner", "einvoice.checked", { signature, irn: fields.Irn, irn_date: fields.IrnDt });
  }
  return json({ fields, signature, checks, saved } satisfies EinvoiceResult);
});
