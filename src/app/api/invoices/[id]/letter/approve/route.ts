import { body, json, route } from "@/lib/api";
import { q } from "@/lib/db";
import { audit, HttpError, setStepStatus } from "@/lib/repo";
import { LetterApproveBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Owner approval gate. Nothing with legal weight leaves without this call. */
export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const { letter_id } = await body(req, LetterApproveBody);
  const rows = await q(`UPDATE letters SET status = 'approved', approved_at = now() WHERE id = $1 AND business_id = $2 AND invoice_id = $3 AND status = 'draft' RETURNING *`, [letter_id, biz.id, params.id]);
  if (!rows.length) throw new HttpError(404, "Draft letter not found");
  await setStepStatus(biz.id, params.id, "demand_letter", "approved", { letter_id });
  await audit(biz.id, params.id, "owner", "letter.approved", { letter_id, delivery: "owner sends by email or registered post (simulated)" });
  return json({ letter: rows[0] });
});
