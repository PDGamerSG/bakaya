/**
 * Case clock for a delayed-payment reference before the MSE Facilitation
 * Council, with the time limits of the MSMED (Amendment) Act 2026 as reported
 * (assent 13 Aug 2026). Sources disagree on commencement: Bar & Bench reports
 * it in force from 13.08.2026, with the mediation timelines operative only
 * once Mediation Act 2023 s.62 is operationalised; BUSY says it depends on a
 * commencement notification. Every date here is a target to watch, shown with
 * that caveat, not a deadline the owner can enforce today. Pure.
 */

export type CaseEvents = {
  filed_on: string;
  mediation_ended_on?: string | null;
  settled_on?: string | null;
  arbitration_referred_on?: string | null;
  pleadings_completed_on?: string | null;
  award_on?: string | null;
  award_amount?: number | null;
  challenged_on?: string | null;
};

export type Milestone = {
  id: string;
  label: string;
  section: string;
  due: string | null;
  done_on: string | null;
  status: "done" | "overdue" | "due_soon" | "upcoming" | "waiting";
  days_left: number | null;
};

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const addMonths = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

function status(due: string | null, done: string | null, today: string): Pick<Milestone, "status" | "days_left"> {
  if (done) return { status: "done", days_left: null };
  if (!due) return { status: "waiting", days_left: null };
  const left = days(today, due);
  return { status: left < 0 ? "overdue" : left <= 14 ? "due_soon" : "upcoming", days_left: left };
}

export const CASE_CAVEAT =
  "Time limits as reported for the MSMED (Amendment) Act 2026 (assent 13 Aug 2026). Commencement is reported differently by different sources, and the mediation timelines may apply only once Mediation Act 2023 s.62 is operationalised. Treat these as targets to follow up on, not settled deadlines. Not legal advice.";

export const CASE_SOURCES = [
  "https://www.barandbench.com/law-firms/view-point/the-msmed-amendment-act-2026-reinforcing-the-regime-for-timely-payments",
  "https://busy.in/business-updates/msme-amendment-act-2026-what-businesses-should-know/",
];

export function caseClock(ev: CaseEvents, today: string) {
  const ms: Milestone[] = [];
  const push = (m: Omit<Milestone, "status" | "days_left">) => ms.push({ ...m, ...status(m.due, m.done_on, today) });

  const mediationDone = ev.settled_on ?? ev.mediation_ended_on ?? null;
  push({ id: "mediation", label: "Mediation to finish", section: "s.18(3A): 90 days from the date of reference", due: addDays(ev.filed_on, 90), done_on: mediationDone });
  if (ev.settled_on) {
    push({ id: "settled", label: "Settled in mediation; recoverable like an award if unpaid", section: "s.18A: recovery as arrears of land revenue", due: null, done_on: ev.settled_on });
  } else {
    push({ id: "referral", label: "Referral to arbitration after mediation fails", section: "s.18(4): within 30 days of mediation ending", due: ev.mediation_ended_on ? addDays(ev.mediation_ended_on, 30) : null, done_on: ev.arbitration_referred_on ?? null });
    push({ id: "award", label: "Arbitral award", section: "s.18(4A): within 90 days of completion of pleadings", due: ev.pleadings_completed_on ? addDays(ev.pleadings_completed_on, 90) : null, done_on: ev.award_on ?? null });
    if (ev.award_on) {
      if (ev.challenged_on) {
        push({ id: "deposit", label: `Buyer must deposit 75% to challenge${ev.award_amount ? ` (₹${Math.round(ev.award_amount * 0.75).toLocaleString("en-IN")})` : ""}`, section: "s.19: pre-deposit of 75% of the award", due: null, done_on: ev.challenged_on });
        push({ id: "release", label: "Ask the court to release part of the deposit if the challenge is still pending", section: "s.19(2) proviso: after 6 months (reported as at least 50%; sources differ on whether mandatory)", due: addMonths(ev.challenged_on, 6), done_on: null });
      } else {
        push({ id: "recovery", label: "If unpaid and not challenged, seek recovery as arrears of land revenue", section: "s.18A (new), once in force", due: addMonths(ev.award_on, 3), done_on: null });
      }
    }
  }
  const next = ms.find((m) => m.status === "overdue" || m.status === "due_soon" || m.status === "upcoming") ?? null;
  const stage = ev.settled_on ? "settled" : ev.award_on ? (ev.challenged_on ? "award_challenged" : "award") : ev.pleadings_completed_on || ev.arbitration_referred_on ? "arbitration" : ev.mediation_ended_on ? "mediation_failed" : "mediation";
  return { filed_on: ev.filed_on, stage, milestones: ms, next, caveat: CASE_CAVEAT, sources: CASE_SOURCES };
}
