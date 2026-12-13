import "server-only";
import { buyerBalance } from "./buyer-balance";
import { one } from "./db";
import { isCredit, settlement } from "./legal";
import { earlyDiscountOffer, validLimits } from "./negotiate";
import { offerOpen } from "./offer-rules";
import { businessToday, HttpError, type Invoice } from "./repo";

type PublicInvoice = Pick<Invoice,
  "number" | "total" | "subtotal" | "gst_rate" | "gst_amount" | "items" | "invoice_date" | "due_date" |
  "status" | "paid_at" | "paid_amount" | "interest_settled" | "payments" | "dispute" | "offer" |
  "gateway_link_url" | "plan" | "mandate"
> & {
  clock_offset_days: number;
  negotiation: object | null;
  supplier: string;
  supplier_city: string | null;
  supplier_gstin: string | null;
  upi_id: string | null;
  buyer: string;
  language: string;
  whatsapp_opted_in: boolean;
};

export async function loadPayInvoice(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new HttpError(404, "Not found");
  const inv = await one<PublicInvoice>(
    `SELECT i.number, i.total, i.subtotal, i.gst_rate, i.gst_amount, i.items, i.invoice_date, i.due_date, i.status, i.paid_at, i.paid_amount, i.interest_settled, b.negotiation, i.payments, i.dispute, i.offer, i.plan, i.mandate, b.clock_offset_days, i.gateway_link_url,
            b.name AS supplier, b.city AS supplier_city, b.gstin AS supplier_gstin, b.upi_id, y.name AS buyer, y.language, y.whatsapp_opt_in_at IS NOT NULL AS whatsapp_opted_in
       FROM invoices i JOIN businesses b ON b.id = i.business_id JOIN buyers y ON y.id = i.buyer_id AND y.business_id = i.business_id
      WHERE i.pay_token = $1`,
    [token],
  );
  if (!inv) throw new HttpError(404, "Not found");
  return inv;
}

export function earlyOf(inv: PublicInvoice, today: string, balance: number) {
  const l = validLimits(inv.negotiation ?? {});
  return earlyDiscountOffer({ total: inv.total, due_date: inv.due_date, status: inv.status, paid_so_far: inv.total - balance }, today, { pct: l.early_discount_pct, days_before_due: l.early_days });
}

/** Shared by the page and its public API. Never send the raw ledger or private supplier settings. */
export async function payView(token: string) {
  const inv = await loadPayInvoice(token);
  const today = businessToday(inv);
  const account = settlement(inv, inv.status === "paid" && inv.paid_at ? inv.paid_at : today);
  const { remaining_principal: balance } = account;
  const { dispute, offer } = inv;
  const early = earlyOf(inv, today, balance);
  const upi = inv.upi_id && balance > 0 ? `upi://pay?pa=${encodeURIComponent(inv.upi_id)}&pn=${encodeURIComponent(inv.supplier)}&am=${balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${inv.number}`)}` : null;
  return {
    invoice: {
      number: inv.number, subtotal: inv.subtotal, gst_rate: inv.gst_rate, gst_amount: inv.gst_amount, items: inv.items,
      invoice_date: inv.invoice_date, due_date: inv.due_date, status: inv.status, paid_at: inv.paid_at,
      supplier: inv.supplier, supplier_city: inv.supplier_city, supplier_gstin: inv.supplier_gstin, upi_id: inv.upi_id,
      buyer: inv.buyer, language: inv.language, whatsapp_opted_in: inv.whatsapp_opted_in,
      ...buyerBalance(inv, account),
      part_payments: account.payments.filter((p) => !isCredit(p)).length,
      dispute: dispute ? { status: dispute.status, category: dispute.category, raised_on: dispute.raised_on, resolution: dispute.resolution ?? null } : null,
      offer: offer && offerOpen(offer, today, balance) ? { amount: offer.amount, pay_by: offer.pay_by, interest_waived: offer.interest_waived } : null,
      early_discount: early ? { pct: early.pct, pay_by: early.pay_by, amount_off: early.amount_off, pay_amount: early.pay_amount } : null,
      plan: inv.plan?.length ? inv.plan.map((p) => ({ date: p.date, amount: p.amount, broken: !!p.broken })) : null,
      autopay: inv.mandate ? { status: inv.mandate.status, since: inv.mandate.created_at } : null,
    },
    upi_uri: upi,
    qr_url: `/api/pay/${token}/qr`,
    gateway_url: inv.gateway_link_url,
    mode: "test",
  };
}

export type PayData = Awaited<ReturnType<typeof payView>>;
