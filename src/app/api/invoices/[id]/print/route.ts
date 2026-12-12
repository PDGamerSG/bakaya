import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { invoiceHtml } from "@/lib/print";
import { getBuyer, getInvoice, HttpError } from "@/lib/repo";
import { payLink } from "@/lib/util";

export const dynamic = "force-dynamic";

/** Printable tax invoice / bill of supply with the MSMED Act payment terms. */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  return new NextResponse(invoiceHtml(biz, buyer, inv, { payUrl: payLink(inv.pay_token) }), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
});
