/**
 * "Ask Bakaya": read-only tools the owner's question can use, over one
 * snapshot of the owner's own data (the dashboard). Pure functions, so the
 * tool behaviour and the no-model fallback are unit-tested.
 *
 * Nothing here writes. Buyer names and notes come from the database and may
 * contain text a buyer typed; the model is told to treat tool results as data.
 */
import { z } from "zod";
import type { CashForecast } from "./insights";
import { addDays } from "./legal";
import type { Lang } from "./templates";

export type SnapInvoice = {
  id: string;
  number: string;
  buyer_id: string;
  buyer_name: string;
  total: number;
  balance: number;
  amount_paid: number;
  credited?: number;
  due_date: string;
  days_overdue: number;
  status: string;
  interest_accrued: number;
  promise_date: string | null;
  next_stage: string | null;
  next_date: string | null;
  open_action: string | null;
};

export type Snapshot = {
  today: string;
  business: { name: string; owner_name?: string | null };
  kpis: { outstanding: number; overdue: number; overdue_count: number; interest_accrued: number; recovered: number; actions_waiting: number };
  buyers: { buyer_id: string; buyer_name: string; outstanding: number; max_days_overdue: number; invoices: number; score: { grade: string; score: number; summary: string } | null }[];
  cash_forecast: CashForecast;
  invoices: SnapInvoice[];
  ageing?: { buckets: { id: string; label: string; amount: number; share: number }[]; beyond_45_days: number; dso_days: number | null; avg_days_to_pay: number | null; on_time_share: number | null };
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const compact = (i: SnapInvoice) => ({
  number: i.number,
  buyer: i.buyer_name,
  original_invoice_total: i.total,
  cash_received: i.amount_paid,
  credited: i.credited ?? 0,
  balance: r2(i.balance),
  due_date: i.due_date,
  days_overdue: i.days_overdue,
  status: i.status,
  interest_so_far: r2(i.interest_accrued),
  promise_date: i.promise_date,
  next_step: i.next_stage ? `${i.next_stage} on ${i.next_date}` : null,
  waiting_for_owner: i.open_action,
});

/** Loose name match: every word of the query appears in the buyer name, else any word does. */
export function matchBuyer<T extends { buyer_name: string }>(rows: T[], name: string): T | null {
  const exact = rows.find((r) => r.buyer_name.toLowerCase() === name.toLowerCase());
  if (exact) return exact;
  const words = name.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1 && !["pvt", "ltd", "the", "and"].includes(w));
  if (!words.length) return null;
  const all = rows.find((r) => words.every((w) => r.buyer_name.toLowerCase().includes(w)));
  return all ?? rows.find((r) => words.some((w) => r.buyer_name.toLowerCase().includes(w))) ?? null;
}

export const TOOL_INPUTS = {
  business_summary: z.object({}).strict(),
  list_invoices: z
    .object({
      status: z.enum(["overdue", "open", "paid", "promised", "disputed", "all"]).describe("overdue = open and past due"),
      buyer: z.string().max(120).nullable().describe("Part of a buyer name, or null for all buyers"),
      limit: z.number().int().min(1).max(20).describe("Most rows to return"),
    })
    .strict(),
  buyer_profile: z.object({ name: z.string().min(1).max(120).describe("Buyer name or part of it") }).strict(),
  cash_forecast: z.object({}).strict(),
  next_actions: z.object({}).strict(),
  receivables_ageing: z.object({}).strict(),
} as const;

export type ToolName = keyof typeof TOOL_INPUTS;

