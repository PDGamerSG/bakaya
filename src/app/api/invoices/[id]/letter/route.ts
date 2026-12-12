import { settlement } from "@/lib/legal";
import { body, json, rateLimit, route } from "@/lib/api";
import { draftDemandLetter } from "@/lib/agent";
import { one, q } from "@/lib/db";
import { audit, businessToday, getBuyer, getInvoice, HttpError, setStepStatus } from "@/lib/repo";
import { id } from "@/lib/util";
import { LetterEditBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Current letter for this invoice (or null). */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  if (!await getInvoice(biz.id, params.id)) throw new HttpError(404, "Invoice not found");
  const letter = await one(`SELECT * FROM letters WHERE business_id = $1 AND invoice_id = $2 ORDER BY created_at DESC LIMIT 1`, [biz.id, params.id]);
  return json({ letter });
});

/** Draft (or redraft) the demand letter. Nothing is sent: the owner must approve. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  rateLimit(req, "letter", 10);
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid") throw new HttpError(409, "Invoice is already paid");
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const today = businessToday(biz);
  const { interest, payments } = settlement(inv, today);
  if (!interest.principal) throw new HttpError(409, "This invoice is already settled.");
  if (interest.daysOverdue <= 0) throw new HttpError(409, "Invoice is not overdue yet");
  const log = await q<{ action: string; detail: unknown; created_at: string }>(`SELECT action, detail, created_at FROM audit_log WHERE business_id = $1 AND invoice_id = $2 ORDER BY id`, [biz.id, inv.id]);
  const draft = await draftDemandLetter(
    { businessId: biz.id, invoiceId: inv.id },
    {
      today,
      business: biz,
      buyer,
      invoice: { number: inv.number, invoice_date: inv.invoice_date, acceptance_date: inv.acceptance_date, due_date: inv.due_date, items: inv.items },
      payments,
      interest,
      history: log.map((l) => `${String(l.created_at).slice(0, 10)} ${l.action} ${JSON.stringify(l.detail ?? "")}`),
    },
  );
  const letterId = id("let");
  await q(`INSERT INTO letters (id,business_id,invoice_id,body) VALUES ($1,$2,$3,$4)`, [letterId, biz.id, inv.id, draft.body]);
  await setStepStatus(biz.id, inv.id, "demand_letter", "awaiting_approval", { letter_id: letterId });
  await audit(biz.id, inv.id, "agent", "letter.drafted", { letter_id: letterId, wording: draft.source, interest: interest.interest });
  return json({ letter: { id: letterId, body: draft.body, status: "draft", source: draft.source }, interest }, 201);
});

/** Owner edits the draft before approving. */
export const PATCH = route<{ id: string }>(async (req, { biz, params }) => {
  const { letter_id, body: text } = await body(req, LetterEditBody);
  const rows = await q(`UPDATE letters SET body = $4 WHERE id = $1 AND business_id = $2 AND invoice_id = $3 AND status = 'draft' RETURNING *`, [letter_id, biz.id, params.id, text]);
  if (!rows.length) throw new HttpError(404, "Draft letter not found");
  await audit(biz.id, params.id, "owner", "letter.edited", { letter_id });
  return json({ letter: rows[0] });
});
