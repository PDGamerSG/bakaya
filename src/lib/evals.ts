/**
 * Public evals: worked examples for the legal engine with expected values
 * computed by hand (shown with their arithmetic), so anyone can check that the
 * code applies the MSMED Act the way the statute reads. Pure; the unit tests
 * require every case to pass.
 */
import { caseClock } from "./case-clock";
import { limitationClock, paymentEvents, unwrittenPayments } from "./limitation";
import { checkEligibility, interestWithPayments, isValidGstin, statutoryDueDate, statutoryInterest } from "./legal";

export type EvalCase = { id: string; group: string; rule: string; input: string; expected: string | number | boolean; got: string | number | boolean; working: string; pass: boolean };

const close = (a: number, b: number) => Math.abs(a - b) <= 0.01;

export function legalEvals(): EvalCase[] {
  const cases: Omit<EvalCase, "pass">[] = [];
  const due = (id: string, rule: string, acc: string, agreed: string | null, expected: string, working: string) =>
    cases.push({ id, group: "Due date (s.15)", rule, input: `accepted ${acc}, agreed ${agreed ?? "none"}`, expected, got: statutoryDueDate(acc, agreed).dueDate, working });
  due("s15-none", "No written agreement: 15 days from acceptance", "2026-11-02", null, "2026-11-17", "2 Nov + 15 days");
  due("s15-30", "Agreed date within 45 days is kept", "2026-11-02", "2026-12-02", "2026-12-02", "30 days ≤ 45");
  due("s15-cap", "Agreed date beyond 45 days is capped at 45", "2026-11-02", "2027-01-01", "2026-12-17", "2 Nov + 45 days");
  due("s15-45", "Exactly 45 days is allowed", "2026-11-02", "2026-12-17", "2026-12-17", "45 days ≤ 45");

  const r = "3 × 6.25% bank rate = 18.75% p.a. = 1.5625% a month";
  const int = (id: string, rule: string, p: number, d: string, asOf: string, expected: number, working: string, bank = 6.25) =>
    cases.push({ id, group: "Interest (s.16)", rule, input: `₹${p.toLocaleString("en-IN")}, due ${d}, as of ${asOf}${bank ? `, bank rate ${bank}%` : ""}`, expected, got: statutoryInterest(p, d, asOf, bank).interest, working });
  int("s16-zero", "No interest on or before the due date", 100000, "2026-11-17", "2026-11-17", 0, "not yet overdue");
  int("s16-1m", "One monthly rest from the day after the due date", 100000, "2026-11-17", "2026-12-17", 1562.5, `${r}; 100000 × 0.015625`);
  int("s16-2m", "Compounded with monthly rests", 100000, "2026-11-17", "2027-01-17", 3149.41, "100000 × (1.015625² − 1) = 3149.41");
  int("s16-prorata", "Pro-rata for days after the last rest", 100000, "2026-11-17", "2027-01-27", 3686.65, "3149.41 + 103149.41 × 0.015625 × 10/30 = 3686.65");
  int("s16-rate", "Uses the supplied rate for the whole period", 100000, "2026-11-17", "2026-12-17", 1625, "3 × 6.5% = 19.5% p.a. = 1.625% a month; 100000 × 0.01625", 6.5);

  const tranche = interestWithPayments(100000, "2026-11-17", "2027-01-17", [{ amount: 50000, date: "2026-12-17" }], 6.25).interest;
  cases.push({ id: "s16-part", group: "Interest (s.16)", rule: "Each paid part stops accruing the day it is paid", input: "₹1,00,000 due 17 Nov; ₹50,000 paid 17 Dec; as of 17 Jan", expected: 2355.96, got: tranche, working: "50000 × 0.015625 + 50000 × (1.015625² − 1) = 781.25 + 1574.71" });
  const credit = interestWithPayments(100000, "2026-11-17", "2027-01-17", [{ amount: 20000, date: "2026-11-17", method: "credit_note" }], 6.25).interest;
  cases.push({ id: "s16-credit", group: "Interest (s.16)", rule: "A credit note lowers the principal from the due date", input: "₹1,00,000 with a ₹20,000 credit note; as of 17 Jan", expected: 2519.53, got: credit, working: "80000 × (1.015625² − 1)" });

  const held = interestWithPayments(100000, "2026-11-17", "2027-01-17", [{ amount: 5000, date: "2026-11-17", method: "retention_held" }], 6.25).interest;
  cases.push({ id: "s16-retention", group: "Interest (s.16)", rule: "Retention held until a release date earns no interest before it", input: "₹1,00,000 with 5% retention held to a later release date; as of 17 Jan", expected: 2991.94, got: held, working: "95000 × (1.015625² − 1); the ₹5,000 moves to its own release invoice" });

  const el = (id: string, rule: string, b: Parameters<typeof checkEligibility>[0], expected: boolean, working: string) =>
    cases.push({ id, group: "Eligibility", rule, input: `${b.category}, NIC ${b.nic_code}, ${b.udyam_no}`, expected, got: checkEligibility(b).eligible, working });
  el("elig-micro", "Registered micro manufacturer is covered", { udyam_no: "UDYAM-OD-19-0012345", category: "micro", nic_code: "13121" }, true, "micro + valid Udyam + manufacturing NIC");
  el("elig-trader", "Traders (NIC 45–47) are not covered", { udyam_no: "UDYAM-OD-19-0012345", category: "micro", nic_code: "46900" }, false, "NIC 46 = wholesale trade");
  el("elig-medium", "Medium enterprises are not covered by s.15–16", { udyam_no: "UDYAM-OD-19-0012345", category: "medium", nic_code: "13121" }, false, "only micro and small suppliers");

  cases.push({ id: "gstin-ok", group: "Validation", rule: "GSTIN check digit (mod 36)", input: "21ABCDE1234F1ZC", expected: true, got: isValidGstin("21ABCDE1234F1ZC"), working: "check character C matches" });
  cases.push({ id: "gstin-bad", group: "Validation", rule: "A wrong check digit is rejected", input: "21ABCDE1234F1ZX", expected: false, got: isValidGstin("21ABCDE1234F1ZX"), working: "expected C, got X" });

  const g = "Case clock (2026 amendment, as reported)";
  const clock = caseClock({ filed_on: "2026-12-12", mediation_ended_on: "2027-02-01", pleadings_completed_on: "2027-03-10" }, "2026-12-12");
  const dueOf = (id: string) => clock.milestones.find((m) => m.id === id)?.due ?? "-";
  cases.push({ id: "case-mediation", group: g, rule: "Mediation within 90 days of the reference, s.18(3A)", input: "filed 12 Dec 2026", expected: "2027-03-12", got: dueOf("mediation"), working: "12 Dec + 90 days" });
  cases.push({ id: "case-referral", group: g, rule: "Referral to arbitration within 30 days of mediation ending, s.18(4)", input: "mediation ended 1 Feb 2027", expected: "2027-03-03", got: dueOf("referral"), working: "1 Feb + 30 days" });
  cases.push({ id: "case-award", group: g, rule: "Award within 90 days of completion of pleadings, s.18(4A)", input: "pleadings completed 10 Mar 2027", expected: "2027-06-08", got: dueOf("award"), working: "10 Mar + 90 days" });

  const lim = "Limitation (Limitation Act, 1963)";
  cases.push({ id: "lim-base", group: lim, rule: "Three years from the end of the credit period (Silpi Industries, 2021: the Act applies to MSMED s.18)", input: "due 28 Oct 2026, no payment", expected: "2029-10-28", got: limitationClock("2026-10-28", [], "2026-12-13").time_bar, working: "28 Oct 2026 + 3 years" });
  cases.push({ id: "lim-part", group: lim, rule: "A part payment before the bar starts a fresh period (s.19)", input: "due 28 Oct 2026; ₹50,000 paid 1 Feb 2027", expected: "2030-02-01", got: limitationClock("2026-10-28", [{ date: "2027-02-01", kind: "part_payment" }], "2026-12-13").time_bar, working: "1 Feb 2027 + 3 years" });
  const cashOnly = [{ amount: 50000, date: "2027-02-01", method: "recorded_by_owner", reference: "cash · owner chat" }];
  cases.push({ id: "lim-cash", group: lim, rule: "A cash payment with no written acknowledgement does not restart the period (s.19 proviso)", input: "due 28 Oct 2026; ₹50,000 cash 1 Feb 2027, no receipt", expected: "2029-10-28", got: limitationClock("2026-10-28", paymentEvents(cashOnly), "2026-12-13", unwrittenPayments(cashOnly)).time_bar, working: "cash not counted; 28 Oct 2026 + 3 years" });
  return cases.map((c) => ({ ...c, pass: typeof c.expected === "number" ? close(c.expected, Number(c.got)) : c.expected === c.got }));
}

