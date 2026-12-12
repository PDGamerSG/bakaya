# Bakaya API

All routes live under `/api`. Responses are JSON with `Cache-Control: no-store`. Errors look like `{ "error": "message" }`; validation errors add `issues: [{ path, message }]`.

## Public evals

**GET `/api/evals`** (public HTML; `?format=json` for data): hand-computed legal cases run live (`legal.passed / legal.total`), the guard list, dataset sizes, the latest model-backed extraction run stored by `POST /api/evals/run` (`extraction.production`, with every scored record and a short `extraction.history`), and the offline rules extractor scored live on all 250 held-out records (`extraction.rules_fallback`). Link it from the landing page and the footer.

## Machine-readable spec

**GET `/api/openapi`** returns an OpenAPI 3.1 document for every route. Request bodies are generated from the same zod schemas the server validates with (`src/lib/schemas.ts`), so they cannot drift. Response shapes stay in this file. Import it into Postman, Bruno or an OpenAPI client generator.

## Rules for the frontend

- **Auth.** Sign in with `POST /api/session`. The server sets an httpOnly cookie `bk_session`. Every route marked 🔒 resolves the business from that cookie. Never send a business id in a request body.
- **Same origin.** `POST`, `PATCH` and `DELETE` from another origin get `403`. Call the API with relative URLs from the same app.
- **Rate limits.** Per IP, per minute. Over the limit you get `429`.
- **Audio.** Send audio as `multipart/form-data` with the field `audio` (WebM from `MediaRecorder` works). Keep clips under 30 seconds and 6 MB. Audio comes back as `{ audioBase64, mime, provider }`. Play it with `new Audio(\`data:${mime};base64,${audioBase64}\`)`. `audio` can be `null` when TTS is not configured; show the text instead.
- **Dates** are `YYYY-MM-DD` strings. Money is rupees as numbers. Format with `toLocaleString("en-IN")`.
- **Demo clock.** Each business has `clock_offset_days`. `today` in responses is the shifted date. Show it on screen as simulated time.
- **Slow calls.** Drafting a demand letter uses Claude Opus and can take 20–60 s. Calls that run the ladder (`?tick=1`, `/clock`, `/tick`) can take several seconds. Show progress.

## One-click demo (use this for judges)

- **POST `/api/demo/start`** (public) `{ template?: "biz_utkal" | "biz_kalinga" }` → 201 `{ ok, business_id, template, sandbox: true, expires_after_hours: 48 }` and the session cookie. Creates a private copy of the demo business for this visitor. Clock moves, payments and resets in it never affect anyone else. Make this the main "Try the demo" button on the landing page.
- **POST `/api/demo/reset`** now resets only the signed-in business or sandbox (it used to wipe every demo account).
- Sandboxes are dropped after 48 hours by the daily run. 503 if 500 sandboxes already exist; fall back to the shared demo accounts.

## Session and config

| Method | Path | Auth | Body | Returns |
|---|---|---|---|---|
| GET | `/api/session` | public | – | `{ business \| null, demo_accounts: [{ id, name, owner_name, city, language }] }` |
| POST | `/api/session` | public | `{ business_id: "biz_utkal" \| "biz_kalinga" }` | `{ ok }`, sets cookie |
| DELETE | `/api/session` | public | – | `{ ok }`, clears cookie |
| GET | `/api/config` | public | – | `{ providers: { claude, llm_gateway, sarvam, gnani, sarvam_llm, … }, models, fallbacks: { gnani_up, gnani_retry_at, gnani_llm_quota_ok, speech_to_text, text_to_speech, structured_text }, languages, ladder, legal: { bank_rate_pct, statutory_rate_pct, … }, simulated: string[] }` |
| GET | `/api/health` | public | – | `{ ok, db, time }` |
| POST | `/api/demo/reset` | 🔒 | `{}` | Restores the seeded demo data |

## Dashboard and clock

**GET `/api/dashboard`** 🔒. Add `?tick=1` to run due ladder steps first.

```jsonc
{
  "business": { "id", "name", "owner_name", "udyam_no", "category", "nic_code", "gstin", "upi_id", "language", "clock_offset_days", … },
  "today": "2026-12-12",
  "clock_offset_days": 0,
  "eligibility": { "eligible": true, "checks": [{ "id", "label", "pass", "detail" }], "flags": [string] },
  "kpis": {
    "outstanding", "overdue", "overdue_count", "interest_accrued",
    "recovered", "recovered_count",
    "ai_cost_usd", "ai_cost_inr", "ai_calls", "cost_per_recovery_inr",
    "actions_waiting"
  },
  "buyers": [{ "buyer_id", "buyer_name", "outstanding", "max_days_overdue", "invoices" }],
  "invoices": [InvoiceRow],
  "audit": [{ "id", "invoice_id", "actor", "action", "detail", "created_at" }]
}
```

`InvoiceRow` = the invoice fields plus `buyer_name`, `buyer_language`, `pay_url`, `days_overdue`, `days_to_due`, `interest_accrued`, `total_due_now`, `ai_cost_usd`, `next_stage`, `next_date`, `open_action` (`"voice_call"`, `"demand_letter"` or `"odr_packet"` when the owner has something to do).

Invoice `status`: `unpaid` · `promised` · `paid` · `disputed` · `stopped`.

