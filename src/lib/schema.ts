// Every table carries business_id. Every query in lib/repo.ts filters on it,
// so one business can never read another business's rows (tenant isolation).
// Dates are stored as ISO strings (YYYY-MM-DD) so pg and PGlite behave the same.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  udyam_no TEXT,
  category TEXT,
  nic_code TEXT,
  gstin TEXT,
  upi_id TEXT,
  language TEXT NOT NULL DEFAULT 'en-IN',
  clock_offset_days INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS buyers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_name TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  gstin TEXT,
  language TEXT NOT NULL DEFAULT 'hi-IN',
  risk_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS buyers_biz ON buyers(business_id);
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  buyer_id TEXT NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  items JSONB NOT NULL,
  subtotal DOUBLE PRECISION NOT NULL,
  gst_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  gst_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  total DOUBLE PRECISION NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'tax_invoice',
  invoice_date TEXT NOT NULL,
  acceptance_date TEXT NOT NULL,
  agreed_due_date TEXT,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  pay_token TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL DEFAULT 'manual',
  transcript TEXT,
  language TEXT,
  promise_date TEXT,
  paid_at TEXT,
  paid_amount DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS invoices_biz ON invoices(business_id);
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ladder_steps (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  seq INTEGER NOT NULL,
  trigger_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payload JSONB,
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ladder_inv ON ladder_steps(invoice_id);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  channel TEXT NOT NULL,
  stage TEXT,
  language TEXT,
  body TEXT NOT NULL,
  body_en TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_inv ON messages(invoice_id);
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  turns JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'live',
  outcome TEXT,
  promise_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS letters (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ai_events (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT,
  feature TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  audio_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  chars INTEGER NOT NULL DEFAULT 0,
  cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  via_gateway TEXT,
  receipt JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_events_biz ON ai_events(business_id);
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_biz ON audit_log(business_id);
CREATE TABLE IF NOT EXISTS statements (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  as_of TEXT NOT NULL,
  balance DOUBLE PRECISION NOT NULL,
  lines JSONB NOT NULL,
  confirmed_at TIMESTAMPTZ,
  confirmed_by TEXT,
  disputed_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS odr_cases (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  buyer_id TEXT NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
  events JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS odr_cases_buyer ON odr_cases(business_id, buyer_id);
CREATE TABLE IF NOT EXISTS eval_runs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  mode TEXT NOT NULL,
  model TEXT,
  caller TEXT,
  summary JSONB NOT NULL,
  report TEXT NOT NULL,
  results JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eval_runs_kind ON eval_runs(kind, created_at DESC);
CREATE TABLE IF NOT EXISTS clusters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('weavers_society','dic','association')),
  district TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  demo_owner_id TEXT UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cluster_members (
  cluster_id TEXT NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  consent_at TIMESTAMPTZ,
  consent_scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY(cluster_id, business_id)
);
CREATE INDEX IF NOT EXISTS cluster_member_business ON cluster_members(business_id);
-- Columns added after the first release. Kept after every CREATE TABLE so a fresh database works.
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attachments_invoice ON attachments(business_id, invoice_id);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payments JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS plan JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS gateway_link_id TEXT;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at TIMESTAMPTZ;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS whatsapp_opt_in_source TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivery JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS gateway_link_url TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS wa_phone_number_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS dispute JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS offer JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS interest_settled JSONB;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS portal_token TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sandbox_of TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS negotiation JSONB;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS voice_clone JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS proposal JSONB;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS variant TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sent_on TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS at TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS prev_hash TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS hash TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS remittances JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS irn TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS irn_date TEXT;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS credit_limit NUMERIC;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS credit_days INTEGER;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS owner_draft JSONB;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS synthetic_cluster_id TEXT REFERENCES clusters(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS synthetic_members ON businesses(synthetic_cluster_id);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ca_token TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ca_token_at TEXT;
ALTER TABLE buyers ADD COLUMN IF NOT EXISTS erased_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mandate JSONB;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS udyam_registered_on TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS retention JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supply_kind TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS buyers_portal_token ON buyers(portal_token);
`;
