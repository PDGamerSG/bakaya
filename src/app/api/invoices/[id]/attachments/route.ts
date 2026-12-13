import { createHash } from "node:crypto";
import { json, rateLimit, route } from "@/lib/api";
import { ATTACHMENT_KINDS, MAX_ATTACHMENT_BYTES, sniffMime, type AttachmentKind } from "@/lib/attachment-rules";
import { q } from "@/lib/db";
import { audit, getInvoice, HttpError } from "@/lib/repo";
import { id } from "@/lib/util";

export const dynamic = "force-dynamic";

/** Proof of delivery or acceptance for an invoice (list). */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  if (!(await getInvoice(biz.id, params.id))) throw new HttpError(404, "Invoice not found");
  const rows = await q(`SELECT id, kind, filename, mime, size, sha256, created_at FROM attachments WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at`, [biz.id, params.id]);
  return json({ attachments: rows });
});

/** Upload one file (JPEG, PNG or PDF, up to 1 MB). The type is checked from the bytes; the hash goes into the audit chain. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "attach", 20);
  if (!(await getInvoice(biz.id, params.id))) throw new HttpError(404, "Invoice not found");
  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "other") as AttachmentKind;
  if (!ATTACHMENT_KINDS.includes(kind)) throw new HttpError(400, "Unknown document kind");
  if (!file || typeof file === "string") throw new HttpError(400, "Choose a file");
  if (file.size > MAX_ATTACHMENT_BYTES) throw new HttpError(413, "Keep files under 1 MB (a phone photo or a scanned PDF)");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime) throw new HttpError(415, "Only JPEG, PNG or PDF files");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const filename = (file.name || "document").replace(/[^\w.\- ]+/g, "_").slice(0, 80);
  const attId = id("att");
  await q(`INSERT INTO attachments (id,business_id,invoice_id,kind,filename,mime,size,sha256,data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [attId, biz.id, params.id, kind, filename, mime, bytes.length, sha256, Buffer.from(bytes)]);
  await audit(biz.id, params.id, "owner", "attachment.added", { id: attId, kind, filename, size: bytes.length, sha256 });
  return json({ id: attId, kind, filename, mime, size: bytes.length, sha256 }, 201);
});
