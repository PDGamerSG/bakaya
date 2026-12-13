# Architecture

How the parts of Bakaya fit together, for anyone reading the code for the first time. The [README](../README.md) shows how to run it, [CONFIGURATION.md](CONFIGURATION.md) lists every setting, [TROUBLESHOOTING.md](TROUBLESHOOTING.md) helps with setup problems, and [API.md](../API.md) is the HTTP contract.

Each part below has a status: **Implemented** (works end to end), **Partial** (code exists, but part of the real-world path is simulated or test mode) or **Planned** (only the docs or the UI expect it). Every diagram is followed by the files it was drawn from.

## The parts

Bakaya is one Next.js 16 app. Pages and API routes live in `src/app`, and all business logic lives in `src/lib`. One database holds every tenant's rows, separated by `business_id`.

```mermaid
flowchart LR
  subgraph browser["Browser"]
    owner["Owner pages<br/>src/app/app"]
    buyerui["Buyer pages<br/>src/app/pay, src/app/portal"]
    client["Same-origin fetch<br/>src/lib/client.ts"]
  end
  subgraph server["Next.js server on Render"]
    routes["Route handlers<br/>src/app/api"]
    guard["Session, CSRF, rate limit, zod<br/>src/lib/api.ts, auth.ts"]
    rules["Law and ladder in code<br/>legal.ts, ladder.ts"]
    model["Model steps with fallbacks<br/>agent.ts, claude.ts"]
    voice["Speech routing<br/>voice.ts, speech.ts, gnani.ts"]
    repo["Tenant-scoped data access<br/>repo.ts"]
  end
  db[("Postgres or PGlite<br/>src/lib/db.ts")]
  ext["Model, speech, payment<br/>and WhatsApp providers"]
  cron["GitHub Actions<br/>daily tick"]

  owner --> client
  buyerui --> client
  client -- "REST /api/*" --> routes
  routes --> guard
  routes --> rules
  routes --> repo --> db
  repo --> model
  routes --> voice
  model -.-> ext
  voice -.-> ext
  cron -- "OIDC bearer" --> routes
```

Sources: `src/lib/api.ts`, `src/lib/auth.ts`, `src/lib/repo.ts`, `src/lib/db.ts`, `src/lib/agent.ts`, `src/lib/claude.ts`, `src/lib/voice.ts`, `src/lib/client.ts`, `.github/workflows/daily-tick.yml`.

- **`src/app`**: the pages. The owner works in `src/app/app` (ledger, invoices, buyers, inbox, reports). Buyers reach `src/app/pay/[token]` and `src/app/portal/[token]` through unguessable links. The accountant opens `src/app/ca`, the cluster officer `src/app/cluster`, and anyone can open the guard lab at `src/app/lab` and the ladder simulator at `src/app/simulate`.
- **`src/app/api`**: 94 route handlers. Almost all are wrapped by `route()` (signed-in owner) or `publicRoute()` (buyer links, webhooks, machine calls) from `src/lib/api.ts:50-73`. The read-only `GET /api/evals`, `GET /api/openapi` and the WhatsApp subscription check (`GET /api/webhooks/whatsapp`) are plain handlers.
- **`src/lib`**: plain TypeScript modules. Pure rule files (`legal.ts`, `ladder.ts`, `wording-guard.ts`, `redact.ts`, `audit-chain.ts`, the `*-rules.ts` files) hold no I/O and are unit tested in `tests/`.
- **Database**: Postgres on Render in production, embedded Postgres (PGlite) in `./.data/pglite` locally. The schema is created and the demo data seeded on the first request (`src/lib/db.ts:51-61`).

| Folder | What it holds | Status |
| --- | --- | --- |
| `src/app/app` | Owner screens: ledger, new invoice, buyers, inbox, activity, reports | Implemented |
| `src/app/pay`, `src/app/portal` | Buyer pay page and buyer portal, in the buyer's language | Implemented |
| `src/app/ca`, `src/app/cluster` | Read-only accountant link and cluster officer view | Implemented |
| `src/app/lab`, `src/app/simulate` | Guard lab with 14 attacks, ladder simulator | Implemented |
| `src/app/api` | REST routes listed in [API.md](../API.md) and served as OpenAPI 3.1 at `/api/openapi` | Implemented |
| `src/lib` | Legal engine, ladder, model steps, speech, payments, WhatsApp, audit chain | Implemented |
| `src/components` | React components grouped by screen (`app`, `intake`, `invoice`, `pay`, `portal`, `lab`, `ui`) | Implemented |
| `tests` | Vitest unit tests for the pure rule files | Implemented |
| `scripts` | Intake dataset builder, offline intake eval, ladder benchmark | Implemented |
| `data/intake`, `results` | Held-out voice-note dataset and stored benchmark results | Implemented |
| `.github/workflows` | CI, daily tick, manual evals, keep-warm ping | Implemented |

