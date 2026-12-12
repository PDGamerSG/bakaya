import { json, rateLimit, route } from "@/lib/api";
import { checkExtraction, extractInvoiceFromImage } from "@/lib/agent";
import { addDays, statutoryDueDate } from "@/lib/legal";
import { audit, businessToday, HttpError, listBuyers } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/**
 * Photo of a handwritten bill or delivery challan to a draft invoice.
 * multipart/form-data: image (jpeg/png/webp, max 5 MB), note (optional).
 * Response has the same shape as /api/intake/extract.
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "photo", 20);
  const form = await req.formData();
  const img = form.get("image");
  if (!img || typeof img === "string") throw new HttpError(400, "Missing image file (field 'image')");
  if (img.size > 5 * 1024 * 1024) throw new HttpError(413, "Image too large (max 5 MB)");
  const mediaType = TYPES.find((t) => t === img.type);
  if (!mediaType) throw new HttpError(415, "Use a JPEG, PNG, WebP or GIF image");
  const today = businessToday(biz);
  const buyers = await listBuyers(biz.id);
  const x = await extractInvoiceFromImage(
    { businessId: biz.id },
    {
      imageBase64: Buffer.from(await img.arrayBuffer()).toString("base64"),
      mediaType,
      today,
      buyers: buyers.map((b) => ({ id: b.id, name: b.name })),
      defaultGst: biz.gstin ? 5 : 0,
      note: (form.get("note") as string | null)?.slice(0, 500) ?? null,
    },
  );
  if (!x) throw new HttpError(503, "Could not read the photo right now. Fill the invoice by hand.");
  const checks = checkExtraction(x);
  const matched = x.buyer_match_id ? buyers.find((b) => b.id === x.buyer_match_id) ?? null : null;
  const acceptance = x.delivery_date ?? today;
  const agreed = x.agreed_due_date ?? (x.agreed_credit_days ? addDays(acceptance, x.agreed_credit_days) : null);
  const due = statutoryDueDate(acceptance, agreed);
  const gst = biz.gstin ? (x.gst_rate ?? 5) : 0;
  await audit(biz.id, null, "agent", "photo.extracted", { items: checks.items.length, issues: checks.issues.length });
  return json({
    extracted: x,
    draft: {
      buyer_id: matched?.id ?? null,
      new_buyer: matched ? null : { name: x.buyer_name, contact_name: x.buyer_contact_name, language: x.buyer_language },
      items: checks.items,
      gst_rate: gst,
      subtotal: checks.subtotal,
      gst_amount: Math.round(checks.subtotal * gst) / 100,
      total: Math.round(checks.subtotal * (100 + gst)) / 100,
      acceptance_date: acceptance,
      agreed_due_date: agreed,
      due_date: due.dueDate,
      due_rule: due.rule,
      doc_type: biz.gstin ? "tax_invoice" : "bill_of_supply",
    },
    issues: checks.issues,
    clarifying_question: x.clarifying_question,
  });
});
