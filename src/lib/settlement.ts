import "server-only";
import { q } from "./db";
import { round2, settlement } from "./legal";
import { settlementBand } from "./insights";
import { offerMessage, offerOpen, splitOfferPayment, type Offer } from "./offer-rules";
import { audit, businessToday, getBuyer, getInvoice, HttpError, recordPayment, type Business, type Invoice } from "./repo";
import { normLang } from "./templates";
import { deliverReminder } from "./whatsapp";
import { id, payLink } from "./util";

/** Owner sends a settlement offer from one of the bands. Replaces any open offer. */
export async function makeOffer(biz: Business, invoiceId: string, option: "fast" | "middle") {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "paid" || inv.status === "stopped") throw new HttpError(409, "Invoice is closed");
  if (inv.status === "disputed") throw new HttpError(409, "Resolve the dispute first");
  const today = businessToday(biz);
  const band = settlementBand(inv, today);
  if (!band) throw new HttpError(409, "Offers are for overdue invoices only");
  const opt = band.options.find((o) => o.id === option)!;
  const full = band.options.find((o) => o.id === "full")!;
  const principal = band.options.find((o) => o.id === "fast")!.amount;
  const offer: Offer = {
    option,
    principal,
    interest_included: round2(opt.amount - principal),
    interest_waived: round2(full.amount - opt.amount),
    amount: opt.amount,
    pay_by: opt.pay_by!,
    made_on: today,
    status: "open",
  };
  await q(`UPDATE invoices SET offer = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, JSON.stringify(offer)]);
  const buyer = (await getBuyer(biz.id, inv.buyer_id))!;
  const body = offerMessage(normLang(buyer.language), { buyer: buyer.contact_name || buyer.name, supplier: biz.name, number: inv.number, amount: offer.amount, waived: offer.interest_waived, payBy: offer.pay_by, link: payLink(inv.pay_token) });
  const english = offerMessage("en-IN", { buyer: buyer.contact_name || buyer.name, supplier: biz.name, number: inv.number, amount: offer.amount, waived: offer.interest_waived, payBy: offer.pay_by, link: payLink(inv.pay_token) });
  const msgId = id("msg");
  await q(`INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,body_en) VALUES ($1,$2,$3,'out','whatsapp','settlement_offer',$4,$5,$6)`, [msgId, biz.id, inv.id, buyer.language, body, english]);
  const delivery = await deliverReminder({
    messageId: msgId,
    stage: "settlement_offer",
    to: buyer.phone,
    optedIn: Boolean(buyer.whatsapp_opt_in_at),
    language: buyer.language,
    params: { buyer: buyer.contact_name || buyer.name, supplier: biz.name, invoice: inv.number, amount: `₹${offer.amount.toLocaleString("en-IN")}`, due: offer.pay_by, link: payLink(inv.pay_token) },
  });
  await audit(biz.id, inv.id, "owner", "settlement.offered", { option, amount: offer.amount, waived: offer.interest_waived, pay_by: offer.pay_by, delivery: delivery.status });
  return offer;
}

export async function withdrawOffer(biz: Business, invoiceId: string) {
  const inv = await getInvoice(biz.id, invoiceId);
  if (!inv?.offer || inv.offer.status !== "open") throw new HttpError(409, "No open offer");
  const today = businessToday(biz);
  await q(`UPDATE invoices SET offer = $3 WHERE id = $1 AND business_id = $2`, [inv.id, biz.id, JSON.stringify({ ...inv.offer, status: "withdrawn", closed_on: today })]);
  await audit(biz.id, inv.id, "owner", "settlement.withdrawn", {});
}

/** Called by the tick: an offer past its date lapses and the full claim stands. */
export async function expireOffer(businessId: string, invoiceId: string, offer: Offer, today: string) {
  await q(`UPDATE invoices SET offer = $3 WHERE id = $1 AND business_id = $2`, [invoiceId, businessId, JSON.stringify({ ...offer, status: "expired", closed_on: today })]);
  await audit(businessId, invoiceId, "agent", "settlement.expired", { pay_by: offer.pay_by });
}

/** Buyer pays the offer amount: principal clears the invoice, the rest is interest received, the remainder waived. */
export async function payOffer(inv: Invoice, amount: number, paidOn: string, reference: string) {
  if (inv.status === "paid") return inv;
  const { remaining_principal: balance } = settlement(inv, paidOn);
  if (!inv.offer || !offerOpen(inv.offer, paidOn, balance)) throw new HttpError(409, "This offer is no longer open");
  const split = splitOfferPayment(inv.offer, balance, amount);
  if (!split) throw new HttpError(400, `The offer is for ₹${inv.offer.amount}`);
  return recordPayment(inv.business_id, inv.id, split.principal, "payment_webhook", paidOn, "upi_test", reference, { offer: inv.offer });
}