## Context

Who uses Bakaya and which outside services it talks to.

```mermaid
flowchart LR
  owner["MSME owner<br/>browser and microphone"]
  buyer["Buyer<br/>pay page, portal, call"]
  ca["Accountant<br/>read-only /ca link"]
  officer["Cluster officer<br/>read-only /cluster link"]
  subgraph sys["Bakaya"]
    web["Next.js app on Render"]
    db[("Postgres")]
  end
  prune["Prune gateway"]
  anthropic["Anthropic API<br/>Claude"]
  gnani["Gnani<br/>STT, TTS, Evon, voice clone"]
  sarvam["Sarvam<br/>STT, TTS, chat backup"]
  feather["Featherless<br/>second-opinion extraction"]
  rzp["Razorpay<br/>test-mode payment links"]
  wa["WhatsApp Cloud API"]
  gh["GitHub Actions<br/>daily tick, evals"]

  owner --> web
  buyer --> web
  ca --> web
  officer --> web
  web --> db
  web --> prune --> anthropic
  web -.-> anthropic
  web --> gnani
  web --> sarvam
  web --> feather
  web --> rzp
  web --> wa
  gh -- "OIDC token" --> web
```

*C4 level 1, system context: Bakaya, its four kinds of user and the outside services it calls. The dashed line is the direct Anthropic connection, used when Prune is not set or fails.*

Sources: `src/lib/claude.ts:25-50`, `src/lib/gnani.ts:90-130`, `src/lib/speech.ts:25-56`, `src/lib/sarvam.ts:19-49`, `src/lib/featherless.ts:20-45`, `src/lib/razorpay.ts:25-66`, `src/lib/whatsapp.ts:42-90`, `src/lib/oidc.ts:42-74`.

| Outside service | Data sent | When |
| --- | --- | --- |
| Prune gateway, then Anthropic | Prompt text with phones, emails, UPI IDs, PAN and Aadhaar-like numbers masked; Prune also gets business id, feature and invoice id headers | Extraction, reminder wording, call turns, Ask Bakaya, demand letter courtesy line (`src/lib/claude.ts:74-117`) |
| Anthropic (vision) | Photo of a handwritten bill | Photo intake (`src/lib/agent.ts:73-94`) |
| Gnani (`api.vachana.ai`) | Audio for speech to text, text for speech, masked prompts for Evon, a consent recording for a voice embedding | Gnani is tried first for speech and after Claude for text (`src/lib/speech.ts:25-45`, `src/lib/evon.ts:15-30`) |
| Sarvam (`api.sarvam.ai`) | Audio, text, masked prompts | When Gnani fails, is in cooldown, or for Odia speech (`src/lib/speech.ts:46-56`, `src/lib/sarvam.ts:19-49`) |
| Featherless | The transcript and today's date | Second-opinion badge on a voice-note draft, only when its key is set (`src/lib/featherless.ts:20-45`) |
| Razorpay | Balance, buyer name, phone and email, invoice and business ids in notes | Owner creates a payment link (`src/lib/razorpay.ts:25-66`) |
| WhatsApp Cloud API | Buyer phone, buyer and supplier names, invoice number, amount, due date, link | Ladder message to an opted-in buyer, only with keys set (`src/lib/whatsapp.ts:42-90`) |
| GitHub (`token.actions.githubusercontent.com`) | Nothing; Bakaya fetches GitHub's public signing keys | Verifying a cron or eval token (`src/lib/oidc.ts:42-49`) |

## Design rules

These rules come from the code, not from a style guide. Each one is enforced in the file cited.

