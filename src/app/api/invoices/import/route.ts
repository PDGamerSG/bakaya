import { NextResponse } from "next/server";
import { body, json, rateLimit, route } from "@/lib/api";
import { IMPORT_TEMPLATE } from "@/lib/csv-import";
import { previewImport, runImport } from "@/lib/importer";
import { ImportBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** CSV template with the columns the importer understands. */
export const GET = route(async () => new NextResponse(IMPORT_TEMPLATE, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bakaya-import-template.csv"' } }));

/**
 * Bulk import of existing receivables: `{ csv, dry_run }`. `dry_run` (the
 * default) previews every row with its statutory due date, days overdue and
 * interest, plus row errors. `dry_run: false` creates them; any row error
 * stops the whole import.
 */
export const POST = route(async (req, { biz }) => {
  rateLimit(req, "import", 10);
  const input = await body(req, ImportBody);
  if (input.dry_run) return json(await previewImport(biz, input.csv));
  const out = await runImport(biz, input.csv);
  return json(out, out.errors.length ? 422 : 200);
});
