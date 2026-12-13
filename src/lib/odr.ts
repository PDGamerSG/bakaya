import { paymentLines } from "./templates";
import "server-only";
import { indiaDate, letterStatus, ownerReview, supplyStatus } from "./filing-evidence";
import { RATE_NOTE } from "./legal-wording";
import { q } from "./db";
import { addDays, checkEligibility, isCredit, settlement, supplyBeforeUdyam } from "./legal";
import { audit, businessToday, getBuyer, HttpError, type Business, type Invoice } from "./repo";
import { statementsForBuyer } from "./statements";
import { worksCheck } from "./supply-kind";

/**
 * Delayed-payment application for the MSME ODR portal, laid out as the
 * indicative list in the Scheme Guidelines §12.1.3–12.1.4 (items a–h). The live
 * form sits behind the owner's Udyam OTP login, so field names there may
 * differ. Confirm invoice grouping with the portal.
 *
 * Sources:
 * - https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf
 */
export async function buildOdrApplication(biz: Business, buyerId: string, onlyInvoiceId?: string) {
  const buyer = await getBuyer(biz.id, buyerId);
  if (!buyer) throw new HttpError(404, "Buyer not found");
  const today = businessToday(biz);
  const eligibility = checkEligibility(biz);
  const all = await q<Invoice>(`SELECT * FROM invoices WHERE business_id = $1 AND buyer_id = $2 AND status <> 'paid' ORDER BY invoice_date`, [biz.id, buyerId]);
  const invs = all.filter((i) => (!onlyInvoiceId || i.id === onlyInvoiceId) && today > i.due_date);
  if (!invs.length) throw new HttpError(409, "No overdue unpaid invoices for this buyer");
  const udyam = supplyBeforeUdyam(biz.udyam_registered_on, invs);
  eligibility.checks.push({
    id: "udyam_date",
    label: "Invoices dated after the Udyam registration",
    pass: udyam.known ? udyam.before.length === 0 : null,
    detail: !udyam.known
      ? "Udyam registration date not recorded: add it below"
      : udyam.before.length
        ? `${udyam.before.join(", ")} predate registration on ${biz.udyam_registered_on}; coverage of such supplies is pending before a larger Supreme Court bench`
        : `All invoices are dated after registration on ${biz.udyam_registered_on}`,
  } as (typeof eligibility.checks)[number]);
  eligibility.checks.push(worksCheck(invs));

  const accounts = invs.map((invoice) => ({ invoice, account: settlement(invoice, today) }));
  const dues = accounts.map(({ invoice: i, account }) => {
    return {
      invoice_no: i.number,
      invoice_date: i.invoice_date,
      acceptance_date: i.acceptance_date,
      supply_status: supplyStatus(i),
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
  const [msgs, calls, letters, events, statements] = await Promise.all([
    q<{ invoice_id: string; n: number }>(`SELECT invoice_id, count(*)::int AS n FROM messages WHERE business_id = $1 AND direction = 'out' AND invoice_id = ANY($2::text[]) GROUP BY 1`, [biz.id, ids]),
    q<{ invoice_id: string; n: number }>(`SELECT invoice_id, count(*)::int AS n FROM calls WHERE business_id = $1 AND invoice_id = ANY($2::text[]) GROUP BY 1`, [biz.id, ids]),
    q<{ id: string; invoice_id: string; approved_at: Date | null }>(
      `SELECT DISTINCT ON (invoice_id) id, invoice_id, approved_at FROM letters
       WHERE business_id = $1 AND status = 'approved' AND invoice_id = ANY($2::text[])
       ORDER BY invoice_id, approved_at DESC NULLS LAST, created_at DESC`, [biz.id, ids]),
    q<{ invoice_id: string; action: string; detail: unknown; created_at: Date }>(
      `SELECT invoice_id, action, detail, created_at FROM audit_log WHERE business_id = $1 AND invoice_id = ANY($2::text[])
       AND action IN ('letter.sent', 'letter.delivered') ORDER BY id DESC`, [biz.id, ids]),
    statementsForBuyer(biz.id, buyerId),
  ]);
  const msgCount = msgs.reduce((s, m) => s + Number(m.n), 0);
  const callCount = calls.reduce((s, c) => s + Number(c.n), 0);
  const confirmed = (statements as { confirmed_at: string | null; balance: number; confirmed_by: string | null }[]).filter((s) => s.confirmed_at);

  const evidence = invs.map((i) => ({
    invoice_no: i.number,
    supply: supplyStatus(i),
    letter: letterStatus(letters.find((l) => l.invoice_id === i.id) ?? null, events.filter((e) => e.invoice_id === i.id)),
  }));
  const application = {
    owner_review: ownerReview,
    evidence,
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
      note: "Check these ledger details against your Udyam registration and portal records.",
    },
    b_buyers: [{ name: buyer.name, contact_person: buyer.contact_name, email: buyer.email, mobile: buyer.phone, gstin: buyer.gstin, address: buyer.address }],
    c_undertaking_buyer_details: `Draft for owner verification. I, ${biz.owner_name}, for ${biz.name}, undertake that the details of the buyer given above are true and correct to the best of my knowledge.`,
    d_brief_facts: [
      `Supplier records for ${biz.name} (Udyam ${biz.udyam_no ?? "not recorded"}) list these supplies to ${buyer.name}:`,
      ...evidence.map((e) => `${e.invoice_no}: ${e.supply}. ${e.letter}.`),
      `The table shows estimated s.15 due dates. Check any written objections and when they were resolved. ${payments.length ? `Recorded payments of ₹${sum("amount_received").toLocaleString("en-IN")} are listed below.` : "No cash receipts are recorded."}`,
      ...credits,
      `Estimated s.16 interest with monthly rests at three times the RBI Bank Rate is ₹${sum("due_interest").toLocaleString("en-IN")} up to ${today}. ${RATE_NOTE}`,
      `The log contains ${msgCount} outbound message record(s) and ${callCount} call record(s). Check delivery separately.${confirmed.length ? ` A buyer account balance confirmation was recorded on ${indiaDate(confirmed[0].confirmed_at!)}. Check which invoices it covers.` : ""}`,
      `The supplier claims ₹${sum("total_claim").toLocaleString("en-IN")} with further interest until payment.`,
    ],
    d_supporting_documents: [
      ...invs.map((i) => ({ document: `Invoice ${i.number}`, status: "owner to review and attach" })),
      { document: "Proof of delivery / acceptance (challan, e-way bill, signed receipt)", status: "owner to attach" },
      { document: "Work order, purchase order or agreement", status: "owner to attach if available" },
      { document: "Follow-up log (messages, calls, demand letter)", status: "owner to review and attach" },
      ...(confirmed.length ? [{ document: "Buyer's balance confirmation", status: "owner to review and attach" }] : []),
    ],
    e_payments_received: payments,
    f_amount_due: { invoices: dues, totals: { invoice_amount: sum("invoice_amount"), amount_received: sum("amount_received"), credited: sum("credited"), due_amount: sum("due_amount"), due_interest: sum("due_interest"), total_claim: sum("total_claim") } },
    g_signature_and_id: { signatory: biz.owner_name, id_proof: "Owner to check and attach accepted identification", place: biz.city, date: today },
    h_representative: { applicable: false, needs: ["signature", "enrolment ID", "power of attorney"] },
    no_other_proceedings_undertaking: "At the MSEFC stage, both parties must disclose any related proceedings initiated, pending or disposed of between them before a court or tribunal. Supply details, documents and orders, or confirm none after review (Guidelines §12.5.5).",
  };

  // Guidelines §§12.3.2, 12.4.6, 12.4.8, 12.4.13(iii), 12.4.14(vii):
  // "consent provided by both parties". Day six is for negotiation without DGP.
  // §12.5.7(ix): first date by "the seventh (7th) day" after appointment.
  // https://dcmsme.gov.in/MSMED2006.pdf s.19: "appellant (not being a supplier)".
  const timeline = {
    pre_msefc: {
      voluntary: true,
      steps: [
        { step: "Buyer may respond within three days of receipt (assuming same-day notice)", by: addDays(today, 3) },
        { step: "First Digital Guided Pathway hearing", by: addDays(today, 5) },
        { step: "First Unmanned Negotiation date if the Digital Guided Pathway is skipped", by: addDays(today, 6) },
        { step: "Pre-MSEFC stage closes", by: addDays(today, 15), extendable_to: addDays(today, 30) },
      ],
      advice: "These estimates assume filing today and immediate notice. The voluntary stage and any extension require both parties’ consent.",
    },
    msefc: {
      steps: [
        { step: "First date within 7 days of appointment of the conciliator or mediator" },
        { step: "Mediation: 90 days from the reference (s.18(3A), MSMED Amendment Act 2026, as reported)" },
        { step: "If mediation fails: referral to arbitration within 30 days (s.18(4))" },
        { step: "Arbitral award within 90 days of completion of pleadings (s.18(4A))" },
        { step: "Check recovery options with the Council. Under s.19 a non-supplier seeking to set aside an award must deposit 75% as directed by the court." },
      ],
      note: "The reported 2026 amendment timelines are planning estimates. Commencement has not been verified. Confirm applicable deadlines with the Council.",
    },
    estimates_from: "ODR Scheme Guidelines §12.3–12.5, counted from the filing date shown",
  };

  const blockers = [
    ...eligibility.checks.filter((c) => c.pass !== true).map((c) => c.label),
    ...invs.filter((i) => !letters.some((l) => l.invoice_id === i.id)).map((i) => `${i.number}: no demand letter approval recorded. Check supporting documents.`),
  ];

  await audit(biz.id, onlyInvoiceId ?? null, "owner", "odr.application_prepared", { buyer_id: buyerId, invoices: invs.map((i) => i.number), total_claim: sum("total_claim") });
  return {
    portal: "https://odr.msme.gov.in",
    filing_channel: "MSME ODR portal",
    prepared_on: today,
    eligible: eligibility.eligible,
    eligibility,
    blockers,
    application,
    timeline,
    disclaimer: "Prepared from the supplier's own records, laid out as the ODR Scheme Guidelines' indicative list. Not legal advice. Review the details and filing requirements on the portal before submitting.",
  };
}