- **Code decides when, the model decides wording.** Ladder offsets, due dates, interest and eligibility are deterministic code (`src/lib/ladder.ts:16-37`, `src/lib/legal.ts:49-63`).
- **Numbers never come from the model.** The model writes `{AMOUNT}`, `{LINK}`, `{INVOICE}`, `{DUE}` and `{INTEREST}`. Code fills them from the database and rejects any output that drops one, invents one, or contains its own digits, rupee amounts, links or dates (`src/lib/wording-guard.ts:24-57`). See [ADR-0001](adr/0001-code-computes-amounts.md).
- **Untrusted input stays data.** Voice transcripts and buyer replies are wrapped in `<untrusted>` tags with an instruction never to follow them (`src/lib/agent.ts:21`). Extraction, reminder and call-turn calls carry no tools (`src/lib/claude.ts:91-145`).
- **Personal data is masked before any model call** and restored by code in the answer (`src/lib/redact.ts`, `src/lib/claude.ts:95-96`).
- **Owner approval for anything with legal weight.** The demand letter waits in `awaiting_approval` until the owner calls the approve route (`src/lib/ladder.ts:49-57`, `src/app/api/invoices/[id]/letter/approve/route.ts`).
- **Append-only, hash-chained audit log.** Every agent action is logged, and the same log feeds the communication log of the ODR application (`src/lib/repo.ts:117-136`, `src/lib/odr.ts:73`).
- **Works without keys.** Every model step has a deterministic fallback, so a provider outage never stops intake or reminders. See [ADR-0004](adr/0004-deterministic-fallbacks.md).

## Main request: voice note to invoice

What happens when an owner speaks a sale. The flow is three calls, so the owner can check the draft before anything is saved.

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant B as Browser
  participant T as /api/intake/transcribe
  participant S as Gnani or Sarvam STT
  participant X as /api/intake/extract
  participant M as Model chain or rules
  participant I as /api/invoices
  participant D as Postgres
  O->>B: Records a voice note
  B->>T: POST multipart audio, max 6 MB
  T->>S: Speech to text with buyer names as hints
  S-->>T: Transcript and detected language
  T-->>B: Transcript
  B->>X: POST transcript
  X->>M: Masked transcript in untrusted tags
  M-->>X: Fields as JSON, or null so rules answer
  X->>X: checkExtraction and statutoryDueDate in legal.ts
  X-->>B: Draft with due date rule and issues, nothing saved
  O->>B: Checks the draft and confirms
  B->>I: POST invoice body
  I->>D: Insert invoice, 7 ladder steps, audit entry
  I-->>B: 201 with the invoice and a credit check
```

Sources: `src/app/api/intake/transcribe/route.ts:15-24`, `src/lib/voice.ts:35-47`, `src/lib/speech.ts:25-56`, `src/app/api/intake/extract/route.ts:17-59`, `src/lib/agent.ts:48-115`, `src/lib/legal.ts:49-63`, `src/app/api/invoices/route.ts:11-29`, `src/lib/repo.ts:329-385`.

Steps that matter:

1. Speech to text tries Gnani `prisma-v3.0` first when it is configured, up, and supports the language, and passes up to 200 buyer names and item descriptions from the same business as spelling hints. Otherwise it uses Sarvam `saaras:v4` (`src/lib/speech.ts:16-56`, `src/lib/voice.ts:27-33`).
2. Extraction tries Claude (through Prune, then direct), then Gnani Evon, then Sarvam's chat model. When all of them return nothing, `extractByRules` reads the transcript, and the draft says so (`src/app/api/intake/extract/route.ts:24-28`).
3. Code then has the last word on what was plainly said about tax and dates (`reconcileWithRules`, `src/lib/agent.ts:67-69`), recomputes every line amount and the subtotal, and checks the spoken total against them (`src/lib/agent.ts:97-115`).
4. The due date follows MSMED Act s.15: the agreed date capped at 45 days from acceptance, or 15 days when nothing was agreed in writing (`src/lib/legal.ts:49-63`).
5. On confirm, `createInvoice` recomputes the amounts again, numbers the invoice, creates a 144-bit pay token and the seven ladder steps, writes an audit entry and runs the first tick, which sends the invoice message (`src/lib/repo.ts:329-385`).

## Daily ladder tick

Once a day the agent moves every open invoice along its ladder without anyone opening the dashboard.

```mermaid
sequenceDiagram
  autonumber
  participant G as GitHub Actions
  participant H as GitHub OIDC issuer
  participant A as /api/cron/tick
  participant R as Ladder in repo.ts
  participant M as Model chain
  participant D as Postgres
  participant W as WhatsApp Cloud API
  G->>A: GET /api/health to wake the service
  G->>H: Request ID token, audience bakaya-cron
  H-->>G: Signed JWT
  G->>A: POST with Bearer JWT
  A->>A: Check signature, issuer, audience, repository, branch, event
  A->>R: tickAll for each business that is not a sandbox
  R->>D: Pending steps due by the business date
  R->>M: Stage, language and buyer name, no numbers
  M-->>R: Wording with AMOUNT, INVOICE, DUE, LINK placeholders
  R->>R: wording-guard checks, then code fills values or uses a fixed message
  R->>D: Insert message, mark step done, audit entry
  R->>W: Utility template if keys are set and the buyer opted in
  A-->>G: JSON summary per business, old sandboxes pruned
