"use client";

import type { CashForecast } from "./insights";

/** Same-origin JSON fetch for the Bakaya API. Throws an Error with the server's message. */
export async function api<T = unknown>(
  path: string,
  init?: Omit<RequestInit, "body"> & { body?: unknown; form?: FormData },
): Promise<T> {
  const { body, form, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    method: rest.method ?? (body !== undefined || form ? "POST" : "GET"),
    headers: form ? rest.headers : { "content-type": "application/json", ...rest.headers },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    credentials: "same-origin",
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const d = data as { error?: string; issues?: { path: string; message: string }[] } | null;
    const detail = d?.issues?.map((i) => `${i.path}: ${i.message}`).join("; ");
    const err = new Error(d?.error ? (detail ? `${d.error} (${detail})` : d.error) : `Request failed (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return data as T;
}

export const inr = (n: number | null | undefined, digits = (n ?? 0) % 1 ? 2 : 0) =>
  `₹${(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const fmtDate = (d: string | null | undefined) => {
  if (!d) return "–";
  const dt = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const fmtDateTime = (d: string | null | undefined) => {
  if (!d) return "–";
  return new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export const LANG_NAME: Record<string, string> = {
  "od-IN": "Odia",
  "hi-IN": "Hindi",
  "bn-IN": "Bengali",
  "en-IN": "English",
};

export const STAGE_LABEL: Record<string, string> = {
  invoice_sent: "Invoice sent",
  pre_due_reminder: "Reminder, 3 days before due",
  due_day_reminder: "Reminder on the due date",
  firm_reminder: "Firm reminder citing the Act",
  voice_call: "Voice call to the buyer",
  demand_letter: "Demand letter",
  odr_packet: "ODR filing packet",
};

export const STATUS_LABEL: Record<string, string> = {
  unpaid: "Unpaid",
  promised: "Promised",
  paid: "Paid",
  disputed: "Disputed",
  stopped: "Stopped",
};

export const ACTION_LABEL: Record<string, string> = {
  voice_call: "Call the buyer",
  demand_letter: "Draft the demand letter",
  odr_packet: "Prepare the ODR packet",
};

// ---- API shapes used by the UI (subset of what the server returns) ----

export type Business = {
  id: string;
  name: string;
  owner_name: string;
  udyam_no: string;
  category: string;
  nic_code: string;
  gstin: string | null;
  upi_id: string;
  language: string;
  city?: string;
  clock_offset_days: number;
};

export type BuyerScore = {
  score: number;
  grade: "A" | "B" | "C" | "D";
  invoices: number;
  paid: number;
  paid_on_time: number;
  avg_days_late: number;
  open_overdue: number;
  broken_promises: number;
  summary: string;
};

export type InvoiceRow = {
  id: string;
  number: string;
  buyer_id: string;
  buyer_name: string;
  buyer_language: string;
  invoice_date: string;
  acceptance_date: string;
  due_date: string;
  total: number;
  balance: number;
  amount_paid: number;
  status: "unpaid" | "promised" | "paid" | "disputed" | "stopped";
  pay_url: string;
  days_overdue: number;
  days_to_due: number;
  interest_accrued: number;
  total_due_now: number;
  ai_cost_usd: number;
  next_stage: string | null;
  next_date: string | null;
  open_action: "voice_call" | "demand_letter" | "odr_packet" | null;
  open_action_status?: string | null;
  plan?: { date: string; amount: number; broken?: boolean }[] | null;
  mandate?: { status: "active" | "revoked"; created_at: string } | null;
  promise_date?: string | null;
  items?: { description: string; qty: number; unit: string; rate: number; amount?: number }[];
};

export type Dashboard = {
  business: Business;
  today: string;
  clock_offset_days: number;
  eligibility: { eligible: boolean; checks: { id: string; label: string; pass: boolean; detail: string }[]; flags: string[] };
  kpis: {
    outstanding: number;
    overdue: number;
    overdue_count: number;
    interest_accrued: number;
    recovered: number;
    recovered_count: number;
    ai_cost_usd: number;
    ai_cost_inr: number;
    ai_calls: number;
    cost_per_recovery_inr: number | null;
    actions_waiting: number;
    part_paid_count?: number;
  };
  buyers: { buyer_id: string; buyer_name: string; outstanding: number; max_days_overdue: number; invoices: number; score?: BuyerScore }[];
  invoices: InvoiceRow[];
  audit: { id: string; invoice_id: string | null; actor: string; action: string; detail: unknown; created_at: string }[];
  cash_forecast?: CashForecast;
  ageing?: import("@/components/app/dashboard-extras").Ageing;
  worklist?: import("@/lib/worklist").Worklist;
};