/** How the product keeps model output away from money and law, with where to check it in the code. */
export const GUARDS = [
  { guard: "Amounts, dates and invoice numbers are never written by a model", how: "Models write wording with placeholders ({AMOUNT}, {DUE}, {INTEREST}); code fills them from the database.", where: "src/lib/agent.ts" },
  { guard: "Legal rules are code, not prompts", how: "Due dates, interest, eligibility and buyer-side costs come from pure functions with unit tests and the cases on this page.", where: "src/lib/legal.ts, src/lib/insights.ts" },
  { guard: "Buyer text is untrusted", how: "Buyer replies and call turns are wrapped as untrusted data; the agent can only classify intents, never act on instructions in them.", where: "src/lib/agent.ts, src/lib/replies.ts" },
  { guard: "Every model step has a fallback", how: "Without a key or on failure, fixed templates in four languages and a keyword classifier take over, so the ladder never stops.", where: "src/lib/templates.ts, src/lib/agent.ts" },
  { guard: "The owner approves demand letters", how: "Demand letters stay drafts until approved; calls, letters and ODR steps wait as 'ready'.", where: "src/app/api/invoices/[id]/letter" },
  { guard: "Second opinion on extraction", how: "When configured, a Featherless open model re-extracts the invoice and disagreements are flagged for the owner.", where: "src/lib/featherless.ts, src/lib/agreement.ts" },
  { guard: "Signed money events", how: "Payment and WhatsApp webhooks verify HMAC-SHA256 over the raw body before parsing; duplicates are dropped.", where: "src/lib/hmac.ts, src/app/api/webhooks" },
  { guard: "Tenant isolation", how: "The business comes only from the signed session cookie; every query filters on it. Judges get private sandboxes.", where: "src/lib/auth.ts, src/lib/db.ts" },
];
