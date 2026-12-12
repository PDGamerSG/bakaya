import { LADDER } from "./ladder";
import { addDays, round2, statutoryDueDate, statutoryInterest } from "./legal";

/**
 * A simulation, not field data. It runs Bakaya's real ladder offsets and the
 * real s.15/s.16 rules over synthetic invoices whose buyers behave according to
 * assumptions the visitor can change. It compares that with an owner who
 * chases by hand. Every number it produces depends on those assumptions.
 */

export type SimParams = {
  invoices: number;
  /** Chance a "forgets to pay" buyer pays after one polite message. */
  politeResponse: number;
  /** Share of buyers who stretch payment until pressed (the rest of the bad payers are chronic). */
  stretcherShare: number;
  /** Share of buyers who only move once a formal case is filed. */
  chronicShare: number;
  /** Days between the owner's own follow-ups when chasing by hand. */
  manualGapDays: number;
  seed: number;
};

export const DEFAULT_SIM: SimParams = { invoices: 400, politeResponse: 0.45, stretcherShare: 0.25, chronicShare: 0.1, manualGapDays: 30, seed: 7 };

export const HORIZON_DAYS = 240; // days after the sale we follow each invoice

type Profile = "prompt" | "forgetful" | "stretcher" | "chronic";
type Touch = "message" | "firm" | "call" | "letter" | "case";

/** Chance that each kind of follow-up makes a buyer of each profile pay. Assumptions. */
function response(p: SimParams, profile: Profile, touch: Touch): number {
  switch (profile) {
    case "prompt":
      return 1;
    case "forgetful":
      return touch === "message" ? p.politeResponse : Math.min(0.95, p.politeResponse + 0.25);
    case "stretcher":
      return { message: 0.05, firm: 0.3, call: 0.45, letter: 0.55, case: 0.8 }[touch];
    case "chronic":
      return touch === "case" ? 0.6 : 0.02;
  }
}

// Small seeded generator so the same settings always give the same run.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Invoice = { amount: number; profile: Profile; due: number; capped: boolean };

function makeInvoices(p: SimParams): Invoice[] {
  const r = rng(p.seed);
  const forgetfulShare = Math.max(0, 1 - 0.35 - p.stretcherShare - p.chronicShare);
  const out: Invoice[] = [];
  for (let i = 0; i < p.invoices; i++) {
    const x = r();
    const profile: Profile = x < 0.35 ? "prompt" : x < 0.35 + forgetfulShare ? "forgetful" : x < 0.35 + forgetfulShare + p.stretcherShare ? "stretcher" : "chronic";
    // Amounts between about ₹20,000 and ₹4 lakh, most near ₹1 lakh.
    const amount = Math.round(20000 * Math.exp(r() * 3));
    const credit = [0, 15, 30, 45, 60, 90][Math.floor(r() * 6)];
    const sale = "2026-01-01";
    const due = statutoryDueDate(sale, credit ? addDays(sale, credit) : null);
    out.push({ amount, profile, due: (Date.parse(due.dueDate) - Date.parse(sale)) / 86_400_000, capped: due.capped });
  }
  return out;
}

type Outcome = { paidDay: number | null; viaCase: boolean; touches: Touch[] };

/** Follow-ups by day after the sale, for each way of chasing. */
function bakayaTouches(due: number): { day: number; touch: Touch }[] {
  const kind: Record<string, Touch> = { pre_due_reminder: "message", due_day_reminder: "message", firm_reminder: "firm", voice_call: "call", demand_letter: "letter", odr_packet: "case" };
  return LADDER.filter((l) => kind[l.stage]).map((l) => ({ day: due + l.offset, touch: kind[l.stage] }));
}

function manualTouches(due: number, gap: number): { day: number; touch: Touch }[] {
  // The owner sends a message some days after the due date, then rings every `gap` days. No formal case.
  const out: { day: number; touch: Touch }[] = [];
  for (let d = due + Math.round(gap / 2), n = 0; d < HORIZON_DAYS; d += gap, n++) out.push({ day: d, touch: n === 0 ? "message" : "call" });
  return out;
}

function play(inv: Invoice, touches: { day: number; touch: Touch }[], p: SimParams, r: () => number): Outcome {
  if (inv.profile === "prompt") return { paidDay: inv.due - Math.floor(r() * 3), viaCase: false, touches: [] };
  const made: Touch[] = [];
  for (const t of touches) {
    if (t.day >= HORIZON_DAYS) break;
    made.push(t.touch);
    if (r() < response(p, inv.profile, t.touch)) {
      // Formal cases take time: conciliation, then an award (assumed 30 to 90 days).
      const lag = t.touch === "case" ? 30 + Math.floor(r() * 60) : 1 + Math.floor(r() * 5);
      const day = t.day + lag;
      return day < HORIZON_DAYS ? { paidDay: day, viaCase: t.touch === "case", touches: made } : { paidDay: null, viaCase: false, touches: made };
    }
  }
  return { paidDay: null, viaCase: false, touches: made };
}

