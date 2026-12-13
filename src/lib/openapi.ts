/**
 * OpenAPI 3.1 document for the Bakaya API, served at /api/openapi.
 * Request bodies come from the same zod schemas the routes validate with
 * (lib/schemas.ts). A unit test checks that every route file and method is
 * listed here. API.md has the response shapes and the frontend notes.
 */
import { z } from "zod";
import * as S from "./schemas";

type Auth = "session" | "public" | "token" | "webhook" | "oidc";
type Body = z.ZodType | { multipart: Record<string, { type: "string" | "file"; description: string; required?: boolean }> };
export type Op = { method: "get" | "post" | "patch" | "delete"; path: string; tag: string; summary: string; auth: Auth; body?: Body; query?: Record<string, string>; requiredQuery?: string[] };

const audio = { type: "file" as const, description: "Recorded audio (WebM/WAV/MP3), up to 30 s / 6 MB" };

export const OPERATIONS: Op[] = [
  // Session and setup
  { method: "get", path: "/api/health", tag: "System", summary: "Liveness and database check", auth: "public" },
  { method: "get", path: "/api/config", tag: "System", summary: "Providers on, models, legal constants, call and WhatsApp policy", auth: "public" },
  { method: "get", path: "/api/openapi", tag: "System", summary: "This document", auth: "public" },
  { method: "get", path: "/api/lab/run", tag: "System", summary: "Guard lab: the attack scenarios", auth: "public" },
  { method: "post", path: "/api/lab/run", tag: "System", summary: "Guard lab: run scenarios against real code in throwaway sandboxes", auth: "public", body: S.LabRunBody },
  { method: "get", path: "/api/try", tag: "System", summary: "Try box: sample sale sentences", auth: "public" },
  { method: "post", path: "/api/try", tag: "System", summary: "Try box: one sale sentence to invoice fields, due date, interest and reminders (nothing saved)", auth: "public", body: S.TryBody },
  { method: "get", path: "/api/evals", tag: "System", summary: "Public evals: hand-computed legal cases, guards, extraction results (HTML; ?format=json)", auth: "public", query: { format: "json for data" } },
  { method: "get", path: "/api/session", tag: "Session", summary: "Current business and the demo accounts", auth: "public" },
  { method: "post", path: "/api/session", tag: "Session", summary: "Enter as a demo business (sets the signed cookie)", auth: "public", body: S.SessionBody },
  { method: "delete", path: "/api/session", tag: "Session", summary: "Sign out", auth: "public" },
  { method: "post", path: "/api/demo/start", tag: "Session", summary: "One-click private demo sandbox (signs the visitor in)", auth: "public", body: S.DemoStartBody },
  { method: "post", path: "/api/demo/reset", tag: "Session", summary: "Reseed this business or sandbox only", auth: "session" },
  // Dashboard
  { method: "get", path: "/api/settings/cluster", tag: "Dashboard", summary: "Your association, consent and read-only link", auth: "session" },
  { method: "post", path: "/api/settings/cluster", tag: "Dashboard", summary: "Opt in to association reporting or withdraw consent", auth: "session", body: S.ClusterConsentBody },
  { method: "get", path: "/api/cluster/{token}", tag: "Cluster", summary: "Read-only totals for consenting members with small buyer groups anonymised", auth: "token" },
  { method: "get", path: "/api/activity", tag: "Dashboard", summary: "Recent ledger activity, newest first", auth: "session", query: { since: "After this ISO timestamp", kind: "Messages, Calls, Payments, Promises, Disputes or Legal", limit: "1–250 entries (default 50)", offset: "Entries to skip", buyer: "Buyer ID" } },
  { method: "get", path: "/api/settings/voice", tag: "Dashboard", summary: "Voice availability and enrolment status", auth: "session" },
  { method: "post", path: "/api/settings/voice", tag: "Dashboard", summary: "Save the owner's voice after spoken consent", auth: "session", body: { multipart: {
    audio_file: { type: "file", description: "Owner reading the consent sentence, mono PCM16 WAV, 5–30 s, up to 6 MB", required: true },
    language: { type: "string", description: "Language of the consent sentence (en-IN, hi-IN, bn-IN or od-IN)", required: true },
  } } },
  { method: "delete", path: "/api/settings/voice", tag: "Dashboard", summary: "Remove the owner's voice", auth: "session" },
  { method: "get", path: "/api/dashboard", tag: "Dashboard", summary: "KPIs, invoices, buyer scores, cash forecast", auth: "session", query: { tick: "1 to run due ladder steps first" } },
  { method: "post", path: "/api/clock", tag: "Dashboard", summary: "Move the demo clock and run what came due", auth: "session", body: S.ClockBody },
  { method: "post", path: "/api/ask", tag: "Dashboard", summary: "Ask Bakaya: a question by text or voice, answered in the owner's language from read-only tools", auth: "session", body: S.AskBody },
  { method: "get", path: "/api/insights/reminders", tag: "Dashboard", summary: "Reminder wording experiment: paid and replied within 7 days, per variant", auth: "session" },
  { method: "get", path: "/api/settings/negotiation", tag: "Dashboard", summary: "The owner's negotiation limits", auth: "session" },
  { method: "post", path: "/api/settings/negotiation", tag: "Dashboard", summary: "Set what the agent may offer without asking (parts, latest date, minimum today)", auth: "session", body: S.NegotiationBody },
  { method: "get", path: "/api/audit/verify", tag: "Dashboard", summary: "Re-compute the audit log's hash chain; reports where it breaks", auth: "session" },
  { method: "get", path: "/api/digest", tag: "Dashboard", summary: "Owner briefing in the owner's language", auth: "session", query: { audio: "1 to include spoken audio", provider: "gnani (default when supported and configured) or sarvam" } },
  { method: "get", path: "/api/export", tag: "Dashboard", summary: "Invoices as CSV", auth: "session" },
  { method: "get", path: "/api/export/tally", tag: "Dashboard", summary: "Sales and receipts as Tally import XML", auth: "session", query: { from: "First date, inclusive (YYYY-MM-DD)", to: "Last date, inclusive (YYYY-MM-DD)" }, requiredQuery: ["from", "to"] },
  { method: "get", path: "/api/export/gstr1", tag: "Dashboard", summary: "Prepare GSTR-1 data for the accountant", auth: "session", query: { period: "Invoice month (YYYY-MM)", format: "json (default) or csv (B2B only)" }, requiredQuery: ["period"] },
  // Intake
  { method: "post", path: "/api/intake/transcribe", tag: "Intake", summary: "Speech to text for a voice note", auth: "session", body: { multipart: { audio: { ...audio, required: true }, language: { type: "string", description: "BCP-47 code, or omit to auto-detect" }, provider: { type: "string", description: "gnani (default when supported and configured) or sarvam" } } } },
  { method: "post", path: "/api/intake/extract", tag: "Intake", summary: "Invoice fields from a transcript, with a second-model cross-check when configured", auth: "session", body: S.ExtractBody },
  { method: "post", path: "/api/intake/photo", tag: "Intake", summary: "Invoice fields from a photo of a handwritten bill", auth: "session", body: { multipart: { image: { type: "file", description: "JPEG, PNG, WebP or GIF, up to 5 MB", required: true }, note: { type: "string", description: "Optional hint" } } } },
  // Buyers
  { method: "post", path: "/api/invoices/{id}/supply-kind", tag: "Invoices", summary: "Mark what was supplied (goods, services or works contract); works contracts are flagged in the ODR checks, not blocked", auth: "session", body: S.SupplyKindBody },
  { method: "post", path: "/api/invoices/{id}/retention", tag: "Invoices", summary: "Record retention money held until a release date; the held share moves to its own release invoice, not chased before then", auth: "session", body: S.RetentionBody },
  { method: "get", path: "/api/invoices/{id}/options", tag: "Invoices", summary: "Compare keep chasing, waive interest for quick payment, TReDS and MSEFC filing in rupees and days (estimates)", auth: "session", query: { treds_rate: "annual % (5–20, default 10)", capital: "owner cost of money % (6–36, default 15)" } },
  { method: "post", path: "/api/owner-chat", tag: "Intake", summary: "Owner chat (simulated WhatsApp): a sale becomes a draft invoice to confirm with HAAN/NAHI; anything else is answered by Ask Bakaya", auth: "session", body: S.OwnerChatBody },
  { method: "get", path: "/api/settings/ca", tag: "Settings", summary: "Accountant link status", auth: "session" },
  { method: "post", path: "/api/settings/ca", tag: "Settings", summary: "Create or revoke the accountant's read-only link", auth: "session", body: S.CaLinkBody },
  { method: "get", path: "/api/ca/{token}", tag: "Accountant", summary: "Read-only summary for the owner's accountant: debtors, interest accrued and received, trend, audit-chain check", auth: "public" },
  { method: "get", path: "/api/ca/{token}/export", tag: "Accountant", summary: "Ledger CSV, Tally XML or GSTR-1 through the accountant link", auth: "public", query: { kind: "ledger | tally | gstr1", from: "yyyy-mm-dd (tally)", to: "yyyy-mm-dd (tally)", period: "yyyy-mm (gstr1)", format: "json | csv (gstr1)" } },
  { method: "post", path: "/api/ca/{token}/note", tag: "Accountant", summary: "Accountant leaves a note for the owner (audit log)", auth: "public", body: S.CaNoteBody },
  { method: "get", path: "/api/buyers/{id}/odr-bundle", tag: "Filing", summary: "ZIP for an MSME ODR filing: application, invoice copies, approved letters, interest working, communication log, audit-log extract and a pre-flight checklist", auth: "session" },
  { method: "get", path: "/api/portal/{token}/my-data", tag: "Buyer", summary: "Buyer downloads the data held about them (JSON)", auth: "public" },
  { method: "post", path: "/api/portal/{token}/erase", tag: "Buyer", summary: "Buyer asks for erasure: automated contact stops, contact details are removed, legal-claim records are kept", auth: "public" },
  { method: "post", path: "/api/pay/{token}/mandate", tag: "Buyer", summary: "Buyer sets up or cancels UPI AutoPay for an agreed instalment plan (test mode)", auth: "public", body: S.MandateBody },
  { method: "post", path: "/api/settings/udyam", tag: "Settings", summary: "Set the Udyam registration date (flags invoices dated before it)", auth: "session", body: S.UdyamDateBody },
  { method: "get", path: "/api/invoices/{id}/attachments", tag: "Invoices", summary: "Proof of delivery or acceptance attached to the invoice", auth: "session" },
  { method: "post", path: "/api/invoices/{id}/attachments", tag: "Invoices", summary: "Attach a JPEG, PNG or PDF (≤1 MB, type checked from the bytes; SHA-256 recorded in the audit chain)", auth: "session" },
  { method: "get", path: "/api/invoices/{id}/attachments/{aid}", tag: "Invoices", summary: "Download an attachment", auth: "session" },
  { method: "get", path: "/api/reports", tag: "Dashboard", summary: "Monthly invoiced vs collected, receivables, DSO, Collection Effectiveness Index, on-time share and buyer concentration", auth: "session", query: { months: "3 to 12, default 9" } },
  { method: "get", path: "/api/buyers", tag: "Buyers", summary: "List buyers with balances, payment history and credit summaries (?inbox=1 for conversation previews)", auth: "session", query: { inbox: "1 for conversation previews and follow-up counts" } },
  { method: "get", path: "/api/buyers/{id}/overview", tag: "Buyers", summary: "Buyer profile, payment timing, invoices and timeline", auth: "session" },
  { method: "get", path: "/api/buyers/{id}/thread", tag: "Buyers", summary: "Buyer messages, calls, payments and oldest open invoice", auth: "session" },
  { method: "post", path: "/api/buyers", tag: "Buyers", summary: "Add a buyer (GSTIN checksum validated)", auth: "session", body: S.BuyerBody },
  { method: "get", path: "/api/buyers/{id}/statement", tag: "Buyers", summary: "Statements of account sent to this buyer", auth: "session" },
  { method: "get", path: "/api/buyers/{id}/msme1", tag: "Buyers", summary: "Supplier statement for Form MSME-1", auth: "session", query: { period: "YYYY-H1 (Apr–Sep) or YYYY-H2 (Oct–Mar), defaults to the last completed half-year", format: "html (default) or csv" } },
  { method: "post", path: "/api/buyers/{id}/statement", tag: "Buyers", summary: "Create a balance-confirmation statement with a buyer link", auth: "session" },
  { method: "get", path: "/api/buyers/{id}/portal", tag: "Buyers", summary: "Buyer portal link (all open invoices in one place)", auth: "session" },
  { method: "post", path: "/api/buyers/{id}/portal", tag: "Buyers", summary: "Get or rotate the buyer portal link", auth: "session", body: S.PortalLinkBody },
  { method: "get", path: "/api/buyers/{id}/credit", tag: "Buyers", summary: "Check credit before a sale", auth: "session", query: { amount: "Proposed invoice total in rupees, including tax (defaults to zero)" } },
  { method: "post", path: "/api/buyers/{id}/credit", tag: "Buyers", summary: "Save or clear the credit limit and agreed days", auth: "session", body: S.CreditTermsBody },
  { method: "post", path: "/api/buyers/{id}/risk", tag: "Buyers", summary: "Public-web risk note on the buyer (web search)", auth: "session" },
  { method: "get", path: "/api/buyers/{id}/odr-application", tag: "Buyers", summary: "MSME ODR application, Guidelines §12.1.4 items a–h", auth: "session" },
  // Invoices
  { method: "get", path: "/api/invoices", tag: "Invoices", summary: "List invoices with balances", auth: "session" },
  { method: "post", path: "/api/invoices", tag: "Invoices", summary: "Create an invoice and its recovery ladder", auth: "session", body: S.InvoiceBody },
  { method: "get", path: "/api/invoices/import", tag: "Invoices", summary: "CSV template for bulk import", auth: "session" },
  { method: "post", path: "/api/invoices/import", tag: "Invoices", summary: "Bulk import existing receivables from CSV (dry run by default)", auth: "session", body: S.ImportBody },
  { method: "post", path: "/api/reconcile/preview", tag: "Invoices", summary: "Match bank statement credits to open invoices without recording payments", auth: "session", body: S.ReconcilePreviewBody },
  { method: "post", path: "/api/reconcile/apply", tag: "Invoices", summary: "Record confirmed bank payments", auth: "session", body: S.ReconcileApplyBody },
  { method: "get", path: "/api/invoices/{id}", tag: "Invoices", summary: "Invoice detail: interest, ladder, messages, calls, buyer cost and deadlines", auth: "session" },
  { method: "get", path: "/api/invoices/{id}/print", tag: "Documents", summary: "Printable tax invoice with MSMED Act payment terms (HTML)", auth: "session" },
  { method: "get", path: "/api/invoices/{id}/letter/print", tag: "Documents", summary: "Printable demand letter on letterhead (HTML; DRAFT watermark until approved)", auth: "session" },
  { method: "get", path: "/api/buyers/{id}/odr-case", tag: "Buyers", summary: "ODR / MSEFC case with its clock (2026 amendment time limits, as reported)", auth: "session" },
  { method: "post", path: "/api/buyers/{id}/odr-case", tag: "Buyers", summary: "Record filing or a later case event; fields merge", auth: "session", body: S.OdrCaseBody },
  { method: "get", path: "/api/buyers/{id}/odr-application/print", tag: "Documents", summary: "Printable ODR application, items a–h (HTML)", auth: "session" },
  { method: "get", path: "/api/pay/{token}/invoice", tag: "Documents", summary: "Buyer's printable copy of the invoice (HTML)", auth: "token" },
  { method: "post", path: "/api/invoices/{id}/tick", tag: "Invoices", summary: "Run due ladder steps for one invoice", auth: "session" },
  { method: "post", path: "/api/invoices/{id}/reply", tag: "Invoices", summary: "Record a buyer's text reply and act on its intent", auth: "session", body: S.ReplyBody },
  { method: "post", path: "/api/invoices/{id}/einvoice", tag: "Invoices", summary: "Check a GST e-invoice QR against the invoice and save a matching IRN", auth: "session", body: S.EinvoiceBody },
  { method: "post", path: "/api/invoices/{id}/paid", tag: "Invoices", summary: "Record a payment (full when amount is omitted)", auth: "session", body: S.PaidBody },
  { method: "post", path: "/api/invoices/{id}/plan", tag: "Invoices", summary: "Agree an instalment plan that adds up to the balance", auth: "session", body: S.PlanBody },
  { method: "post", path: "/api/invoices/{id}/dispute", tag: "Invoices", summary: "Record a dispute, or resolve one: resume, credit note, escalate to ODR, withdrawn", auth: "session", body: S.OwnerDisputeBody },
  { method: "post", path: "/api/invoices/{id}/offer", tag: "Invoices", summary: "Send a settlement offer (waive some interest if paid by a date) or withdraw it", auth: "session", body: S.OfferBody },
  { method: "post", path: "/api/invoices/{id}/payment-link", tag: "Invoices", summary: "Create a Razorpay test-mode payment link", auth: "session" },
  { method: "get", path: "/api/invoices/{id}/packet", tag: "Invoices", summary: "ODR filing packet", auth: "session" },
  // Calls
  { method: "post", path: "/api/invoices/{id}/call", tag: "Calls", summary: "Start an AI voice call (discloses it is automated)", auth: "session", body: S.CallStartBody },
  { method: "post", path: "/api/invoices/{id}/call/{callId}/turn", tag: "Calls", summary: "One buyer turn: audio or text in, intent and spoken reply out", auth: "session", body: { multipart: { audio, text: { type: "string", description: "Typed fallback when there is no audio" }, provider: { type: "string", description: "gnani (default when supported and configured) or sarvam" } } } },
  { method: "post", path: "/api/invoices/{id}/call/{callId}/pay-link", tag: "Calls", summary: "During a live call: send the pay link and say so", auth: "session", query: { provider: "gnani (default when supported and configured) or sarvam" } },
  { method: "get", path: "/api/invoices/{id}/call/{callId}/status", tag: "Calls", summary: "Poll during a call; the agent thanks the buyer once when the invoice is paid mid-call", auth: "session", query: { provider: "gnani (default when supported and configured) or sarvam" } },
  { method: "post", path: "/api/invoices/{id}/call/{callId}/end", tag: "Calls", summary: "End the call and store the summary", auth: "session" },
  { method: "post", path: "/api/tts", tag: "Calls", summary: "Speak text (base64 WAV). use_clone is limited to saved reminders and the settings preview", auth: "session", body: S.TtsBody },
  // Letters
  { method: "get", path: "/api/invoices/{id}/letter", tag: "Letters", summary: "Latest demand letter", auth: "session" },
  { method: "post", path: "/api/invoices/{id}/letter", tag: "Letters", summary: "Draft a demand letter (slow: Claude Opus)", auth: "session" },
  { method: "patch", path: "/api/invoices/{id}/letter", tag: "Letters", summary: "Owner edits the draft", auth: "session", body: S.LetterEditBody },
  { method: "post", path: "/api/invoices/{id}/letter/approve", tag: "Letters", summary: "Owner approves the letter", auth: "session", body: S.LetterApproveBody },
  // Buyer-facing
  { method: "get", path: "/api/pay/{token}", tag: "Buyer pages", summary: "Pay page data: balance, interest, gateway link", auth: "token" },
  { method: "post", path: "/api/pay/{token}", tag: "Buyer pages", summary: "Test payment: full, a part of at least ₹100, or accept the open settlement offer", auth: "token", body: S.PayBody },
  { method: "post", path: "/api/pay/{token}/dispute", tag: "Buyer pages", summary: "Buyer raises a dispute (pauses reminders)", auth: "token", body: S.BuyerDisputeBody },
  { method: "post", path: "/api/pay/{token}/ask", tag: "Buyer pages", summary: "Buyer asks about the bill by voice (multipart 'audio') or text ({text}); answer spoken in their language", auth: "token" },
  { method: "get", path: "/api/pay/{token}/qr", tag: "Buyer pages", summary: "UPI QR code (SVG)", auth: "token" },
  { method: "post", path: "/api/pay/{token}/opt-in", tag: "Buyer pages", summary: "Buyer opts in or out of WhatsApp reminders", auth: "token", body: S.OptInBody },
  { method: "get", path: "/api/portal/{token}", tag: "Buyer pages", summary: "Buyer portal: every open invoice, balances, interest, offers, disputes", auth: "token" },
  { method: "post", path: "/api/portal/{token}/promise", tag: "Buyer pages", summary: "Promise payment on selected invoices within 60 days", auth: "token", body: S.PortalPromiseBody },
  { method: "post", path: "/api/portal/{token}/remittance", tag: "Buyer pages", summary: "Report a transfer for supplier verification without settling the invoice", auth: "token", body: S.PortalRemittanceBody },
  { method: "get", path: "/api/portal/{token}/export", tag: "Buyer pages", summary: "Download open and paid invoices", auth: "token", query: { format: "csv" }, requiredQuery: ["format"] },
  { method: "post", path: "/api/portal/{token}/pay", tag: "Buyer pages", summary: "Test payment of chosen (or all payable) invoices in full", auth: "token", body: S.PortalPayBody },
  { method: "get", path: "/api/statement/{token}", tag: "Buyer pages", summary: "Statement of account for the buyer", auth: "token" },
  { method: "post", path: "/api/statement/{token}", tag: "Buyer pages", summary: "Buyer confirms or disputes the balance (once)", auth: "token", body: S.StatementResponseBody },
  // Server to server
  { method: "post", path: "/api/webhooks/payment", tag: "Webhooks", summary: "Signed test payment event (X-Bakaya-Signature)", auth: "webhook" },
  { method: "post", path: "/api/webhooks/razorpay", tag: "Webhooks", summary: "Razorpay payment link events (X-Razorpay-Signature)", auth: "webhook" },
  { method: "get", path: "/api/webhooks/whatsapp", tag: "Webhooks", summary: "Meta subscription check (hub.verify_token, hub.challenge)", auth: "public", query: { "hub.mode": "subscribe", "hub.verify_token": "WHATSAPP_VERIFY_TOKEN", "hub.challenge": "Echoed back" } },
  { method: "post", path: "/api/webhooks/whatsapp", tag: "Webhooks", summary: "Inbound WhatsApp replies and delivery statuses (X-Hub-Signature-256)", auth: "webhook" },
  { method: "post", path: "/api/cron/tick", tag: "Webhooks", summary: "Daily ladder run for every business (GitHub OIDC bearer)", auth: "oidc" },
  { method: "post", path: "/api/evals/run", tag: "Webhooks", summary: "Run the voice-note extraction eval on the deployed service and store it for /api/evals (GitHub OIDC bearer)", auth: "oidc", query: { mode: "production | model | rules", offset: "0-249", limit: "1-250", concurrency: "1-12 (default 1)", run: "earlier run id to merge this batch into" } },
];

