import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { extractInvoice } from "@/lib/agent";
import { extractByRules, scriptLanguage } from "@/lib/extract-rules";
import { iso } from "@/lib/legal";
import { TryBody } from "@/lib/schemas";
import { previewSale, TRY_SAMPLES } from "@/lib/try-sale";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sample sentences for the landing "Try it" box (public). */
export const GET = publicRoute(async () => json({ samples: TRY_SAMPLES }), { checkOrigin: false });

/**
 * Public, read-only: one spoken sentence to invoice fields, due date, interest
 * and the reminder the buyer would get. Nothing is saved. Uses the model when a
 * key is set and the same rules as intake otherwise.
 */
export const POST = publicRoute(async (req) => {
  rateLimit(req, "try", 15);
  const input = await body(req, TryBody);
  const today = iso(new Date(Date.now() + 330 * 60_000)); // India time
  const args = { transcript: input.transcript, language: input.language ?? scriptLanguage(input.transcript), today, buyers: [], defaultGst: 5 };
  const fromModel = await extractInvoice({ businessId: "biz_utkal" }, args);
  const extracted = fromModel ?? extractByRules(args);
  return json({
    extractor: fromModel?.extractor ?? "rules",
    extracted,
    preview: previewSale(extracted, today),
    today,
  });
});