**POST `/api/clock`** 🔒 `{ advance_days: 7 }` or `{ reset: true }` → `{ today, clock_offset_days, ran: { [invoiceId]: [stage] } }`. Moves the demo clock and runs every step that came due.

## Credit and return preparation

- **GET `/api/buyers/:id/credit?amount=1000`** 🔒 returns `{ exposure, limit, headroom, avgDaysLate, onTimeShare, worstOpenDaysOverdue, verdict, suggestedAdvancePct, reasons, credit_days }`. The amount includes tax and defaults to zero. Exposure is unpaid principal before the sale, after payments and credit notes. Headroom is the limit less exposure and can be negative. No limit means null headroom. On-time share is a fraction or null without settled invoices.
- **POST `/api/buyers/:id/credit`** 🔒 saves `{ credit_limit, credit_days }` and returns the check for zero new sales. Send null to clear either field. Enter only terms agreed in writing, from 0 to 45 days after acceptance. An explicit agreed date takes precedence. The owner can create an invoice under any verdict.
- **GET `/api/export/gstr1?period=2026-11`** 🔒 downloads JSON for the invoice month, including B2B invoices, B2CS summaries by state and rate, and rupee totals. For buyers without a GSTIN, review the state read from the address. The export lists invoices where it assumed the supplier state in `warnings`. Append `&format=csv` for B2B invoices only. You or your accountant review the data and file the return on the GST portal.

## Voice note to invoice

1. **POST `/api/intake/transcribe`** 🔒 multipart: `audio` (required), `language` (optional `od-IN` `hi-IN` `bn-IN` `en-IN`; omit to auto-detect), `provider` (optional `sarvam` default, or `gnani`).
   → `{ transcript, language, confidence, provider }`
2. **POST `/api/intake/extract`** 🔒 `{ transcript, language? }`
   → `{ extracted, draft, issues: string[], clarifying_question: string | null }`
   `draft` = `{ buyer_id | null, new_buyer: { name, contact_name, language } | null, items: [{ description, qty, unit, rate, amount }], gst_rate, subtotal, gst_amount, total, acceptance_date, agreed_due_date, due_date, due_rule, doc_type }`.
   Show `issues` and `clarifying_question` to the owner. Nothing is saved yet.
   `extractor` is `"claude"`, or `"rules"` when no model is available. The rules fallback reads simple sentences ("40 sarees at 6400 each to X, GST 5%, 30 days credit") and adds an issue asking the owner to check every field.
3. **POST `/api/invoices`** 🔒 create from the reviewed draft:
   ```json
   {
     "buyer_id": "buy_…",            // or "new_buyer": { "name", "contact_name", "phone", "gstin", "address", "language" }
     "items": [{ "description": "Sambalpuri sarees", "qty": 10, "unit": "pcs", "rate": 1850 }],
     "gst_rate": 5,                  // 0 | 5 | 12 | 18 | 28
     "acceptance_date": "2026-12-12",
     "agreed_due_date": "2027-01-10", // or null → 15 days
     "source": "voice",               // or "manual"
     "transcript": "…", "language": "od-IN"
   }
   ```
   → `201` with the full invoice detail (below) and `credit_check` for the proposed total, using the balance before creation. A blank agreed date applies the buyer’s saved credit days, if set. The server computes totals, the statutory due date and the ladder, and sends the first message.

Also: **GET `/api/buyers`** 🔒 → `{ buyers }`; **POST `/api/buyers`** 🔒 `{ name, contact_name?, phone?, email?, address?, gstin?, language? }`.

## Invoice detail

**GET `/api/invoices`** 🔒 → `{ invoices: [InvoiceRow] }`

**GET `/api/invoices/:id`** 🔒 → 

```jsonc
{
  "invoice": { …invoice, "pay_url", "days_overdue", "days_to_due", "interest_accrued", "total_due_now" },
  "buyer": { "id", "name", "contact_name", "phone", "language", "gstin", "address" },
  "today": "2026-12-12",
  "due_rule": "Agreed in writing, within 45 days of acceptance (s.15).",
  "interest": { "principal", "dueDate", "asOf", "daysOverdue", "bankRatePct", "annualRatePct", "monthlyRatePct", "monthlyRests", "extraDays", "interest", "totalDue", "formula", "workings", "note" },
  "eligibility": { … },
  "ladder": [{ "stage", "seq", "trigger_date", "status", "label", "kind", "payload", "done_at" }],
  "messages": [{ "direction": "out" | "in", "channel": "whatsapp", "stage", "language", "body", "body_en", "created_at" }],
  "calls": [{ "id", "language", "turns": [{ "role": "agent" | "buyer", "text", "english", "intent", "at" }], "status", "outcome", "promise_date" }],
  "letter": { "id", "body", "status": "draft" | "approved", "approved_at" } | null,
  "cost": { "total_usd", "total_inr", "receipts", "events": [{ "feature", "provider", "model", "input_tokens", "output_tokens", "audio_seconds", "chars", "cost_usd", "via_gateway", "receipt", "created_at" }] },
  "audit": [ … ]
}
```

Ladder `stage` values in order: `invoice_sent`, `pre_due_reminder`, `due_day_reminder`, `firm_reminder`, `voice_call`, `demand_letter`, `odr_packet`.
Ladder `status`: `pending` · `done` · `ready` (waiting for the owner) · `awaiting_approval` (letter drafted) · `approved` · `skipped`.