const SECURITY: Record<Auth, object[]> = {
  session: [{ session: [] }],
  public: [],
  token: [],
  webhook: [{ signature: [] }],
  oidc: [{ bearer: [] }],
};

function bodySpec(b: Body) {
  if ("multipart" in b && !(b instanceof z.ZodType)) {
    const props: Record<string, object> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(b.multipart)) {
      props[k] = v.type === "file" ? { type: "string", format: "binary", description: v.description } : { type: "string", description: v.description };
      if (v.required) required.push(k);
    }
    return { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: props, ...(required.length ? { required } : {}) } } } };
  }
  const schema = z.toJSONSchema(b as z.ZodType, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
  delete schema.$schema;
  return { required: true, content: { "application/json": { schema } } };
}

export function openApiDocument(serverUrl: string) {
  const paths: Record<string, Record<string, object>> = {};
  for (const op of OPERATIONS) {
    const params = [...op.path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
    const query = Object.entries(op.query ?? {}).map(([name, description]) => ({ name, in: "query", required: op.requiredQuery?.includes(name) ?? false, description, schema: { type: "string" } }));
    (paths[op.path] ??= {})[op.method] = {
      tags: [op.tag],
      summary: op.summary,
      security: SECURITY[op.auth],
      ...(params.length + query.length ? { parameters: [...params, ...query] } : {}),
      ...(op.body ? { requestBody: bodySpec(op.body) } : {}),
      responses: {
        "200": { description: "OK. Shapes in API.md." },
        ...(op.body ? { "400": { description: "Validation error: { error }" } } : {}),
        ...(op.auth === "session" ? { "401": { description: "No session" }, "403": { description: "Cross-origin write blocked" } } : {}),
        ...(op.auth === "webhook" || op.auth === "oidc" ? { "401": { description: "Bad signature or token" } } : {}),
        "429": { description: "Rate limited" },
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Bakaya API",
      version: "1.0.0",
      description:
        "Voice-first receivables agent for Indian micro and small suppliers under the MSMED Act. Session routes need the signed `bk_session` cookie (POST /api/session) and a same-origin `Origin` header on writes. Buyer pages use an unguessable token in the path. Full response shapes: API.md in the repository.",
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "bk_session" },
        signature: { type: "apiKey", in: "header", name: "X-Razorpay-Signature", description: "Hex HMAC-SHA256 of the raw body (X-Bakaya-Signature for test events)" },
        bearer: { type: "http", scheme: "bearer", bearerFormat: "GitHub Actions OIDC JWT, or CRON_SECRET" },
      },
    },
    tags: [...new Set(OPERATIONS.map((o) => o.tag))].map((name) => ({ name })),
    paths,
  };
}
