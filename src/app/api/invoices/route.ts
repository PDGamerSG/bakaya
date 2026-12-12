import { body, json, rateLimit, route } from "@/lib/api";
import { createBuyer, createInvoice, invoiceDetail, listInvoices } from "@/lib/repo";
import { InvoiceBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = route(async (_req, { biz }) => json({ invoices: await listInvoices(biz) }));

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "create", 30);
  const input = await body(req, InvoiceBody);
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