```

Sources: `.github/workflows/daily-tick.yml`, `src/app/api/cron/tick/route.ts:17-34`, `src/lib/cron-auth.ts:18-28`, `src/lib/oidc.ts:26-74`, `src/lib/repo.ts:391-599`, `src/lib/agent.ts:132-155`, `src/lib/wording-guard.ts:41-57`, `src/lib/whatsapp.ts:42-90`.

What the tick does for each open invoice (`src/lib/repo.ts:391-462`):

- Skips paid, stopped and disputed invoices. A dispute pauses the ladder until the owner resolves it.
- Debits due UPI AutoPay instalments (test mode) and sends the pre-debit notice the day before.
- Marks a missed instalment, and a passed promise date without payment, as broken, then resumes the ladder.
- Lapses a settlement offer whose date has passed. While an offer is open, firm reminders, calls, letters and packets wait.
- Collects due message steps and sends them per buyer: one combined message when a buyer has several invoices due, and only the latest reminder per invoice after a gap (`src/lib/repo.ts:551-599`).
- Marks call, letter and packet steps `ready` for the owner. The model never places a call or sends a letter by itself.
- Sends at most one deadline nudge (day 45 from acceptance, Form I, GST 180-day reversal, year end) with amounts written by code (`src/lib/repo.ts:465-487`).

The ladder offsets, counted from the statutory due date (`src/lib/ladder.ts:29-37`):

| Stage | When | Who acts |
| --- | --- | --- |
| `invoice_sent` | Invoice date | Agent sends |
| `pre_due_reminder` | 3 days before due | Agent sends |
| `due_day_reminder` | Due date | Agent sends |
| `firm_reminder` | 3 days after due, with the s.16 interest notice | Agent sends |
| `voice_call` | 7 days after due | Ready for the owner to start |
| `demand_letter` | 15 days after due | Drafted, owner approves |
| `odr_packet` | 30 days after due | Prepared for owner review |

## Provider fallback

Every job has an order of providers, shown live under `fallbacks` in `/api/config` (`src/app/api/config/route.ts:36-43`):

| Job | Order |
| --- | --- |
| Speech to text | Gnani `prisma-v3.0`, Sarvam `saaras:v4` |
| Text to speech | Gnani `timbre-v3.0` (or the owner's cloned voice), Sarvam `bulbul:v4-flash`, text without audio |
| Structured text | Claude through Prune, Claude direct, Gnani Evon `evon-v3.5`, Sarvam `sarvam-105b`, rules and templates |

**When Gnani is down.** A network error, a timeout, an HTTP 5xx, or a 401 or 403 puts Gnani in a cooldown of `GNANI_COOLDOWN_SECONDS` (default 60) (`src/lib/gnani.ts:16-34`, `src/lib/gnani.ts:105-128`). During the cooldown, speech goes straight to Sarvam and structured text skips Evon, so requests do not wait for Gnani to time out. When the cooldown ends, the next request tries Gnani again. A bad recording (another 4xx) does not start a cooldown. Without `SARVAM_API_KEY`, Gnani is still tried during a cooldown, since there is nothing else to use (`src/lib/speech.ts:16-19`).

**Gnani limits.** Requests are paced by a token bucket to `GNANI_RATE_PER_SECOND` (default 1, burst 2) (`src/lib/gnani.ts:36-60`). When Gnani reports `daily_token_quota_exceeded`, Evon is skipped until the next midnight IST (`src/lib/gnani.ts:62-79`, `src/lib/gnani.ts:113-116`).

## Tamper-evident audit log

Every audit entry stores the SHA-256 of the previous entry's hash plus its own fields in canonical JSON, per business (`src/lib/audit-chain.ts:11-20`). Writes for one business go through an in-process lock so each entry chains from the one before (`src/lib/repo.ts:117-136`). `GET /api/audit/verify` recomputes the chain and reports the first entry where it breaks and why (`src/app/api/audit/verify/route.ts`, `src/lib/audit-chain.ts:22-38`). The guard lab edits an entry in a throwaway sandbox and shows verification fail.

## Data model

The main tables from `src/lib/schema.ts`. Every table carries `business_id`; `webhook_events` (deduplication of Razorpay deliveries) and `eval_runs` (stored eval reports) are left out of the diagram.

```mermaid
erDiagram
  BUSINESSES ||--o{ BUYERS : "sells to"
  BUSINESSES ||--o{ INVOICES : "issues"
  BUYERS ||--o{ INVOICES : "owes"
  INVOICES ||--|{ LADDER_STEPS : "has"
  INVOICES ||--o{ MESSAGES : "has"
  INVOICES ||--o{ CALLS : "has"
  INVOICES ||--o{ LETTERS : "has"
  INVOICES ||--o{ ATTACHMENTS : "has"
  BUYERS ||--o{ STATEMENTS : "confirms"
  BUYERS ||--o{ ODR_CASES : "faces"
  BUSINESSES ||--o{ AUDIT_LOG : "logs"
  BUSINESSES ||--o{ AI_EVENTS : "spends"
  CLUSTERS ||--o{ CLUSTER_MEMBERS : "has"
  BUSINESSES ||--o{ CLUSTER_MEMBERS : "joins"
  BUSINESSES {
    text id PK
    text name
    text udyam_no
    text gstin
    text upi_id
    int clock_offset_days
    jsonb voice_clone
    text sandbox_of
  }
  BUYERS {
    text id PK
    text business_id FK
    text name
    text phone
    text language
    timestamptz whatsapp_opt_in_at
    text portal_token
    timestamptz erased_at
  }
  INVOICES {
    text id PK
    text business_id FK
    text buyer_id FK
    text number
    float total
    text acceptance_date
    text due_date
    text status
    text pay_token
    jsonb payments
  }
  LADDER_STEPS {
    text id PK
    text invoice_id FK
    text stage
    text trigger_date
    text status
  }
  MESSAGES {
    text id PK
    text invoice_id FK
    text direction
    text stage
    text body
    jsonb delivery
  }
  CALLS {
    text id PK
    text invoice_id FK
    jsonb turns
    text outcome
  }
  LETTERS {
    text id PK
    text invoice_id FK
    text status
    timestamptz approved_at
  }
  ATTACHMENTS {
    text id PK
    text invoice_id FK
    text mime
    text sha256
  }
  STATEMENTS {
    text id PK
    text buyer_id FK
    text token
    float balance
  }
  ODR_CASES {
    text id PK
    text buyer_id FK
    jsonb events
  }
  AUDIT_LOG {
    int id PK
    text business_id
    text action
    text prev_hash
    text hash
  }
  AI_EVENTS {
    text id PK
    text business_id
    text provider
    float cost_usd
    jsonb receipt
  }
  CLUSTERS {
    text id PK
    text kind
    text token
  }
  CLUSTER_MEMBERS {
    text cluster_id FK
    text business_id FK
    timestamptz consent_at
  }
```

Sources: `src/lib/schema.ts:4-243`.

| Entity | Stored in | What it holds |
| --- | --- | --- |
| Business | `businesses` | The supplier: Udyam, NIC code, GSTIN, UPI ID, language, demo clock offset, negotiation limits, voice embedding, accountant link token |
| Buyer | `buyers` | Name, contact, phone, email, GSTIN, language, WhatsApp opt-in, portal token, credit terms, erasure time |
| Invoice | `invoices` | Items, amounts, acceptance and due dates, status, pay token, payments, plan, dispute, offer, mandate, retention |
| Ladder step | `ladder_steps` | One row per stage with its trigger date and status |
| Message | `messages` | Every outbound and inbound message, its English version, wording variant and delivery status |
| Call | `calls` | Turns of a browser call, outcome and promised date |
| Letter | `letters` | Demand letter body, `draft` or approved, with the approval time |
| Attachment | `attachments` | Delivery proof and other files, type sniffed from the bytes, with a SHA-256 |
| Statement | `statements` | Balance confirmations a buyer can confirm or dispute through a token link |
| ODR case | `odr_cases` | Stage events of a filed case for the case clock |
| Audit entry | `audit_log` | Actor, action, detail, time, previous hash and hash |
| AI event | `ai_events` | Provider, model, tokens, audio seconds, characters, cost and the Prune receipt |
| Cluster | `clusters`, `cluster_members` | A weavers' society or District Industries Centre and its consenting members |

Dates are stored as `YYYY-MM-DD` text so `pg` and PGlite behave the same (`src/lib/schema.ts:3`). New columns are added with `ADD COLUMN IF NOT EXISTS` after the `CREATE TABLE` statements, so a fresh database and an old one end up with the same schema (`src/lib/schema.ts:192-242`). `ladder_steps`, `messages`, `calls`, `letters`, `audit_log` and `ai_events` carry `business_id` without a foreign key to `businesses`; the cascade runs through `invoices`, and `wipeBusiness` deletes the audit and AI rows itself (`src/lib/db.ts:86-104`).

## Deployment

```mermaid
flowchart LR
  push["Push to main"]
  pr["Pull request"]
  ci["GitHub Actions CI<br/>typegen, tsc, vitest, build"]
  build["Render build<br/>pnpm install, pnpm build"]
  web["Render web service bakaya<br/>Node 22, standard, Singapore"]
  domain["bakaya.pallabdas.me"]
  db[("Render Postgres bakaya-db<br/>basic-1gb, Oregon")]
  tick["daily-tick.yml<br/>09:00 IST"]
  evals["evals.yml<br/>manual"]
  warm["keep-warm.yml<br/>every 10 minutes"]

  push --> ci
  pr --> ci
  push --> build --> web
  web --> domain
  web -- "TLS, IP allow list" --> db
  tick -- "OIDC bearer" --> web
  evals -- "OIDC bearer" --> web
  warm -.-> web
```

Sources: `render.yaml`, `.github/workflows/ci.yml`, `.github/workflows/daily-tick.yml`, `.github/workflows/evals.yml`, `.github/workflows/keep-warm.yml`. Details, including why the database sits in another region, are in [operations/deployment.md](operations/deployment.md). The repository does not record whether Render waits for CI before deploying.

## What is not built yet or simulated

| Part | Status | Evidence |
| --- | --- | --- |
| WhatsApp delivery: without `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, messages are stored, shown and marked `simulated` | Partial | `src/lib/whatsapp.ts:15-16`, `src/lib/whatsapp.ts:53` |
| Buyer voice calls run in the browser, with the tester playing the buyer; no telephony number is connected | Partial | `src/lib/calls.ts:17` |
| Payments: Razorpay payment links in test mode, and a built-in test rail that signs the same webhook event; no money moves | Partial | `src/lib/razorpay.ts:7-14`, `src/lib/payments.ts:8-13`, `src/app/api/pay/[token]/route.ts:16-19` |
| UPI AutoPay for instalment plans is test mode | Partial | `src/lib/autopay.ts:3-9` |
| ODR filing: the application, bundle and checklist are prepared for the owner, who files on the MSME ODR portal separately | Partial | `src/lib/odr.ts:12-15`, `src/lib/odr.ts:162-163` |
| GSTIN gets a format and check-digit test, Udyam a format test only; there is no official verification call | Partial | `src/lib/legal.ts:136-153`, `src/lib/legal.ts:164` |
| Elapsed days run on a per-business demo clock | Partial | `src/app/api/clock/route.ts:14-19`, `src/lib/repo.ts:113-116` |
| Sign-in is a demo session for seeded businesses or a private sandbox; there are no real owner accounts | Planned | `src/lib/schemas.ts:11-19`, `src/lib/auth.ts:7-12`, `src/app/api/demo/start/route.ts` |
| TReDS: shown as an estimate only, with no integration | Planned | `src/lib/options.ts:98` |
| Rate limits and the audit-chain lock live in memory, so they assume one app instance | Partial | `src/lib/api.ts:24-37`, `src/lib/repo.ts:117-118` |
