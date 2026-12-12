import type { Extracted } from "./agent";
import { addDays, round2, statutoryDueDate, statutoryInterest } from "./legal";
import { LANGS, templateMessage, type Lang } from "./templates";
import { inr } from "./util";

export { TRY_SAMPLES } from "./try-samples";

export type SalePreview = {
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total: number;
  sale_date: string;
  due_date: string;
  due_rule: string;
  capped: boolean;
  interest: { days_late: number; date: string; interest: number }[];
  reminders: { lang: Lang; name: string; text: string }[];
};

/**
 * Everything the landing box shows after the words are read. Arithmetic, the
 * s.15 due date and the s.16 interest all come from code, never from a model.
 */
export function previewSale(x: Extracted, today: string): SalePreview | null {
  const items = x.items.filter((i) => i.qty > 0 && i.rate > 0);
  if (!items.length) return null;
  const subtotal = round2(items.reduce((s, i) => s + i.qty * i.rate, 0));
  const gstRate = x.gst_rate ?? 0;
  const gstAmount = round2((subtotal * gstRate) / 100);
  const total = round2(subtotal + gstAmount);
  const saleDate = x.delivery_date ?? today;
  const agreed = x.agreed_due_date ?? (x.agreed_credit_days ? addDays(saleDate, x.agreed_credit_days) : null);
  const due = statutoryDueDate(saleDate, agreed);
  const interest = [30, 60, 90].map((d) => {
    const date = addDays(due.dueDate, d);
    return { days_late: d, date, interest: statutoryInterest(total, due.dueDate, date).interest };
  });
  const vars = {
    buyer: x.buyer_contact_name || x.buyer_name || "Sir",
    supplier: "Utkal Handloom Weavers",
    number: "UHW/26-27/101",
    amount: inr(total),
    due: due.dueDate,
    link: "bakaya.pallabdas.me/pay/…",
    interest: inr(interest[0].interest),
  };
  return {
    subtotal,
    gst_rate: gstRate,
    gst_amount: gstAmount,
    total,
    sale_date: saleDate,
    due_date: due.dueDate,
    due_rule: due.rule,
    capped: due.capped,
    interest,
    reminders: LANGS.map((l) => ({ lang: l.code, name: l.name, text: templateMessage("firm_reminder", l.code, vars) })),
  };
}
