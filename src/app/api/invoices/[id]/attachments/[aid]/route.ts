import { route } from "@/lib/api";
import { one } from "@/lib/db";
import { HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Download one attachment (business-scoped). */
export const GET = route<{ id: string; aid: string }>(async (_req, { biz, params }) => {
  const row = await one<{ filename: string; mime: string; data: Uint8Array }>(
    `SELECT filename, mime, data FROM attachments WHERE business_id = $1 AND invoice_id = $2 AND id = $3`, [biz.id, params.id, params.aid]);
  if (!row) throw new HttpError(404, "Not found");
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mime,
      "Content-Disposition": `attachment; filename="${row.filename.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});
