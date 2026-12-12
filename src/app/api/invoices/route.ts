import { z } from "zod";
import { body, json, rateLimit, route } from "@/lib/api";
import { createBuyer, createInvoice, invoiceDetail, listInvoices } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = route(async (_req, { biz }) => json({ invoices: await listInvoices(biz) }));

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const CreateInvoice = z
  .object({
    buyer_id: z.string().nullish(),
    new_buyer: z
      .object({
        name: z.string().min(2).max(200),
        contact_name: z.string().max(120).nullish(),
        phone: z.string().max(30).nullish(),
        gstin: z.string().max(15).nullish(),
        address: z.string().max(400).nullish(),
        language: z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]).nullish(),
      })
      .nullish(),
    items: z
      .array(z.object({ description: z.string().min(1).max(200), qty: z.number().positive().max(1e7), unit: z.string().max(20).default("pcs"), rate: z.number().min(0).max(1e9) }))
      .min(1)
      .max(50),
    gst_rate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]).default(0),
    acceptance_date: date,
    agreed_due_date: date.nullish(),
    source: z.enum(["voice", "manual"]).default("manual"),
    transcript: z.string().max(4000).nullish(),
    language: z.string().max(10).nullish(),
  })
  .refine((v) => v.buyer_id || v.new_buyer, { message: "buyer_id or new_buyer is required" });

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "create", 30);
  const input = await body(req, CreateInvoice);
  const buyerId = input.buyer_id ?? (await createBuyer(biz.id, input.new_buyer!)).id;
  const invoiceId = await createInvoice(biz, {
    buyer_id: buyerId,
    items: input.items,
    gst_rate: input.gst_rate,
    acceptance_date: input.acceptance_date,
    agreed_due_date: input.agreed_due_date ?? null,
    source: input.source,
    transcript: input.transcript,
    language: input.language,
  });
  return json(await invoiceDetail(biz, invoiceId), 201);
});
