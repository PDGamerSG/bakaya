import { json, route } from "@/lib/api";
import { q } from "@/lib/db";
import { experimentResults, type Exposure, type Variant } from "@/lib/experiments";

export const dynamic = "force-dynamic";

/** Reminder wording experiment: paid and replied within 7 days of a reminder, per variant. */
export const GET = route(async (_req, { biz }) => {
  const rows = await q<{ variant: Variant; buyer_id: string; sent_on: string; paid_at: string | null; replied_on: string | null }>(
    `SELECT m.variant, i.buyer_id, m.sent_on, i.paid_at,
       (SELECT min(r.sent_on) FROM messages r WHERE r.invoice_id = m.invoice_id AND r.direction = 'in' AND r.sent_on >= m.sent_on) AS replied_on
     FROM messages m JOIN invoices i ON i.id = m.invoice_id
     WHERE m.business_id = $1 AND m.direction = 'out' AND m.variant IS NOT NULL AND m.sent_on IS NOT NULL`,
    [biz.id],
  );
  const exposures: Exposure[] = rows.map((r) => ({ variant: r.variant, buyer_id: r.buyer_id, sent_on: r.sent_on, paid_on: r.paid_at ? String(r.paid_at).slice(0, 10) : null, replied_on: r.replied_on }));
  return json({
    variants: experimentResults(exposures),
    reminders: exposures.length,
    note: "Each buyer always gets the same wording variant. With few reminders the differences are noise; on demo data they are simulated.",
    evidence: [
      { variant: "owner_name", source: "Karlan, McConnell, Mullainathan, Zinman (NBER w17952): reminders worked when they named the loan officer", url: "https://www.nber.org/papers/w17952" },
      { variant: "social_norm", source: "Hallsworth, List, Metcalfe, Vlaev (NBER w20007): social-norm letters raised on-time tax payment", url: "https://www.nber.org/papers/w20007" },
    ],
  });
});