export type ArmResult = {
  label: string;
  collectedPct: number;
  onTimePct: number;
  within90Pct: number;
  medianDays: number | null;
  stuckAmount: number;
  interestClaim: number;
  cases: number;
  /** Follow-ups sent or made, per invoice. */
  followUpsPerInvoice: number;
  /** Follow-ups that need the owner, per invoice: every one when chasing by hand; with the ladder only calls, letters and case packets, each an approval. */
  ownerStepsPerInvoice: number;
  /** Share of invoice value collected by each day after the sale (0 to HORIZON_DAYS, every 5 days). */
  curve: { day: number; pct: number }[];
};

function summarise(label: string, invs: Invoice[], outs: Outcome[], ownerTouches: (t: Touch) => boolean): ArmResult {
  const total = invs.reduce((s, i) => s + i.amount, 0);
  const paid = outs.map((o, k) => ({ o, inv: invs[k] }));
  const days = paid.filter((x) => x.o.paidDay !== null).map((x) => x.o.paidDay as number).sort((a, b) => a - b);
  const valueBy = (d: number) => paid.filter((x) => x.o.paidDay !== null && (x.o.paidDay as number) <= d).reduce((s, x) => s + x.inv.amount, 0);
  const sale = "2026-01-01";
  const interestClaim = paid.reduce((s, x) => {
    const end = x.o.paidDay ?? HORIZON_DAYS;
    if (end <= x.inv.due) return s;
    return s + statutoryInterest(x.inv.amount, addDays(sale, x.inv.due), addDays(sale, end)).interest;
  }, 0);
  return {
    label,
    collectedPct: round2((valueBy(HORIZON_DAYS) / total) * 100),
    onTimePct: round2((paid.filter((x) => x.o.paidDay !== null && (x.o.paidDay as number) <= x.inv.due).length / invs.length) * 100),
    within90Pct: round2((valueBy(90) / total) * 100),
    medianDays: days.length >= invs.length / 2 ? days[Math.floor(invs.length / 2)] : null,
    stuckAmount: total - valueBy(HORIZON_DAYS),
    interestClaim: round2(interestClaim),
    cases: outs.filter((o) => o.viaCase).length,
    followUpsPerInvoice: round2(outs.reduce((s, o) => s + o.touches.length, 0) / invs.length),
    ownerStepsPerInvoice: round2(outs.reduce((s, o) => s + o.touches.filter(ownerTouches).length, 0) / invs.length),
    curve: Array.from({ length: HORIZON_DAYS / 5 + 1 }, (_, k) => ({ day: k * 5, pct: round2((valueBy(k * 5) / total) * 100) })),
  };
}

export function simulate(params: Partial<SimParams> = {}): { params: SimParams; manual: ArmResult; bakaya: ArmResult; profiles: Record<Profile, number> } {
  const p = { ...DEFAULT_SIM, ...params };
  const invs = makeInvoices(p);
  // Each invoice gets the same random draws in both arms, so the difference comes only from how each one chases.
  const draws = (k: number) => rng(p.seed * 7919 + k + 1);
  const manual = invs.map((inv, k) => play(inv, manualTouches(inv.due, p.manualGapDays), p, draws(k)));
  const bakaya = invs.map((inv, k) => play(inv, bakayaTouches(inv.due), p, draws(k)));
  const profiles = { prompt: 0, forgetful: 0, stretcher: 0, chronic: 0 } as Record<Profile, number>;
  for (const i of invs) profiles[i.profile]++;
  return {
    params: p,
    manual: summarise("Owner chases by hand", invs, manual, () => true),
    bakaya: summarise("Bakaya ladder", invs, bakaya, (t) => t === "call" || t === "letter" || t === "case"),
    profiles,
  };
}

/** The assumptions, written out for the page. */
export const SIM_ASSUMPTIONS = [
  "35% of buyers pay on time whatever happens.",
  "Buyers who forget pay after a polite message with the chance you set, and a little more often after firmer steps.",
  "Buyers who stretch rarely move on a polite message; firm reminders, calls, demand letters and a filed case work progressively better.",
  "Chronic non-payers only move once a formal case is filed, and a case takes 30 to 90 days to produce money.",
  "By hand, the owner sends one message after the due date and then rings at the gap you set. Nobody files a case.",
  "The ladder uses Bakaya's real offsets: 3 days before due, due day, +3 firm, +7 call, +15 demand letter, +30 case packet, which the owner files.",
  "Interest is the real s.16 figure (3× the RBI bank rate, compounded monthly) on each late invoice up to the day it is paid or the end of the run.",
];