**POST `/api/invoices/:id/tick`** 🔒 → `{ ran: [stage], …detail }`. Runs this invoice's due steps.

**POST `/api/invoices/:id/reply`** 🔒 `{ text }`. Simulates the buyer replying on WhatsApp. `STOP` halts the ladder; a date becomes a promise to pay; a dispute marks the invoice disputed.
→ `{ intent, classification, invoice }`

**POST `/api/invoices/:id/paid`** 🔒 `{ amount? }`. Owner records a payment made outside the link. → detail

## AI voice call (browser)

The tester plays the buyer.

1. **POST `/api/invoices/:id/call`** 🔒 `{ provider?: "sarvam" | "gnani" }`
   → `201 { call_id, language, agent_text, audio }`. Play `audio`, then record the buyer.
2. **POST `/api/invoices/:id/call/:callId/turn`** 🔒 multipart: `audio` (buyer speech) **or** `text` (typed fallback), `provider?`
   → `{ heard, heard_language, intent, promise_date, promise_amount, dispute_reason, reply, reply_english, end_call, call_status: "live" | "ended", audio }`
   Loop until `call_status` is `ended`. Show `promise_date` the moment it appears.
3. **POST `/api/invoices/:id/call/:callId/end`** 🔒 `{}` → `{ call }`. Hang up. Marks the ladder step done.

`intent`: `promise_to_pay` · `already_paid` · `dispute` · `needs_time` · `request_human` · `refuse` · `stop` · `unclear` · `other`.

## Reminder wording experiment

