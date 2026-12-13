import type { BuyerScore, InvoiceRow } from "@/lib/client";
import type { Retention } from "@/lib/retention-rules";

export type Delivery = {
  channel: "whatsapp";
  status: "sent" | "simulated" | "skipped" | "failed";
  reason?: string;
  message_id?: string;
  template?: string;
  at?: string;
};

export type Message = {
  id: string;
  direction: "out" | "in";
  channel: string;
  stage: string | null;
  language: string | null;
  body: string;
  body_en: string | null;
  created_at: string;
  delivery?: Delivery | null;
};

export type CallTurn = { role: "agent" | "buyer"; text: string; english?: string | null; intent?: string | null; at?: string };

export type Call = {
  id: string;
  language: string;
  turns: CallTurn[];
  status: "live" | "ended";
  outcome: string | null;
  promise_date: string | null;
  created_at: string;
};

export type Letter = { id: string; body: string; status: "draft" | "approved"; approved_at: string | null; source?: string; created_at?: string };

export type LadderStep = {
  stage: string;
  seq: number;
  trigger_date: string;
  status: "pending" | "done" | "ready" | "awaiting_approval" | "approved" | "skipped";
  label: string;
  kind: "message" | "call" | "letter" | "packet" | "info" | undefined;
  payload: unknown;
  done_at: string | null;
};

export type Interest = {
  principal: number;
  dueDate: string;
  asOf: string;
  daysOverdue: number;
  bankRatePct: number;
  annualRatePct: number;
  monthlyRatePct: number;
  monthlyRests: number;
  extraDays: number;
  interest: number;
  totalDue: number;
  formula: string;
  workings: string;
  note: string;
  invoice_total?: number;
  paid?: number;
  outstanding_principal?: number;
  tranches?: { amount: number; until: string; interest: number }[];
};

export type BuyerCost = {
  applies: boolean;
  headline: string;
  note: string;
  items: {
    id: string;
    label: string;
    amount: number | null;
    date: string | null;
    status: "now" | "upcoming" | "not_applicable";
    basis: string;
  }[];
};

export type Payment = { amount: number; date: string; method?: string; reference?: string };
export type PlanRow = { amount: number; date: string; paid_target?: number; broken?: boolean };

export type CostEvent = {
  feature: string;
  provider: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  audio_seconds: number;
  chars: number;
  cost_usd: number;
  via_gateway: string | null;
  receipt: unknown;
  created_at: string;
};

export type AuditRow = { id: number | string; actor: string; action: string; detail: unknown; created_at: string };

export type InvoiceDetail = {
  invoice: InvoiceRow & {
    items: { description: string; qty: number; unit: string; rate: number; amount: number }[];
    subtotal: number;
    gst_rate: number;
    gst_amount: number;
    doc_type: string;
    agreed_due_date: string | null;
    paid_at: string | null;
    source: string;
    transcript: string | null;
    language: string | null;
    payments: Payment[];
    plan: PlanRow[] | null;
    irn: string | null;
    irn_date: string | null;
    gateway_link_url: string | null;
    credited?: number;
    dispute?: { status: "open" | "resolved"; category: string; reason: string | null; channel: string; raised_on: string; resolution?: string; resolved_on?: string; credit_amount?: number; note?: string | null } | null;
    offer?: { option: string; amount: number; pay_by: string; interest_waived: number; status: "open" | "accepted" | "expired" | "withdrawn"; made_on: string } | null;
    interest_settled?: { received: number; waived: number; on: string } | null;
    retention?: Retention | null;
    supply_kind?: string | null;
    proposal?: { instalments: { amount: number; date: string }[]; clamped: string[]; made_on: string; channel: string } | null;
  };
  buyer: {
    id: string;
    name: string;
    contact_name: string | null;
    phone: string | null;
    language: string;
    gstin: string | null;
    address: string | null;
    whatsapp_opt_in_at?: string | null;
    risk_note?: string | null;
  } | null;
  today: string;
  due_rule: string;
  interest: Interest;
  buyer_cost: BuyerCost;
  buyer_deadlines: { id: string; date: string; label: string; in_days: number; nudged?: boolean }[];
  buyer_score: BuyerScore | null;
  limitation?: { time_bar: string; basis: string; note?: string | null; days_left: number; expired: boolean; warn: boolean } | null;
  settlement: {
    as_of: string;
    full_claim: number;
    options: { id: string; label: string; amount: number; pay_by: string | null; waives: string }[];
    note: string;
  } | null;
  financing: { option: string; title: string; detail: string; checklist: string[]; note: string } | null;
  ladder: LadderStep[];
  messages: Message[];
  calls: Call[];
  letter: Letter | null;
  cost: { total_usd: number; total_inr: number; receipts: number; events: CostEvent[] };
  audit: AuditRow[];
};
