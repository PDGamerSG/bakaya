import { NextResponse } from "next/server";
import { publicRoute, rateLimit } from "@/lib/api";
import { one } from "@/lib/db";
import { invoiceHtml } from "@/lib/print";
import { getBuyer, HttpError, type Business, type Invoice } from "@/lib/repo";
import { payLink } from "@/lib/util";

export const dynamic = "force-dynamic";

/** Buyer's copy of the invoice (the token is the capability). */
export const GET = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "pay-view", 60);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) throw new HttpError(404, "Not found");
  const inv = await one<Invoice>(`SELECT * FROM invoices WHERE pay_token = $1`, [params.token]);
  if (!inv) throw new HttpError(404, "Not found");
  const biz = (await one<Business>(`SELECT * FROM businesses WHERE id = $1`, [inv.business_id]))!;
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  return new NextResponse(invoiceHtml(biz, buyer, inv, { payUrl: payLink(inv.pay_token) }), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
});