export const TOOL_DESCRIPTIONS: Record<ToolName, string> = {
  business_summary: "Totals for the owner's business today: outstanding, overdue, interest accrued, recovered, actions waiting, and the buyers who owe most.",
  list_invoices: "Invoices filtered by status and optionally by buyer, with balance, due date, days overdue, interest so far, promise date and next ladder step.",
  buyer_profile: "One buyer: amount owed, oldest delay, payment-behaviour grade and their open invoices.",
  cash_forecast: "Money expected in the next 7 and 30 days from scheduled balances, weighted by each buyer's payment record. Disputed and unscheduled overdue amounts are excluded from expected cash.",
  receivables_ageing: "How old the unpaid money is (not due, 1–15, 16–45, 46–90, 90+ days late), the amount beyond 45 days, days sales outstanding, average days to pay and the on-time share.",
  next_actions: "What needs the owner now (approve a letter, start a call, file on ODR) and the ladder steps due in the next 7 days.",
};

export function runTool(snap: Snapshot, name: ToolName, rawInput: unknown) {
  const parsed = TOOL_INPUTS[name].safeParse(rawInput ?? {});
  if (!parsed.success) return { error: "invalid input", issues: parsed.error.issues.map((i) => i.message) };
  const open = snap.invoices.filter((i) => i.status !== "paid");
  switch (name) {
    case "business_summary":
      return {
        today: snap.today,
        outstanding: snap.kpis.outstanding,
        open_invoices: open.length,
        overdue: snap.kpis.overdue,
        overdue_invoices: snap.kpis.overdue_count,
        interest_accrued: snap.kpis.interest_accrued,
        recovered: snap.kpis.recovered,
        actions_waiting_for_owner: snap.kpis.actions_waiting,
        top_buyers: snap.buyers.slice(0, 5).map((b) => ({ buyer: b.buyer_name, owes: r2(b.outstanding), invoices: b.invoices, max_days_overdue: b.max_days_overdue, grade: b.score?.grade ?? null })),
      };
    case "list_invoices": {
      const input = parsed.data as z.infer<(typeof TOOL_INPUTS)["list_invoices"]>;
      let rows = snap.invoices;
      if (input.status === "overdue") rows = open.filter((i) => i.days_overdue > 0);
      else if (input.status === "open") rows = open;
      else if (input.status !== "all") rows = rows.filter((i) => i.status === input.status);
      if (input.buyer) {
        const b = matchBuyer(rows, input.buyer);
        rows = b ? rows.filter((i) => i.buyer_id === b.buyer_id) : [];
      }
      rows = [...rows].sort((a, b) => input.status === "promised"
        ? (a.promise_date ?? "9999").localeCompare(b.promise_date ?? "9999")
        : b.days_overdue - a.days_overdue || b.balance - a.balance);
      const countBy = (end: string) => rows.filter((i) => i.promise_date && i.promise_date <= end).length;
      return {
        count: rows.length,
        invoices: rows.slice(0, input.limit).map(compact),
        ...(input.status === "promised" && {
          due_by_today: countBy(snap.today),
          due_within_week: countBy(addDays(snap.today, 7)),
        }),
      };
    }
    case "buyer_profile": {
      const { name: q } = parsed.data as { name: string };
      const b = matchBuyer([...snap.buyers, ...snap.invoices], q);
      if (!b) return { found: false, known_buyers: snap.buyers.map((x) => x.buyer_name) };
      const invs = snap.invoices.filter((i) => i.buyer_id === b.buyer_id);
      const owed = snap.buyers.find((x) => x.buyer_id === b.buyer_id);
      return {
        found: true,
        buyer: b.buyer_name,
        owes: r2(owed?.outstanding ?? 0),
        max_days_overdue: owed?.max_days_overdue ?? 0,
        grade: owed?.score?.grade ?? null,
        record: owed?.score?.summary ?? null,
        paid_invoices: invs.filter((i) => i.status === "paid").length,
        invoices: invs.map(compact),
      };
    }
    case "cash_forecast": {
      const { by_date, ...forecast } = snap.cash_forecast;
      const end = addDays(snap.today, 7);
      const expected_week = by_date.filter((r) => r.date >= snap.today && r.date <= end).reduce((sum, r) => sum + r.weighted, 0);
      return { ...forecast, expected_week, by_date: by_date.slice(0, 10) };
    }
    case "receivables_ageing":
      return snap.ageing ? { buckets: snap.ageing.buckets, beyond_45_days: snap.ageing.beyond_45_days, dso_days: snap.ageing.dso_days, avg_days_to_pay: snap.ageing.avg_days_to_pay, on_time_share: snap.ageing.on_time_share } : { error: "not available" };
    case "next_actions": {
      const soon = addDays(snap.today, 7);
      const active = open.filter((i) => i.status !== "disputed" && i.status !== "stopped");
      const onHold = (i: SnapInvoice, stage: string | null) =>
        i.status === "promised" && i.promise_date && i.promise_date >= snap.today &&
        ["pre_due_reminder", "due_day_reminder", "firm_reminder", "voice_call"].includes(stage ?? "");
      return {
        waiting_for_owner: [
          ...active.filter((i) => i.open_action && !onHold(i, i.open_action)).map((i) => ({ invoice: i.number, buyer: i.buyer_name, action: i.open_action })),
          ...open.filter((i) => i.status === "disputed").map((i) => ({ invoice: i.number, buyer: i.buyer_name, action: "resolve_dispute" })),
        ],
        due_this_week: active.filter((i) => i.next_date && i.next_date <= soon && !onHold(i, i.next_stage)).map((i) => ({ invoice: i.number, buyer: i.buyer_name, step: i.next_stage, date: i.next_date })),
      };
    }
  }
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Answer without a model: the summary the owner most often wants, in their language. */
export function fallbackAnswer(snap: Snapshot, lang: Lang): string {
  const k = snap.kpis;
  const open = snap.invoices.filter((i) => i.status !== "paid").length;
  const top = snap.buyers[0];
  const v = { out: inr(k.outstanding), open, over: inr(k.overdue), overN: k.overdue_count, top: top?.buyer_name ?? "-", topAmt: inr(top?.outstanding ?? 0), topDays: top?.max_days_overdue ?? 0, wait: k.actions_waiting };
  switch (lang) {
    case "hi-IN":
      return `कुल ${v.out} बकाया है, ${v.open} invoices में। ${v.over} की तारीख निकल चुकी है (${v.overN} invoices)। सबसे ज़्यादा ${v.top} पर ${v.topAmt} है, ${v.topDays} दिन की देरी। ${v.wait} काम आपकी मंज़ूरी का इंतज़ार कर रहे हैं।`;
    case "od-IN":
      return `ମୋଟ ${v.out} ବାକି ଅଛି, ${v.open} ଟି invoice ରେ। ${v.over} ର ତାରିଖ ପାର ହୋଇଛି (${v.overN} ଟି invoice)। ସବୁଠାରୁ ଅଧିକ ${v.top} ଙ୍କ ଠାରେ ${v.topAmt}, ${v.topDays} ଦିନ ବିଳମ୍ବ। ${v.wait} ଟି କାମ ଆପଣଙ୍କ ଅନୁମୋଦନ ପାଇଁ ଅପେକ୍ଷା କରୁଛି।`;
    case "bn-IN":
      return `মোট ${v.out} বাকি, ${v.open}টি invoice-এ। ${v.over}-এর তারিখ পেরিয়ে গেছে (${v.overN}টি invoice)। সবচেয়ে বেশি ${v.top}-এর কাছে ${v.topAmt}, ${v.topDays} দিন দেরি। ${v.wait}টি কাজ আপনার অনুমোদনের অপেক্ষায়।`;
    default:
      return `${v.out} is outstanding across ${v.open} invoices. ${v.over} is past due (${v.overN} invoices). ${v.top} owes the most, ${v.topAmt}, up to ${v.topDays} days late. ${v.wait} actions are waiting for you.`;
  }
}

/** Language from the script of the question; null for Latin script (English or romanised). */
export function scriptLanguage(text: string): Lang | null {
  if (/[଀-୿]/.test(text)) return "od-IN";
  if (/[ঀ-৿]/.test(text)) return "bn-IN";
  if (/[ऀ-ॿ]/.test(text)) return "hi-IN";
  return null;
}
