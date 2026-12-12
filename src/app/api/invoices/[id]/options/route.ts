import { json, route } from "@/lib/api";
import { isCompany } from "@/lib/insights";
import { settlement } from "@/lib/legal";
import { payOptions } from "@/lib/options";
import { buyerScores, businessToday, getBuyer, getInvoice, HttpError } from "@/lib/repo";

export const dynamic = "force-dynamic";

const clamp = (v: string | null, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Compare waiting, waiving interest, TReDS and MSEFC for one open invoice (estimates). */
export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  const inv = await getInvoice(biz.id, params.id);
  if (!inv) throw new HttpError(404, "Invoice not found");
  const buyer = await getBuyer(biz.id, inv.buyer_id);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const s = settlement(inv, today);
  if (inv.status === "paid" || s.remaining_principal <= 0) return json({ paid: true });
  const score = (await buyerScores(biz))[inv.buyer_id];
  const q = req.nextUrl.searchParams;
  return json(
    payOptions({
      today,
      due_date: inv.due_date,
      principal: s.remaining_principal,
      interest_so_far: s.interest_so_far,
      buyer_score: score?.score ?? null,
      avg_days_late: score ? score.avg_days_late : null,
      is_company: isCompany(buyer.name),
      treds_rate_pct: clamp(q.get("treds_rate"), 5, 20, 10),
      capital_cost_pct: clamp(q.get("capital"), 6, 36, 15),
    }),
  );
});
