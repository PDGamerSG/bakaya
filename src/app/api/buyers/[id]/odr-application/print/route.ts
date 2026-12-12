import { NextResponse } from "next/server";
import { rateLimit, route } from "@/lib/api";
import { buildOdrApplication } from "@/lib/odr";
import { odrHtml } from "@/lib/print";

export const dynamic = "force-dynamic";

/** Printable ODR application (items a–h) for every overdue invoice to this buyer. */
export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "odr", 30);
  const app = await buildOdrApplication(biz, params.id);
  return new NextResponse(odrHtml(app as unknown as Parameters<typeof odrHtml>[0]), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
});
