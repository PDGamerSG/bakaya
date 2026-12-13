type Supply = {
  acceptance_date: string;
  status: string;
  dispute: { raised_on: string; category: string; resolution?: string; resolved_on?: string } | null;
};

export function supplyStatus(inv: Supply) {
  const d = inv.dispute;
  if (!d) return inv.status === "disputed"
    ? "Dispute recorded (owner to confirm date and category)"
    : `Accepted on ${inv.acceptance_date} (no dispute recorded)`;
  const result = d.resolution ? ` (${d.resolution.replaceAll("_", " ")}${d.resolved_on ? " on " + d.resolved_on : ""})` : "";
  return `Dispute recorded on ${d.raised_on}: ${d.category}${result}`;
}

type Approval = { id: string; approved_at: string | Date | null };
type LetterEvent = { action: string; detail: unknown; created_at: string | Date };

// TIMESTAMPTZ columns are Dates in pg/PGlite, ISO strings over JSON.
export function indiaDate(value: string | Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date(value));
}

export function letterStatus(letter: Approval | null, events: LetterEvent[] = []) {
  if (!letter) return "No demand letter approval recorded";
  const approved = "Demand letter approved by the owner" + (letter.approved_at ? ` on ${indiaDate(letter.approved_at)}` : " (date unrecorded)");
  // letter.approved records simulated delivery. Only a separate event for
  // this exact letter can establish dispatch or receipt.
  for (const action of ["letter.delivered", "letter.sent"]) {
    const event = events.find((e) => {
      const detail = e.detail as { letter_id?: string; simulated?: boolean; delivery?: unknown; status?: string; mode?: string; success?: boolean } | null;
      return e.action === action && detail?.letter_id === letter.id && !detail.simulated && detail.success !== false &&
        !/simulat|skipped|failed|pending|queued|undelivered|not.sent/i.test(JSON.stringify([detail.delivery, detail.status, detail.mode]));
    });
    if (event) return `${approved}. ${action === "letter.delivered" ? "Delivered" : "Sent"} on ${indiaDate(event.created_at)}`;
  }
  return `${approved}; delivery to be confirmed by the owner`;
}

// https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf
// §12.1.4(c)–(h): "brief facts and/or grounds", "supporting documents" and "Remaining payment due".
// §12.5.5 covers proceedings "initiated or pending or disposed of" between
// the same parties, requiring "complete detail ... along with relevant documents and orders".
export const ownerReview = [
  "Seller registration, buyer details, signatory and any authorised representative",
  "Acceptance, written objections, resolution dates and supporting documents for each invoice",
  "Payments, credits, due dates and applicable Bank Rates",
  "Demand letter dispatch, delivery date and proof, if any",
  "Related court or tribunal proceedings, including closed cases, with documents and orders",
];
