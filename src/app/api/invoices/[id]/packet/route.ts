import { paymentLines } from "@/lib/templates";
import { settlement } from "@/lib/legal";
import { json, route } from "@/lib/api";
import { audit, HttpError, invoiceDetail, setStepStatus } from "@/lib/repo";
import { statementsForBuyer } from "@/lib/statements";
import { buildOdrApplication } from "@/lib/odr";

export const dynamic = "force-dynamic";

/**
 * MSME ODR filing packet as structured data. The frontend renders it as a
 * printable page (browser print to PDF). Nothing is submitted: the portal has no
 * API and login is tied to the owner's Udyam mobile number.
 */
export const GET = route<{ id: string }>(async (_req, { biz, params }) => {
  const d = await invoiceDetail(biz, params.id);
  if (!d) throw new HttpError(404, "Invoice not found");
  const inv = d.invoice;
  const { payments } = settlement(inv, d.interest.asOf);
  const statements = d.buyer ? await statementsForBuyer(biz.id, d.buyer.id) : [];
  const confirmations = (statements as { confirmed_at: string | null }[]).filter((s) => s.confirmed_at);
  const approvedLetter = d.letter && (d.letter as { status: string }).status === "approved" ? d.letter : null;
  const readiness = [
    { id: "eligible", label: "Supplier eligibility pre-check passed", ok: d.eligibility.eligible },
    { id: "overdue", label: "Invoice is overdue", ok: inv.days_overdue > 0 },
    { id: "unpaid", label: "Invoice is unpaid", ok: inv.status !== "paid" },
    { id: "reminders", label: "Reminders sent and logged", ok: (d.messages as { direction: string }[]).some((m) => m.direction === "out") },
    { id: "letter", label: "Demand letter approved by owner", ok: !!approvedLetter },
    { id: "acknowledged", label: "Buyer confirmed the balance in writing (optional, strengthens the claim)", ok: confirmations.length > 0 },
  ];
  const packet = {
    title: "Reference under section 18, MSMED Act, 2006 — preparation packet for the MSME ODR portal",
    generated_on: d.today,
    portal: "https://odr.msme.gov.in",
    recommended_route:
      "Choose the portal's pre-council settlement (negotiation) stage first. It settles a much larger share of claims than the council stage. Escalate to the Facilitation Council only if settlement fails.",
    claimant: {
      name: biz.name,
      proprietor: biz.owner_name,
      udyam_no: biz.udyam_no,
      category: biz.category,
      nic_code: biz.nic_code,
      gstin: biz.gstin,
      address: [biz.address, biz.city, biz.state].filter(Boolean).join(", "),
      phone: biz.phone,
      email: biz.email,
    },
    respondent: d.buyer,
    statement_of_claim: [
      `The claimant, a ${biz.category} enterprise registered under Udyam number ${biz.udyam_no}, supplied the goods/services in invoice ${inv.number} dated ${inv.invoice_date}.`,
      `The respondent accepted the supply on ${inv.acceptance_date}. ${d.due_rule} Payment fell due on ${inv.due_date}.`,
      ...paymentLines(payments),
      `As of ${d.interest.asOf}, the principal of ₹${d.interest.principal.toLocaleString("en-IN")} is unpaid, ${d.interest.daysOverdue} days after the due date.`,
      `Under section 16, compound interest with monthly rests at three times the RBI bank rate (${d.interest.annualRatePct}% p.a.) is payable: ₹${d.interest.interest.toLocaleString("en-IN")} to date.`,
      `The claimant followed up ${(d.messages as unknown[]).length} time(s) in writing${(d.calls as unknown[]).length ? ` and by ${(d.calls as unknown[]).length} call(s)` : ""}; the full log is annexed.`,
      `The claimant claims ₹${d.interest.totalDue.toLocaleString("en-IN")} with further interest until payment.`,
    ],
    invoice_table: [{ number: inv.number, date: inv.invoice_date, acceptance_date: inv.acceptance_date, due_date: inv.due_date, items: inv.items, subtotal: inv.subtotal, gst_rate: inv.gst_rate, gst_amount: inv.gst_amount, total: inv.total }],
    payments,
    interest_computation: d.interest,
    eligibility: d.eligibility,
    documents_to_attach: [
      "Udyam registration certificate",
      `Invoice ${inv.number}`,
      "Delivery challan / e-way bill / signed receipt (proof of acceptance)",
      "Purchase order or written agreement, if any",
      "Ledger extract for the respondent",
      "Demand letter and proof of dispatch",
    ],
    annexures: {
      messages: d.messages,
      calls: d.calls,
      demand_letter: approvedLetter,
      balance_confirmations: confirmations,
      audit_log: d.audit,
    },
    readiness,
    settlement_offer: d.settlement,
    buyer_cost: d.buyer_cost,
    disclaimer: "Prepared by software from the supplier's own records. Not legal advice. The owner reviews and submits on the portal personally.",
  };
  const odr = inv.status !== "paid" && d.buyer ? await buildOdrApplication(biz, d.buyer.id, inv.id).catch(() => null) : null;
  await setStepStatus(biz.id, inv.id, "odr_packet", "done");
  await audit(biz.id, inv.id, "owner", "packet.generated", { ready: readiness.filter((r) => r.id !== "acknowledged").every((r) => r.ok) });
  return json({ ...packet, odr_application: odr });
});
