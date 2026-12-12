import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { one } from "@/lib/db";
import { letterHtml } from "@/lib/print";
import { businessToday, getBuyer, getInvoice, HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Printable demand letter on the supplier's letterhead. Unapproved drafts carry a DRAFT watermark. */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const letter = await one<{ body: string; status: string; approved_at: string | null; created_at: string }>(`SELECT body, status, approved_at, created_at FROM letters WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at DESC LIMIT 1`, [biz.id, inv.id]);
  if (!letter) throw new HttpError(404, "No demand letter drafted yet");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  return new NextResponse(letterHtml(biz, buyer, letter, businessToday(biz)), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
});
