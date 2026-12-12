import "server-only";
import { q } from "./db";
import { DEFAULT_LIMITS, isAgreement, planAgreedText, planOfferText, proposePlan, validLimits, type Limits, type Proposal } from "./negotiate";
import { audit, businessToday, setPlan, type Business, type Invoice } from "./repo";
import type { Lang } from "./templates";

export function limitsOf(biz: Business): Limits {
  return validLimits(((biz as Business & { negotiation?: Partial<Limits> | null }).negotiation ?? DEFAULT_LIMITS) as Partial<Limits>);
}

export async function saveLimits(biz: Business, input: Partial<Limits>) {
  const limits = validLimits(input);
  await q(`UPDATE businesses SET negotiation = $2 WHERE id = $1`, [biz.id, JSON.stringify(limits)]);
  await audit(biz.id, null, "owner", "negotiation.limits_set", limits);
  return limits;
}

function balanceOf(inv: Invoice) {
  return Math.round((inv.total - (inv.payments ?? []).reduce((s, p) => s + p.amount, 0)) * 100) / 100;
}

/**
 * Before the model sees the buyer's words: a short yes to an open proposal
 * becomes the instalment plan (the owner pre-approved it through the limits).
 */
export async function acceptIfAgreed(biz: Business, inv: Invoice, utterance: string, lang: Lang, channel: string): Promise<{ reply: string; english: string } | null> {
  const p = inv.proposal;
  if (!p || inv.status === "paid" || !isAgreement(utterance)) return null;
  const today = businessToday(biz);
  if (p.instalments[0].date < today) return null; // stale proposal
  await setPlan(biz, inv.id, p.instalments, "buyer");
  await audit(biz.id, inv.id, "buyer", "negotiation.accepted", { channel, instalments: p.instalments.length });
  return { reply: planAgreedText(lang, p), english: planAgreedText("en-IN", p) };
}

/**
 * After the model classified the turn: when the buyer needs time or offers to
 * pay part, code proposes a plan inside the owner's limits. Returns the text
 * to append to the agent's reply.
 */
export async function proposeIfNeeded(
  biz: Business,
  inv: Invoice,
  turn: { intent: string; promise_amount?: number | null; promise_date?: string | null },
  lang: Lang,
  channel: string,
): Promise<{ text: string; english: string; proposal: Proposal } | null> {
  if (!["needs_time", "partial_payment"].includes(turn.intent) || inv.plan?.length || inv.status === "paid" || inv.status === "disputed") return null;
  const today = businessToday(biz);
  const limits = limitsOf(biz);
  const p = proposePlan(balanceOf(inv), today, limits, { first_amount: turn.promise_amount ?? null, by_date: turn.promise_date ?? null });
  if (!p) return null;
  await q(`UPDATE invoices SET proposal = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, JSON.stringify({ ...p, made_on: today, channel })]);
  await audit(biz.id, inv.id, "agent", "negotiation.proposed", { channel, instalments: p.instalments, clamped: p.clamped, limits });
  return { text: planOfferText(lang, p), english: planOfferText("en-IN", p), proposal: p };
}
