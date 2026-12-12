import { body, json, route } from "@/lib/api";
import { one } from "@/lib/db";
import { audit, buyerCreditSnapshot, HttpError } from "@/lib/repo";
import { CreditQuery, CreditTermsBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const GET = route<{ id: string }>(async (req, { biz, params }) => {
  const { amount } = CreditQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  const credit = await buyerCreditSnapshot(biz, params.id);
  return json({ ...credit.check(amount), credit_days: credit.credit_days });
});

export const POST = route<{ id: string }>(async (req, { biz, params }) => {
  const terms = await body(req, CreditTermsBody);
  const updated = await one(
    `UPDATE buyers SET credit_limit = $3, credit_days = $4 WHERE business_id = $1 AND id = $2 RETURNING id`,
    [biz.id, params.id, terms.credit_limit, terms.credit_days],
  );
  if (!updated) throw new HttpError(404, "Buyer not found");
  await audit(biz.id, null, "owner", "buyer.credit_terms", { buyer_id: params.id, ...terms });
  const credit = await buyerCreditSnapshot(biz, params.id);
  return json({ ...credit.check(0), credit_days: credit.credit_days });
});