- Every buyer is assigned one wording variant by a stable hash of their id: `control`, `owner_name` (signed by the owner), `social_norm` ("most of our buyers pay within N days", with N from this ledger's real payment history), or `loss_frame` (illustrative tax timing for an eligible deduction). Each reminder after the invoice gets the variant's extra line; numbers are written by code. Messages carry `variant` and `sent_on` (business date).
- **GET `/api/insights/reminders`** 🔒 → `{ variants: [{ variant, buyers, reminders, paid_within_7d, replied_within_7d, paid_rate }], reminders, note, evidence: [{ variant, source, url }] }`. Shown as "Which reminder works" on the dashboard; demo numbers are simulated and small.

## Negotiation within the owner's limits

- **GET/POST `/api/settings/negotiation`** 🔒 `{ max_instalments (1–6), latest_days (7–180), min_today_pct (0–100) }` → `{ limits }`. Defaults: 3 parts, 60 days, 25% today.
- When a buyer's reply or call turn is classified `needs_time` or `partial_payment`, code builds an instalment plan **inside these limits** (the model only reads what the buyer asked: amount now, finish date). The agent's reply offers it in the buyer's language. `invoice.proposal` = `{ instalments: [{ amount, date }], clamped: [string], made_on, channel }`; `clamped` lists every place the buyer's ask was pulled back to the limits.
- A short yes ("yes", "ok", "हाँ", "ठीक है", "ହଁ", "হ্যাঁ", …) on the next reply or call turn turns the proposal into the instalment plan (`intent: "plan_agreed"`), with no model involved. Audit: `negotiation.proposed`, `negotiation.accepted`, `plan.agreed` (actor buyer).
- UI: a "What the agent may offer" card on the dashboard; the invoice Payments panel shows a pending proposal.
- **Early-payment discount** (same settings: `early_discount_pct` 0–3 in steps of 0.5, `early_days` 1–30; off by default). While open, the invoice and the pre-due reminder add one code-written line ("Pay by DATE and take X% off"), and the pay page's `invoice.early_discount` is `{ pct, pay_by, amount_off, pay_amount }`. **POST `/api/pay/:token`** `{ take_discount: true }` records the discount as a credit (`method: "early_discount"`, not counted as recovered) and pays the rest through the signed path. The settings card shows the discount's annual cost next to the 18.75% statutory rate.

## Pay during the call

- **POST `/api/invoices/:id/call/:callId/pay-link`** 🔒 (`?provider=gnani` optional) → `{ agent_text, agent_english, pay_url, amount, audio }`. The agent tells the buyer the link is on their WhatsApp; the link message is stored with `stage: "call_pay_link"`. The amount is the ledger balance.
- **GET `/api/invoices/:id/call/:callId/status`** 🔒 → `{ call_status, invoice_status, paid_on_call, ack }`. Poll every 3 s during a live call. When the invoice turns paid mid-call, `ack` carries the agent's thank-you (text, English, audio) **once**; the call outcome becomes `paid_on_call` and the audit log records `call.paid_during_call`.
- In the call UI: a "Send pay link now" button, a link to play the buyer on the pay page, and a Paid stamp when the confirmation lands.

## Demand letter (owner approval gate)

- **GET `/api/invoices/:id/letter`** 🔒 → `{ letter | null }`
- **POST `/api/invoices/:id/letter`** 🔒 `{}` → `201 { letter: { id, body, status: "draft", source: "claude" | "template" }, interest }`. Only when overdue. Slow (Opus).
- **PATCH `/api/invoices/:id/letter`** 🔒 `{ letter_id, body }` → `{ letter }`. Owner edits the draft.
- **POST `/api/invoices/:id/letter/approve`** 🔒 `{ letter_id }` → `{ letter }`. Records approval only. The owner sends the letter separately.

Render the letter as plain text in a serif, print-ready layout (`white-space: pre-wrap`).

## ODR filing packet

**GET `/api/invoices/:id/packet`** 🔒 →

```jsonc
{
  "title", "generated_on", "portal": "https://odr.msme.gov.in", "recommended_route",
  "claimant": { "name", "proprietor", "udyam_no", "category", "nic_code", "gstin", "address", "phone", "email" },
  "respondent": { … },
  "owner_review": [string],
  "payments": [{ "date", "amount", "method", "reference" }],
  "statement_of_claim": [string],          // numbered paragraphs
  "invoice_table": [{ "number", "date", "acceptance_date", "supply_status", "due_date", "items", "subtotal", "gst_rate", "gst_amount", "total" }],
  "interest_computation": { …same as interest },
  "eligibility": { … },
  "documents_to_attach": [string],
  "annexures": { "messages", "calls", "demand_letter", "demand_letter_status", "balance_confirmations", "audit_log" },
  "readiness": [{ "id", "label", "ok" }],
  "disclaimer"
}
```

Render as a printable page and use `window.print()` for the PDF.

## Buyer payment page (public)

- **GET `/api/pay/:token`** → `{ invoice: { number, total, subtotal, gst_rate, gst_amount, items, invoice_date, due_date, status, paid_at, supplier, supplier_city, supplier_gstin, upi_id, buyer }, upi_uri, qr_url, mode: "test" }`
- **GET `/api/pay/:token/qr`** → PNG of the UPI QR. Use it as `<img src>`.
- **POST `/api/pay/:token`** → `{ ok, reference, mode: "test" }`. Test-mode "Pay now". It goes through the signed webhook path and marks the invoice paid.

`pay_url` on every invoice points to `/pay/:token`; the frontend should own that page.

## Other

- **POST `/api/tts`** 🔒 `{ text, language, provider?, invoice_id? }` → `{ audioBase64, mime, provider }`. Use it for a "play this reminder" button.
- **POST `/api/webhooks/payment`**: header `X-Bakaya-Signature: hex(HMAC-SHA256(raw body, PAYMENT_WEBHOOK_SECRET))`, body `{ event: "payment_link.paid", pay_token, amount, mode: "test", reference }`. Server to server only.

## Buyer leverage and scores

Extra fields on **GET `/api/invoices/:id`**:

- `buyer_cost`: `{ applies, headline, note, items: [{ id: "s16_interest" | "s43bh" | "gst_r37" | "msme_form_1", label, amount | null, date, status: "now" | "upcoming" | "not_applicable", basis }] }`. Show the items separately. The legacy `s43bh` key estimates a possible timing effect on tax, excluded from interest owed. The label uses s.43B(h) for earlier applicable years and s.37(2)(g) read with s.37(1) and (3) from 1 April 2026.
- `buyer_deadlines`: `[{ id, date, label, in_days, nudge_window_days, nudged }]`. Upcoming dates that hurt the buyer. `id` is `due`, `day45`, `fy_end`, `gst_180` or `form_i`. When an overdue invoice comes within `nudge_window_days` of one of these dates, the ladder tick sends the buyer one short factual message about it (a deadline nudge). Its message row has `stage` `deadline:<id>:<date>`, and `nudged` turns true. Show nudges in the message timeline like other reminders; `ran` lists in `/clock` and `/tick` include the same `deadline:…` key.
- `buyer_score`: `{ score, grade: "A"–"D", invoices, paid, paid_on_time, avg_days_late, open_overdue, broken_promises, summary }`.
- `settlement`: `{ as_of, full_claim, options: [{ id, label, amount, pay_by, waives }], note } | null`. Offer bands for the ODR pre-council stage.

Extra fields on **GET `/api/dashboard`**:

- `buyers[].score`: buyer score.
- `buyer_scores`: map from buyer id to score.
- `cash_forecast`: `{ horizon_days, face_value, expected, by_date: [{ date, amount, weighted }] }`.

**Broken promises.** When a promise date passes unpaid, the next tick sets the invoice back to `unpaid`. It logs `promise.broken` and `ran` includes `"promise_broken"`.

`GET /api/config` also returns `call_policy`: `{ hours_ist, hours_enforced, max_attempts_per_day, … }`. `POST …/call` can return `409` (outside calling hours) or `429` (too many attempts today).

## Photo of a handwritten bill

**POST `/api/intake/photo`** 🔒 multipart: `image` (JPEG, PNG, WebP or GIF, max 5 MB), `note` (optional). The response has the same shape as `/api/intake/extract` (`extracted`, `draft`, `issues`, `clarifying_question`). Then create the invoice with `POST /api/invoices` and `source: "manual"`.

## Buyer replies (more intents)

`POST /api/invoices/:id/reply` now also handles these:

- `document_request`: the requested document (invoice copy, GSTIN, bank or UPI details) is answered from the database and returned as `sent_document`.
- `partial_payment`: logged as an offer.
- `already_paid`: logged for the owner to check the bank. The invoice is not marked paid.

## Statement of account and balance confirmation

- **POST `/api/buyers/:id/statement`** 🔒 → `201 { id, buyer, as_of, balance, lines: [{ invoice, invoice_date, due_date, amount, days_overdue, statutory_interest }], confirm_url, token }`. Send `confirm_url` to the buyer.
- **GET `/api/buyers/:id/statement`** 🔒 → `{ statements }`, newest first, with any confirmation.
- **GET `/api/statement/:token`** (public) → `{ supplier, supplier_gstin, buyer, as_of, balance, lines, confirmed_at, confirmed_by, disputed_note }`. The frontend owns the page at `/statement/:token`.
- **POST `/api/statement/:token`** (public) `{ action: "confirm" | "dispute", name, note? }` → the updated statement. Only one response per statement (`409` after that).

The application and packet include `owner_review` prompts and per-invoice `supply_status`. The packet includes `annexures.demand_letter_status`, `annexures.balance_confirmations`, `settlement_offer`, `buyer_cost`, and the optional readiness item `acknowledged`.

## Owner briefing, buyer risk, export

- **GET `/api/digest`** 🔒 `?audio=1&provider=sarvam|gnani` → `{ language, script, english, facts, audio }`. The owner's spoken morning briefing in their language: money owed, actions waiting, cash expected. Put a play button on the dashboard.
- **POST `/api/buyers/:id/risk`** 🔒 → `{ buyer_id, risk_note }`. Checks public web signals (insolvency, GST, defaults, news) with Claude web search and stores the result on the buyer as `risk_note`. Takes 10–40 s. Label it in the UI as "public web signals, not a credit report".
- **GET `/api/export`** 🔒 → CSV of the receivables ledger for the owner's accountant (download link).

## GSTIN and financing

- Buyer GSTINs are checked for format **and** the mod-36 check character when a buyer is created (`POST /api/buyers`, `new_buyer` on `POST /api/invoices`). An invalid one returns `400` with a message.
- `GET /api/invoices/:id` adds `financing`: `{ option: "treds", title, detail, checklist, note } | null`. It is a TReDS invoice-discounting hint shown for company buyers.

## Part payments and instalment plans

- Invoice rows and detail now carry `amount_paid`, `balance`, `payments: [{ amount, date, method, reference }]` and `plan: [{ amount, date, paid_target, broken? }] | null`. Dashboard `outstanding` and `overdue` are sums of `balance`. `recovered` includes part payments. New KPI: `part_paid_count`.
- `interest` on invoice detail is computed per tranche. Each paid part stops accruing on the day it was paid. Extra fields: `invoice_total`, `paid`, `outstanding_principal`, `tranches: [{ amount, until, interest }]`. Interest already earned stays owed after the principal is paid.
- **POST `/api/pay/:token`** accepts an optional body `{ amount }` for a part payment (minimum ₹100, capped at the balance). The response adds `amount` and `full`. **GET `/api/pay/:token`** returns `invoice.balance` and `invoice.amount_paid`; the UPI QR is for the balance.
- **POST `/api/invoices/:id/paid`** `{ amount? }`: no amount records the full balance; a smaller amount records a part payment.
- **POST `/api/invoices/:id/plan`** 🔒 `{ instalments: [{ amount, date }] }`: 1–6 instalments that must add up to the balance (`400` otherwise). Sets status `promised`. A missed instalment is logged as `promise.broken`, sets the invoice back to `unpaid`, resumes the ladder, and `ran` shows `"instalment_missed"`.
- Webhook accepts `payment_link.partially_paid` as well as `payment_link.paid`.

## Second opinion (Featherless)

`POST /api/intake/extract` adds `second_opinion`: `{ model, agreement: 0-100, badge: "high" | "check" | "low", mismatches: [field] } | null`. An open model on Featherless re-extracts the same transcript; the result is `null` unless `FEATHERLESS_API_KEY` is set. Show the badge next to the draft and highlight the fields in `mismatches`. It never changes the draft. `/api/config` reports `providers.featherless`.

## ODR application (one per buyer)

**GET `/api/buyers/:id/odr-application`** 🔒 builds one application covering every overdue unpaid invoice to that buyer. Confirm invoice grouping on the portal before filing. It follows the ODR Scheme Guidelines §12.1.4 indicative list:

```jsonc
{
  "portal", "filing_channel", "prepared_on", "eligible", "eligibility", "blockers": [string],
  "application": {
    "owner_review": [string],
    "evidence": [{ invoice_no, supply, letter }],
    "a_seller": { name, proprietor, udyam_registration_no, enterprise_category, nic_code, gstin, email, mobile, address, legal_representative, note },
    "b_buyers": [{ name, contact_person, email, mobile, gstin, address }],
    "c_undertaking_buyer_details": string,
    "d_brief_facts": [string],
    "d_supporting_documents": [{ document, status }],
    "e_payments_received": [{ invoice_no, date, amount, mode }],
    "f_amount_due": { invoices: [{ invoice_no, invoice_date, acceptance_date, supply_status, due_date, invoice_amount, amount_received, credited, due_amount, due_interest, total_claim, interest_basis }], totals: { … } },
    "g_signature_and_id": { signatory, id_proof, place, date },
    "h_representative": { applicable, needs },
    "no_other_proceedings_undertaking": string
  },
  "timeline": { pre_msefc: { steps: [{ step, by, extendable_to? }], advice }, msefc: { steps } },
  "disclaimer"
}
```

Imported receipts and credit notes use the due date for interest calculations. Verify actual transaction dates before filing. The invoice packet (`GET /api/invoices/:id/packet`) also includes `odr_application` for that single invoice. Render it as a form-style page with sections a–h so the owner can copy fields into the portal.

## Case clock (MSMED Amendment Act 2026, as reported)

- **GET `/api/buyers/:id/odr-case`** 🔒 → `{ case: { id, events } | null, clock }`. **POST** with any of `{ filed_on, mediation_ended_on, settled_on, arbitration_referred_on, pleadings_completed_on, award_on, award_amount, challenged_on }` (dates YYYY-MM-DD; fields merge; `filed_on` first).
- `clock` = `{ filed_on, stage, milestones: [{ id, label, section, due, done_on, status: "done" | "overdue" | "due_soon" | "upcoming" | "waiting", days_left }], next, caveat, sources }`:
  - mediation ends within 90 days of the reference (s.18(3A))
  - referral to arbitration within 30 days of a failed mediation (s.18(4))
  - award within 90 days of completion of pleadings (s.18(4A))
  - a challenge needs a 75% deposit (s.19), with a release review at 6 months
  - unpaid awards are recovered as arrears of land revenue (s.18A)
- Always show `caveat`: commencement of the 2026 amendment is reported differently by different sources (two linked in `sources`), so these are targets, not settled deadlines.
- Shown as "Case clock" on the ODR application page. The ODR application's MSEFC timeline now uses these section numbers with the same caveat.

## Razorpay payment links (test mode)

- **POST `/api/invoices/:id/payment-link`** 🔒 → `201 { id, short_url, reused }`. Creates a Razorpay test-mode standard link for the balance, or reuses the existing one. It accepts part payments (minimum ₹100). Returns `503` when Razorpay keys are not set. Test mode allows only 30 links per business, so create links on demand from a button.
- `GET /api/pay/:token` adds `gateway_url` when a link exists. Show "Pay with Razorpay (test)" next to the UPI QR.
- **POST `/api/webhooks/razorpay`** (server to server): header `X-Razorpay-Signature` is checked against `RAZORPAY_WEBHOOK_SECRET`. Duplicate deliveries (same `x-razorpay-event-id`) are ignored. Handles `payment_link.paid` and `payment_link.partially_paid`.
- `/api/config` reports `providers.razorpay`.

## WhatsApp delivery and opt-in

- **POST `/api/pay/:token/opt-in`** (public) `{ consent: boolean }` → `{ ok, consent, supplier }`. Add a checkbox on the buyer pay page: "Send me payment reminders from {supplier} on WhatsApp". STOP replies withdraw consent.
- Every outgoing message has a `delivery` field: `{ channel: "whatsapp", status: "sent" | "delivered" | "read" | "simulated" | "skipped" | "failed", reason?, message_id?, template?, at, status_at?, error? }`. Show it as a small status chip. Real sends move from `sent` to `delivered` and `read` as Meta reports them.
- **Inbound WhatsApp** (server to server): `GET /api/webhooks/whatsapp` answers Meta's subscription check; `POST` takes Meta's signed events (`X-Hub-Signature-256`). A buyer's text reply runs through the same pipeline as `POST /api/invoices/:id/reply`, on the open invoice Bakaya wrote to last. `START` or `YES` opts the buyer in; `STOP` (also `बंद`, `ବନ୍ଦ`, `বন্ধ`) opts out. Voice notes and photos land in the timeline as a placeholder for the owner. Inbound messages show in `messages` with `direction: "in"`; the audit log records `reply.received` with `channel: "whatsapp"`.
- `/api/config` adds `providers.whatsapp` and `whatsapp_policy`: `{ sender, category, templates, requires_opt_in, stop_withdraws_opt_in, note }`.

## Disputes

A dispute pauses the ladder (no reminders, calls or nudges) until the owner decides. s.16 interest keeps running by law.

- Opened by the buyer on the pay page, by a buyer reply or call the agent classifies as a dispute, or by the owner.
- **POST `/api/pay/:token/dispute`** (public) `{ category, reason }` → `{ ok, category, raised_on }`; 409 if paid or already disputed. `category`: `quality` | `short_supply` | `price_mismatch` | `not_received` | `duplicate_invoice` | `other`. Add a "Raise an issue" form on the pay page.
- **POST `/api/invoices/:id/dispute`** 🔒 → invoice detail. Body by `action`:
  - `{ action: "open", reason, category? }`: record a dispute the buyer raised by phone (category guessed from the reason when omitted).
  - `{ action: "resume", note? }`: the claim does not hold; the ladder continues.
  - `{ action: "credit_note", amount, note? }`: part of the claim holds. The amount is recorded as a credit note dated on the due date, so it lowers the principal and earns no interest; then the ladder resumes on the rest. Not counted as recovered cash.
  - `{ action: "escalate", note? }`: no agreement; the ODR packet step becomes `ready`. Status stays `disputed`.
  - `{ action: "withdrawn", note? }`: the buyer took it back.
- `invoice.dispute`: `{ status: "open" | "resolved", category, reason, channel, raised_on, resolution?, resolved_on?, credit_amount?, note? }`. Invoices also carry `credited` next to `amount_paid`. Pay page `invoice` adds `credited` and `dispute` (status, category, raised_on, resolution).
- Dashboard `kpis.disputes_open`. Ask Bakaya's `next_actions` lists open disputes.

## Buyer portal (all invoices in one link)

- **GET `/api/buyers/:id/portal`** 🔒 → `{ url, api, token }`. Created on first use, then stable. **POST** `{ rotate: true }` issues a new link and the old one stops working (404).
- **GET `/api/portal/:token`** (public) → `{ supplier: { name, city, gstin, udyam_no, upi_id }, buyer: { name }, as_of, totals: { balance, overdue, interest_so_far, invoices }, invoices: [{ number, invoice_date, due_date, total, paid, credited, balance, days_late, interest_so_far, status, offer, dispute, pay_token, invoice_copy }], whatsapp_opted_in, note, mode }`. Only this buyer's open invoices with this supplier.
- **POST `/api/portal/:token/pay`** (public) `{ invoices?: [number] }` → `{ ok, paid: [{ number, amount, reference }], total }`. Pays the chosen invoices (or all payable ones) in full through the signed test-payment path. Disputed invoices are skipped. For an offer or a part payment, use that invoice's `/pay/:pay_token` page.
- Frontend route suggestion: `/portal/:token`. Combined reminders (one message, several invoices) now end with this link.

## Printable documents

Server-rendered HTML pages, A4 print styles, all database text escaped. Open them in a new tab; the browser's Print command saves a PDF.
- **GET `/api/invoices/:id/print`** 🔒: tax invoice (or bill of supply) with CGST/SGST or IGST by state code, amount in words, and the MSMED Act payment terms (due date, s.15–16, s.23, Udyam number, UPI, pay link).
- **GET `/api/pay/:token/invoice`** (public): the buyer's copy of the same invoice. The agent now sends this link when a buyer asks for an invoice copy.
- **GET `/api/invoices/:id/letter/print`** 🔒: the latest demand letter on the supplier's letterhead; a DRAFT watermark until the owner approves it. 404 if none drafted.
- **GET `/api/buyers/:id/odr-application/print`** 🔒: the ODR application, items a–h, with the amount-due table, the claim in words, the undertaking and the pre-MSEFC timeline.

## Bank statement reconciliation

- **POST `/api/reconcile/preview`** 🔒 accepts `{ csv }` up to 2,000,000 characters, 10 requests per minute. It returns `{ credits: [{ line, date, narration, reference, amount }], proposals, skipped: [{ line, reason }] }` without recording payments.
- Each entry in `proposals` corresponds to the credit at the same index. It is either `null` or `{ invoice_id, number, buyer_name, outstanding, amount, confidence, reasons }`. Preselect only `high` confidence. The proposed amount can be lower than the credit by up to ₹1 to respect the remaining balance.
- Preview ignores debits and skips repeated or previously reconciled references. Missing references get a stable `CSV-` identifier from the date, amount and narration. Identical credits without a reference count once.
- **POST `/api/reconcile/apply`** 🔒 accepts `{ matches: [{ invoice_id, amount, date, reference }] }` with 1–200 confirmed payments. Use the proposed amount and the credit's date and reference. Returns `{ applied, skipped: [{ invoice_id, reason }] }`. A reference already on that invoice is skipped. Any unknown or out-of-business invoice returns 404 before the first write.

## Bulk import from a spreadsheet or Tally

- **GET `/api/invoices/import`** 🔒 → a CSV template (download).
- **POST `/api/invoices/import`** 🔒 `{ csv, dry_run?: true }`.
  - Dry run (the default) → `{ as_of, columns, summary: { invoices, duplicates, fully_paid_skipped, new_buyers, outstanding, overdue, interest_accrued }, rows: [{ line, number, buyer, buyer_status: "existing" | "new", duplicate, invoice_date, acceptance_date, due_date, total, balance, days_overdue, interest, … }], errors: [{ line, errors: [string] }] }`. Show it as a review table before importing.
  - `dry_run: false` → `{ imported, as_of, summary, errors, ran }`; 422 with `errors` if any row is invalid (nothing is written).
- Columns are matched by name, including Tally names: invoice number (Voucher No), buyer (Party Name), phone, GSTIN, language, invoice date (Voucher Date), acceptance/delivery date, due date or credit days, amount (Taxable Value) or total (GST-inclusive), GST %, description (Particulars), amount paid (Received). Dates are DD/MM/YYYY or YYYY-MM-DD; amounts may carry ₹, commas or `/-`. Up to 500 rows.
- Buyers are matched by GSTIN, then by name; others are created. Invoice numbers already on file and fully paid rows are skipped, so the same file can be run twice.
- Amounts already received are recorded on the due date (no interest on them) and are not counted in `recovered`. Each imported invoice joins the ladder where it stands today: the invoice-sent step and older reminders are skipped, only the latest reminder due goes out (one per buyer), and calls, letters and ODR steps that are due become `ready` for the owner. Invoices have `source: "import"`.

## Ageing and collection measures

Dashboard `ageing`: `{ as_of, buckets: [{ id, label, amount, share }], beyond_45_days, by_buyer: [{ buyer_id, buyer_name, total, buckets: { not_due, d1_15, d16_45, d46_90, d90_plus } }], dso_days, dso_window_days, avg_days_to_pay, on_time_share }`.
- Buckets count days past the s.15 due date: `not_due`, `d1_15`, `d16_45`, `d46_90`, `d90_plus`. `beyond_45_days` counts balances more than 45 days past due. Check the s.15 deadline for deduction timing and count from acceptance or deemed acceptance for specified-company MSME-1 reporting.
- `dso_days` = outstanding ÷ invoiced in the last 90 days × 90 (null with no recent sales). `avg_days_to_pay` = invoice date to payment over paid invoices. `on_time_share` = share of paid invoices settled by the due date (0–1).
- Draw the buckets as one stacked bar and the per-buyer rows as a small table. Ask Bakaya has a matching `receivables_ageing` tool.

## One message per buyer

Runs that cover every invoice (`/clock`, `/dashboard?tick=1`, the daily cron) collect due reminders first, then send:
- If one invoice has several reminder steps due at once (after a gap), only the latest goes out. The earlier steps are marked `done` with `payload.superseded_by`.
- If a buyer has reminders due on several invoices, they get **one** message listing each invoice, its balance, due date, days late and pay link, plus the total. That message row appears in each invoice's timeline, and every row's `delivery` has the same `combined` group id plus `invoices` (the count). The steps' `payload.combined` holds the same id. Show "sent with N other invoices" when `delivery.combined` is set.
- Single-invoice runs (`/invoices/:id/tick`) apply the same rule to that invoice.

## Settlement offers

The invoice detail already has `settlement.options` (`fast`: principal within 7 days; `middle`: principal plus half the interest within 15 days; `full`). The owner can now send one as an offer.

- **POST `/api/invoices/:id/offer`** 🔒 `{ option: "fast" | "middle" }` or `{ action: "withdraw" }` → invoice detail. Overdue, undisputed invoices only (409 otherwise). Sends the buyer a fixed message in their language (message `stage: "settlement_offer"`), delivered like other reminders.
- `invoice.offer`: `{ option, principal, interest_included, interest_waived, amount, pay_by, made_on, status: "open" | "accepted" | "expired" | "withdrawn", closed_on? }`.
- While the offer is open, the firm reminder, call, demand letter, ODR step and deadline nudges wait. If `pay_by` passes unpaid, the tick marks it `expired` (`ran` includes `offer_expired`) and the full claim with interest stands.
- Pay page: `invoice.offer` is `{ amount, pay_by, interest_waived }` while open. Show it as the main button. **POST `/api/pay/:token`** `{ accept_offer: true }` pays exactly the offer amount → `{ ok, amount, full: true, settlement: true, interest_waived }`; 409 if the offer lapsed.
- After acceptance the invoice is `paid` and `invoice.interest_settled` is `{ received, waived, on, option }`. Dashboard `kpis.recovered` includes interest received; `kpis.interest_waived` totals what was given up.
- Test-mode pay path only; a Razorpay link for an offer amount is a later step.

## Ask Bakaya (owner voice questions)

**POST `/api/ask`** 🔒. JSON `{ question, language?, speak?: boolean, provider?: "sarvam" | "gnani" }`, or multipart with `audio` (a spoken question, same limits as intake), optional `question`, `language`, `speak=true`.
→ `{ question, heard: { transcript, language } | null, answer, language, source: "claude" | "template", tool_calls: [{ name, input }], today, audio: { audioBase64, mime, provider } | null }`.

- Claude Sonnet answers from five read-only tools over this business's data: `business_summary`, `list_invoices`, `buyer_profile`, `cash_forecast`, `next_actions`. It cannot send, call or change anything; it points the owner to the right screen instead.
- Answer language: `language` if given, else the script of the question (Odia, Bengali, Devanagari), else the language the owner used, falling back to the business language. At most three short sentences, meant to be spoken.
- Without a model key, `source` is `template`: the standard summary (outstanding, overdue, top buyer, actions waiting) in the owner's language.
- Show `tool_calls` as small "looked at…" chips under the answer so the owner sees where the numbers came from. Put a mic button on the dashboard; play `audio` when present.

## Daily autonomous tick (server to server)

**POST `/api/cron/tick`**. Not for the frontend. A GitHub Actions workflow (`.github/workflows/daily-tick.yml`) calls it at 09:00 IST with a GitHub OIDC token (`Authorization: Bearer <jwt>`). The server checks the signature against GitHub's published keys, then the issuer, audience `bakaya-cron`, expiry, repository and branch (`main` or `release`). A `CRON_SECRET` bearer also works when set. Returns `{ ok, at, caller, businesses: [{ business_id, today, invoices, steps, ran }] }`; 401 otherwise. Each business ticks at its own `today`, demo clock included. Steps it ran appear in the audit log as `cron.tick`, and the reminders and nudges it sent show up in invoice timelines as usual.

**POST `/api/evals/run`**. Not for the frontend. The "Evals" workflow (`.github/workflows/evals.yml`, manual and weekly) calls it with the same GitHub OIDC token as the tick. Query: `mode` (`production`: model then rules on failure, the path owners get; `model`: model only; `rules`), optional `offset` (0–249), `limit` (1–250), `concurrency` (1–12, default 1) and `run` (an earlier run's id: this batch is merged into it and the summary recomputed over all its records). The workflow sends ten batches of 25, one record at a time, the way a single owner sends voice notes. Runs the held-out set through the real extraction path with the service's own keys, stores the run in `eval_runs` and returns `{ ok, id, caller, mode, model, ran_at, batch: { offset, scored }, summary }`. `summary` has `n`, `all_exact`, `all_exact_pct`, `ci95`, per-field `fields`, `errors`, `latency_ms.{p50,p95}` and `answered_by.{claude,evon,sarvam,rules}`. `model` names the models the service tries, in order (Claude when a key is set, then Gnani's Evon, then Sarvam); `answered_by` says which one produced each record. 503 when a model mode is asked for and neither is configured, so a fallback-only run is never stored under a model's name.
