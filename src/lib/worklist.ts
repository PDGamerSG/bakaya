import { addDays, daysBetween, type Payment } from "./legal";
import { limitationClock, paymentEvents } from "./limitation";

/**
 * "Collect today": open invoices ranked by how much chasing each one is worth
 * right now, with the next action and plain reasons. Code-only scoring:
 * balance x lateness x buyer risk, raised for owner actions, broken or due
 * promises and near deadlines. Disputes and future promises are listed apart.
 */

export type WorkInvoice = {
  id: string;
  number: string;
  buyer_id: string;
  buyer_name: string;
  balance: number;
  days_overdue: number;
  due_date: string;
  invoice_date: string;
  status: string;
  promise_date: string | null;
  open_action: string | null;
  open_action_status?: string | null;
  odr_filed?: boolean;
  interest_accrued?: number;
  payments?: Payment[] | null;
};

export type WorkItem = {
  invoice_id: string;
  number: string;
  buyer_id: string;
  buyer_name: string;
  balance: number;
  days_overdue: number;
  grade: string | null;
  action: "call" | "draft_letter" | "approve_letter" | "prepare_odr" | "firm_reminder" | "gentle_reminder" | "check_promise";
  action_label: string;
  reasons: string[];
  score: number;
};

const RISK: Record<string, number> = { A: 0.6, B: 0.85, C: 1.05, D: 1.25 };
const inrShort = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function buildWorklist(invoices: WorkInvoice[], grades: Record<string, { grade: string } | undefined>, today: string, limit = 6) {
  const items: WorkItem[] = [];
  const waiting: { invoice_id: string; number: string; buyer_name: string; balance: number; promise_date: string }[] = [];
  const disputed: { invoice_id: string; number: string; buyer_name: string; balance: number }[] = [];

  for (const inv of invoices) {
    if (inv.status === "paid" || inv.status === "stopped" || inv.balance <= 0) continue;
    if (inv.status === "disputed") {
      disputed.push({ invoice_id: inv.id, number: inv.number, buyer_name: inv.buyer_name, balance: inv.balance });
      continue;
    }
    if (inv.promise_date && inv.promise_date > today && !inv.open_action) {
      waiting.push({ invoice_id: inv.id, number: inv.number, buyer_name: inv.buyer_name, balance: inv.balance, promise_date: inv.promise_date });
      continue;
    }
    // A filed invoice belongs on the case clock, not back on the reminder ladder.
    if (inv.odr_filed && !inv.open_action) continue;
    const grade = grades[inv.buyer_id]?.grade ?? null;
    const reasons: string[] = [];
    let urgency = 1;
    let action: WorkItem["action"];
    let label: string;

    if (inv.open_action === "voice_call") {
      action = "call";
      label = "Call the buyer";
      urgency *= 1.5;
      reasons.push("The AI call is ready and waits for you to start it");
    } else if (inv.open_action === "demand_letter") {
      const needsDraft = inv.open_action_status === "ready";
      action = needsDraft ? "draft_letter" : "approve_letter";
      label = needsDraft ? "Draft the demand letter" : "Review the demand letter";
      urgency *= 1.5;
      reasons.push(needsDraft ? "The demand letter is due for drafting" : "A demand letter is drafted and needs your approval");
    } else if (inv.open_action === "odr_packet") {
      action = "prepare_odr";
      label = "Prepare the ODR filing";
      urgency *= 1.4;
      reasons.push("The invoice is ready for you to prepare the MSME ODR packet");
    } else if (inv.promise_date && inv.promise_date <= today) {
      action = "check_promise";
      label = "Check the promised payment";
      urgency *= 1.4;
      reasons.push(inv.promise_date === today ? "The buyer promised to pay today" : `The buyer promised to pay on ${inv.promise_date} and has not`);
    } else if (inv.days_overdue > 0) {
      action = "firm_reminder";
      label = "Send a firm reminder";
    } else {
      action = "gentle_reminder";
      label = "Send a gentle reminder";
      urgency *= 0.6;
    }

    if (inv.days_overdue > 0) reasons.push(`${inrShort(inv.balance)} is ${inv.days_overdue} days past the s.15 due date`);
    else reasons.push(`${inrShort(inv.balance)} falls due on ${inv.due_date}`);
    if (inv.interest_accrued && inv.interest_accrued > 0) reasons.push(`${inrShort(inv.interest_accrued)} s.16 interest has built up`);
    if (grade === "C" || grade === "D") reasons.push(`Grade ${grade}: this buyer usually pays late`);

    // Rule 37 of the CGST Rules: the buyer must reverse input tax credit if it has not paid within 180 days of the invoice.
    const gst180 = addDays(inv.invoice_date, 180);
    const toGst = daysBetween(today, gst180);
    if (toGst >= 0 && toGst <= 21) {
      urgency *= 1.3;
      reasons.push(`In ${toGst} days the buyer must reverse GST input credit on this invoice if still unpaid (CGST Rule 37)`);
    }

    // Limitation Act: a claim close to its time bar needs a part payment or signed acknowledgement now.
    const lim = limitationClock(inv.due_date, paymentEvents(inv.payments), today);
    if (lim.warn) {
      urgency *= 1.5;
      reasons.unshift(`Claim time-barred on ${lim.time_bar} unless the buyer pays something by bank, UPI or cheque, or confirms the balance in writing`);
    }
    const lateness = 1 + Math.min(Math.max(inv.days_overdue, 0), 120) / 30;
    const score = Math.round(inv.balance * lateness * (grade ? RISK[grade] ?? 1 : 1) * urgency);
    items.push({ invoice_id: inv.id, number: inv.number, buyer_id: inv.buyer_id, buyer_name: inv.buyer_name, balance: inv.balance, days_overdue: inv.days_overdue, grade, action, action_label: label, reasons, score });
  }

  items.sort((a, b) => b.score - a.score);
  const top = items.slice(0, limit);
  return {
    items: top,
    more: Math.max(0, items.length - top.length),
    at_stake: Math.round(top.reduce((s, i) => s + i.balance, 0)),
    waiting: waiting.sort((a, b) => a.promise_date.localeCompare(b.promise_date)),
    disputed,
  };
}

export type Worklist = ReturnType<typeof buildWorklist>;
