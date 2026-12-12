import { paymentLines } from "./templates";
import "server-only";
import { q } from "./db";
import { addDays, checkEligibility, isCredit, settlement } from "./legal";
import { audit, businessToday, getBuyer, HttpError, type Business, type Invoice } from "./repo";
import { statementsForBuyer } from "./statements";

/**
 * Delayed-payment application for the MSME ODR portal, laid out as the
 * indicative list in the Scheme Guidelines §12.1.3–12.1.4 (items a–h). The live
 * form sits behind the owner's Udyam OTP login, so field names there may
 * differ; content and order follow the Guidelines. One application can carry
 * several invoices to the same buyer (ODR FAQ Q7–Q11).
 *
 * Sources:
 * - https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf
 * - https://odr.msme.gov.in/#/faqs
 */
export async function buildOdrApplication(biz: Business, buyerId: string, onlyInvoiceId?: string) {
  const buyer = await getBuyer(biz.id, buyerId);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const eligibility = checkEligibility(biz);
  const all = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status <> 'paid' ORDER BY invoice_date`, [biz.id, buyerId]);
  const invs = all.filter((i) => (onlyInvoiceId ? i.id === onlyInvoiceId : today > i.due_date));
  if (!invs.length) throw new HttpError(409, "No overdue unpaid invoices for this buyer");

  const accounts = invs.map((invoice) => ({ invoice, account: settlement(invoice, today) }));
  const dues = accounts.map(({ invoice: i, account }) => {
    return {
      invoice_no: i.number,
      invoice_date: i.invoice_date,
      acceptance_date: i.acceptance_date,
      due_date: i.due_date,
      invoice_amount: i.total,
      amount_received: account.cash_received,
      credited: account.credited,
      due_amount: account.remaining_principal,
      due_interest: account.interest_so_far,
      total_claim: account.interest.totalDue,
      interest_basis: account.interest.workings,
    };
  });
  const payments = accounts.flatMap(({ invoice, account }) => account.payments.filter((p) => !isCredit(p))
    .map((p) => ({ invoice_no: invoice.number, date: p.date, amount: p.amount, mode: p.method ?? "" })));
  const credits = accounts.flatMap(({ invoice, account }) => paymentLines(account.payments.filter(isCredit))
    .map((line) => `Invoice ${invoice.number}. ${line}`));
  const sum = (k: keyof (typeof dues)[number]) => Math.round(dues.reduce((s, d) => s + Number(d[k]), 0) * 100) / 100;

  const ids = invs.map((i) => i.id);
  const [msgs, calls, letters, statements] = await Promise.all([
    q<{ invoice_id: string; n: number }>(`SELECT invoice_id, count(*)::int AS n FROM messages WHERE business_id = $1 AND direction = 'out' AND invoice_id = ANY($2::text[]) GROUP BY 1`, [biz.id, ids]),
    q<{ invoice_id: string; n: number }>(`SELECT invoice_id, count(*)::int AS n FROM calls WHERE business_id = $1 AND invoice_id = ANY($2::text[]) GROUP BY 1`, [biz.id, ids]),
    q<{ invoice_id: string; approved_at: string }>(`SELECT invoice_id, approved_at FROM letters WHERE business_id = $1 AND status = 'approved' AND invoice_id = ANY($2::text[])`, [biz.id, ids]),
    statementsForBuyer(biz.id, buyerId),
  ]);
  const msgCount = msgs.reduce((s, m) => s + Number(m.n), 0);
  const callCount = calls.reduce((s, c) => s + Number(c.n), 0);
  const confirmed = (statements as { confirmed_at: string | null; balance: number; confirmed_by: string | null }[]).filter((s) => s.confirmed_at);

  const application = {
    a_seller: {
      name: biz.name,
      proprietor: biz.owner_name,
      udyam_registration_no: biz.udyam_no,
      enterprise_category: biz.category,
      nic_code: biz.nic_code,
      gstin: biz.gstin,
      email: biz.email,
      mobile: biz.phone,
      address: [biz.address, biz.city, biz.state].filter(Boolean).join(", "),
      legal_representative: null,
      note: "Pre-filled on the portal from Udyam. The OTP goes to the mobile and email registered on Udyam.",
    },
    b_buyers: [{ name: buyer.name, contact_person: buyer.contact_name, email: buyer.email, mobile: buyer.phone, gstin: buyer.gstin, address: buyer.address }],
    c_undertaking_buyer_details: `I, ${biz.owner_name}, for ${biz.name}, undertake that the details of the buyer given above are true and correct to the best of my knowledge.`,
    d_brief_facts: [
      `${biz.name} is a ${biz.category} enterprise registered under Udyam number ${biz.udyam_no}${biz.nic_code ? ` (NIC ${biz.nic_code})` : ""}.`,
      `It supplied goods/services to ${buyer.name} under ${invs.length} invoice(s): ${invs.map((i) => i.number).join(", ")}. The buyer accepted the supplies without objection on the dates shown.`,
      `Under section 15 of the MSMED Act, 2006, payment fell due on the dates shown, not later than 45 days from acceptance. ${payments.length ? `Part payments of ₹${sum("amount_received").toLocaleString("en-IN")} were received and are listed.` : "No payment has been received."}`,
      ...credits,
      `Under section 16, compound interest with monthly rests at three times the RBI bank rate is payable from the day after each due date: ₹${sum("due_interest").toLocaleString("en-IN")} up to ${today}.`,
      `The supplier followed up ${msgCount} time(s) in writing${callCount ? ` and ${callCount} time(s) by phone` : ""}${letters.length ? `, and approved a demand letter` : ""}${confirmed.length ? `. The buyer confirmed the balance in writing on ${String(confirmed[0].confirmed_at).slice(0, 10)}` : ""}. The full log is attached.`,
      `The supplier claims ₹${sum("total_claim").toLocaleString("en-IN")} with further interest until payment.`,
    ],
    d_supporting_documents: [
      ...invs.map((i) => ({ document: `Invoice ${i.number}`, status: "generated by Bakaya" })),
      { document: "Proof of delivery / acceptance (challan, e-way bill, signed receipt)", status: "owner to attach" },
      { document: "Work order, purchase order or agreement", status: "optional (FAQ: not mandatory)" },
      { document: "Follow-up log (messages, calls, demand letter)", status: "generated by Bakaya" },
      ...(confirmed.length ? [{ document: "Buyer's balance confirmation", status: "generated by Bakaya" }] : []),
    ],
    e_payments_received: payments,
    f_amount_due: { invoices: dues, totals: { invoice_amount: sum("invoice_amount"), amount_received: sum("amount_received"), credited: sum("credited"), due_amount: sum("due_amount"), due_interest: sum("due_interest"), total_claim: sum("total_claim") } },
    g_signature_and_id: { signatory: biz.owner_name, id_proof: "Owner to upload (PAN or Aadhaar)", place: biz.city, date: today },
    h_representative: { applicable: false, needs: ["signature", "enrolment ID", "power of attorney"] },
    no_other_proceedings_undertaking: `I undertake that no other proceedings are pending before any court, tribunal or forum on the same matter. (Required from both parties at the MSEFC stage, Guidelines §12.5.5.)`,
  };

  const timeline = {
    pre_msefc: {
      voluntary: true,
      steps: [
        { step: "Buyer may respond", by: addDays(today, 3) },
        { step: "First Digital Guided Pathway hearing", by: addDays(today, 5) },
        { step: "First Unmanned Negotiation date", by: addDays(today, 6) },
        { step: "Pre-MSEFC stage closes", by: addDays(today, 15), extendable_to: addDays(today, 30) },
      ],
      advice: "Opt into pre-MSEFC first: it is fast and the settlement offer can be used here.",
    },
    msefc: {
      steps: [
        { step: "Conciliation: first date within 7 days of the conciliator's appointment" },
        { step: "Mediation: 90 days from the reference (s.18(3A), MSMED Amendment Act 2026, as reported)" },
        { step: "If mediation fails: referral to arbitration within 30 days (s.18(4))" },
        { step: "Arbitral award within 90 days of completion of pleadings (s.18(4A))" },
        { step: "Unpaid award or settlement: recovery as arrears of land revenue (new s.18A); a challenge needs a 75% deposit (s.19)" },
      ],
      note: "Time limits as reported for the MSMED (Amendment) Act 2026, assent 13 Aug 2026. Sources differ on commencement; the mediation timelines may apply only once Mediation Act 2023 s.62 is operationalised. Track the case with the case clock.",
    },
    estimates_from: "ODR Scheme Guidelines §12.3–12.5, counted from the filing date shown",
  };

  const blockers = [
    ...eligibility.checks.filter((c) => c.pass !== true).map((c) => c.label),
    ...(letters.length ? [] : ["Demand letter not yet approved (recommended, not mandatory)"]),
  ];

  await audit(biz.id, onlyInvoiceId ?? null, "owner", "odr.application_prepared", { buyer_id: buyerId, invoices: invs.map((i) => i.number), total_claim: sum("total_claim") });
  return {
    portal: "https://odr.msme.gov.in",
    filing_channel: "MSME ODR portal (new delayed-payment cases are filed here; Samadhaan is for older cases)",
    prepared_on: today,
    eligible: eligibility.eligible,
    eligibility,
    blockers,
    application,
    timeline,
    disclaimer: "Prepared from the supplier's own records, laid out as the ODR Scheme Guidelines' indicative list. Not legal advice. The owner logs in with the Udyam OTP and submits personally.",
  };
}
