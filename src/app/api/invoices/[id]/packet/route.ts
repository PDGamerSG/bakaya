import { paymentLines } from "@/lib/templates";
import { settlement } from "@/lib/legal";
import { letterStatus, ownerReview, supplyStatus } from "@/lib/filing-evidence";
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
  const d = await invoiceDetail(biz, params.id, true);
  if (!d) throw new HttpError(404, "Invoice not found");
  const inv = d.invoice;
  const { payments } = settlement(inv, d.interest.asOf);
  const statements = d.buyer ? await statementsForBuyer(biz.id, d.buyer.id) : [];
  const confirmations = (statements as { confirmed_at: string | null }[]).filter((s) => s.confirmed_at);
  const approvedLetter = d.letter;
  const approval = letterStatus(approvedLetter, d.audit);
  const outbound = d.messages.filter((m) => m.direction === "out").length;
  const readiness = [
    { id: "eligible", label: "Supplier eligibility pre-check passed", ok: d.eligibility.eligible },
    { id: "overdue", label: "Invoice is overdue", ok: inv.days_overdue > 0 },
    { id: "unpaid", label: "Invoice is unpaid", ok: inv.status !== "paid" },
    { id: "reminders", label: "Outbound message logged (verify delivery)", ok: outbound > 0 },
    { id: "letter", label: "Demand letter approved by owner", ok: !!approvedLetter },
    { id: "acknowledged", label: "Buyer account confirmation recorded (check coverage)", ok: confirmations.length > 0 },
  ];
  const packet = {
    title: "Reference under section 18, MSMED Act, 2006 — preparation packet for the MSME ODR portal",
    generated_on: d.today,
    portal: "https://odr.msme.gov.in",
    recommended_route:
      "The pre-MSEFC settlement stage is voluntary and requires both parties’ consent (ODR Guidelines §12.3.2).",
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
    owner_review: ownerReview,
    statement_of_claim: [
      `The claimant’s records (Udyam ${biz.udyam_no ?? "not recorded"}) list the goods/services in invoice ${inv.number} dated ${inv.invoice_date}.`,
      `${supplyStatus(inv)}. Recorded s.15 due date: ${inv.due_date}. Check any written objections before filing.`,
      ...paymentLines(payments),
      `As of ${d.interest.asOf}, the recorded principal outstanding is ₹${d.interest.principal.toLocaleString("en-IN")}.`,
      `Under section 16, compound interest with monthly rests at three times the RBI bank rate (${d.interest.annualRatePct}% p.a.) is estimated at ₹${d.interest.interest.toLocaleString("en-IN")} to date.`,
      `The log contains ${outbound} outbound message record(s) and ${d.calls.length} call record(s). Check delivery separately.`,
      approval,
      `The estimated total as of ${d.interest.asOf} is ₹${d.interest.totalDue.toLocaleString("en-IN")}. Check subsequent payments and any interest settlement before filing.`,
    ],
    invoice_table: [{ number: inv.number, date: inv.invoice_date, acceptance_date: inv.acceptance_date, supply_status: supplyStatus(inv), due_date: inv.due_date, items: inv.items, subtotal: inv.subtotal, gst_rate: inv.gst_rate, gst_amount: inv.gst_amount, total: inv.total }],
    payments,
    interest_computation: d.interest,
    eligibility: d.eligibility,
    documents_to_attach: [
      "Udyam registration certificate",
      `Invoice ${inv.number}`,
      "Delivery records and any evidence of acceptance or objections",
      "Purchase order or written agreement, if any",
      "Ledger extract for the respondent",
      "Demand letter and proof of dispatch, if available",
    ],
    annexures: {
      messages: d.messages,
      calls: d.calls,
      demand_letter: approvedLetter,
      demand_letter_status: approval,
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
