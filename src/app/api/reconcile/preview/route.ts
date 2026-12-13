import { createHash } from "node:crypto";
import { body, json, rateLimit, route } from "@/lib/api";
import { proposeWithAdvice } from "@/lib/reconcile-advice";
import { parseStatement, type Credit } from "@/lib/reconcile";
import { listInvoices } from "@/lib/repo";
import { ReconcilePreviewBody } from "@/lib/schemas";

export const POST = route(async (req, { biz }) => {
  rateLimit(req, "reconcile-preview", 10);
  const { csv } = await body(req, ReconcilePreviewBody);
  const { rows, skipped } = parseStatement(csv);
  const invoices = await listInvoices(biz);
  const open = invoices.filter((inv) => inv.balance > 0).map((inv) => ({ ...inv, outstanding: inv.balance }));

  // Don't redirect a previously matched credit to a different open invoice on re-upload.
  const seen = new Set(invoices.flatMap((inv) => inv.payments.filter((p) => p.method === "bank").map((p) => p.reference)));
  const credits: Credit[] = [];
  for (const row of rows) {
    // Some banks leave the reference blank. Use a stable, clearly labelled CSV identifier.
    if (!row.reference || /^(0+|-+|N\/?A)$/i.test(row.reference)) {
      const key = JSON.stringify([row.date, row.amount, row.narration]);
      row.reference = "CSV-" + createHash("sha256").update(key).digest("hex").slice(0, 24);
    }
    if (seen.has(row.reference)) {
      skipped.push({ line: row.line, reason: "Reference already recorded or repeated in this statement" });
      continue;
    }
    seen.add(row.reference);
    credits.push(row);
  }
  return json({ credits, proposals: proposeWithAdvice(credits, open), skipped });
});
