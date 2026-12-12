import { NextResponse } from "next/server";
import { openApiDocument } from "@/lib/openapi";
import { appUrl } from "@/lib/util";

export const dynamic = "force-dynamic";

/** OpenAPI 3.1 document for the API. Public; contains no data. */
export async function GET() {
  return NextResponse.json(openApiDocument(appUrl()), { headers: { "Cache-Control": "public, max-age=300" } });
}
