# Configuration

Every setting Bakaya reads, its default, and the file that reads it. Copy `.env.example` to `.env.local` for local development. Git ignores every `.env*` file except `.env.example` (`.gitignore:34`, `.gitignore:45`).

With no settings at all, Bakaya runs: it uses an embedded database, generates throwaway secrets, and answers every model step with rules and templates. Add keys one at a time to turn providers on. `GET /api/config` shows which providers are on, never the keys (`src/app/api/config/route.ts:20-43`).

## How settings are loaded

Next.js loads `.env.local` (and `.env`, `.env.production` when present) into `process.env` on the server. No variable starts with `NEXT_PUBLIC_`, so none of them is sent to the browser. The `eval:intake` and `adaption` scripts load `.env.local` themselves with `--env-file-if-exists=.env.local` (`package.json:12-14`).

On Render, the blueprint sets the values: some fixed, some generated, some read from the database, and the provider keys marked `sync: false`, which you enter in the dashboard (`render.yaml:30-92`). See [operations/deployment.md](operations/deployment.md).

Sources: `.env.example`, `render.yaml`, `package.json`, the files in the tables below.

## Settings

### App and database

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | `src/lib/util.ts:10` | Base URL for pay links, portal links, the accountant link and Razorpay callbacks |
| `APP_URL` | `https://bakaya.pallabdas.me` | `src/app/layout.tsx:15` | Base URL for page metadata and social images (same variable, different fallback) |
| `SESSION_SECRET` | Random per process in development; the app throws in production when unset | `src/lib/auth.ts:19-20` | HMAC key for the session cookie and cluster links. Use 32 or more random bytes |
| `PAYMENT_WEBHOOK_SECRET` | Random per process in development; throws in production when unset | `src/lib/payments.ts:16-17` | HMAC key for `POST /api/webhooks/payment` and the test-mode pay button |
| `DATABASE_URL` | None, so PGlite is used | `src/lib/db.ts:34` | Postgres connection string. Add `?sslmode=require` for an external URL |
| `PGHOST` | None | `src/lib/db.ts:21-24` | Database host name. With `PGHOST_SUFFIX` set too, the app connects to `PGHOST` + `PGHOST_SUFFIX` over TLS and ignores `DATABASE_URL` |
| `PGHOST_SUFFIX` | None | `src/lib/db.ts:21-24` | Domain appended to `PGHOST`, for example `.oregon-postgres.render.com` on Render |
| `PGPORT` | `5432` | `src/lib/db.ts:25` | Database port |
| `PGUSER` | None | `src/lib/db.ts:26` | Database user |
| `PGPASSWORD` | None | `src/lib/db.ts:27` | Database password |
| `PGDATABASE` | None | `src/lib/db.ts:28` | Database name |
| `PGLITE_DIR` | `./.data/pglite` | `src/lib/db.ts:43` | Folder for the embedded database when no Postgres is set |
| `MAX_SANDBOXES` | `500` | `src/app/api/demo/start/route.ts:9` | Most private demo sandboxes at once; past it, "Try the demo" returns 503 |
| `NODE_ENV` | Set by Next.js | `src/lib/auth.ts:20`, `src/lib/auth.ts:64`, `src/lib/payments.ts:17`, `next.config.ts:3` | `production` makes the two secrets required, marks the cookie `Secure` and drops `'unsafe-eval'` from the CSP |
| `NODE_VERSION` | `22` in `render.yaml` | Render build | Node version on Render. The app does not read it |

### Daily tick and machine routes

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `CRON_SECRET` | None, so only GitHub OIDC is accepted | `src/lib/cron-auth.ts:6-7` | Optional bearer secret for `/api/cron/tick` and `/api/evals/run`. Ignored when shorter than 24 characters |
| `CRON_OIDC_AUDIENCE` | `bakaya-cron` | `src/lib/oidc.ts:17` | Audience the GitHub token must carry. Must match `audience=` in the workflows |
| `CRON_OIDC_REPOSITORY` | This repository's `owner/name` | `src/lib/oidc.ts:18` | Repository the GitHub token must come from. Set it when you fork |
| `CRON_OIDC_REFS` | `refs/heads/main,refs/heads/release` | `src/lib/oidc.ts:19` | Comma-separated branches allowed to call the machine routes |

### Legal engine and money

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `RBI_BANK_RATE_PCT` | `6.25` | `src/lib/legal.ts:22` | RBI bank rate for s.16 interest, which is three times this rate |
| `RBI_BANK_RATE_AS_OF` | `2026-12-04` when the rate is 6.25, else `unverified` | `src/lib/legal.ts:23` | Date shown beside the rate in every interest working |
| `USD_INR` | `85` | `src/lib/repo.ts:326` | Converts AI cost in US dollars to rupees on the dashboard |
| `BUYER_TAX_RATE` | `0.2517` | `src/lib/insights.ts:16` | Buyer's tax rate used to illustrate the s.43B(h) cost of paying late |
| `EINVOICE_PUBLIC_KEY` | None | `src/app/api/invoices/[id]/einvoice/route.ts:19` | IRP RSA public key (PEM) for checking an e-invoice QR signature. Without it, only the QR contents are checked |

### Calls

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `CALL_HOURS_ENFORCED` | Off; only the value `true` turns it on | `src/lib/calls.ts:153` | Blocks calls outside 08:00 to 19:00 IST |
| `CALLS_PER_DAY` | `3` | `src/lib/calls.ts:154` | Most calls per invoice in 24 hours |

### Claude and the Prune gateway

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `PRUNE_API_KEY` | None | `src/lib/claude.ts:31` | Sends every Claude call through the Prune gateway (`api.withprune.com`) first, with cost receipts |
| `ANTHROPIC_API_KEY` | None | `src/lib/claude.ts:32` | Direct Anthropic connection. With both keys set, it is tried after Prune |
| `PRUNE_RUN_BUDGET_USD` | None in code; `0.50` in `.env.example` and `render.yaml` | `src/lib/claude.ts:82` | Per-invoice budget sent as `X-Prune-Run-Budget-Usd` |
| `EXTRACT_MODEL` | `claude-haiku-5-5` | `src/lib/claude.ts:13` | Model for extraction, reply classification and reminder wording. Call turns use `claude-sonnet-5-5` and the letter line `claude-opus-5-5` (`src/lib/claude.ts:14-15`) |

### Gnani

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `GNANI_API_KEY` | None | `src/lib/gnani.ts:4`, `src/lib/gnani.ts:91` | Turns on Gnani speech, Evon text and voice cloning. Sent as `X-API-Key-ID` to `api.vachana.ai` |
| `GNANI_COOLDOWN_SECONDS` | `60` | `src/lib/gnani.ts:17` | How long Gnani is skipped after an outage sign |
| `GNANI_RATE_PER_SECOND` | `1` (burst 2) | `src/lib/gnani.ts:41` | Request pacing per key; `0` turns pacing off |
| `GNANI_LLM` | On | `src/lib/evon.ts:9` | `off` turns off Evon text generation only |
| `GNANI_LLM_USD_PER_1K_TOKENS` | `0.0002` | `src/lib/evon.ts:28` | Estimated Evon cost per thousand tokens, for `ai_events` |
| `GNANI_VOICE` | A catalog voice per language | `src/lib/speech.ts:66` | Overrides the Timbre voice for every language |
| `GNANI_STT_USD_PER_SEC` | `0.0001` | `src/lib/voice.ts:14` | Estimated speech-to-text cost per second |
| `GNANI_TTS_USD_PER_CHAR` | `0.00002` | `src/lib/voice.ts:15` | Estimated text-to-speech cost per character |

### Sarvam

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `SARVAM_API_KEY` | None | `src/lib/speech.ts:8`, `src/lib/sarvam.ts:14` | Turns on Sarvam speech to text, text to speech and the chat backup |
| `SARVAM_LLM` | On | `src/lib/sarvam.ts:14` | `off` turns off the Sarvam chat backup |
| `SARVAM_LLM_MODEL` | `sarvam-105b` | `src/lib/sarvam.ts:10` | Sarvam chat model used when Gnani is down |
| `SARVAM_LLM_USD_PER_1K_TOKENS` | `0` | `src/lib/sarvam.ts:47` | Estimated chat cost per thousand tokens; no price is assumed by default |
| `SARVAM_SPEAKER_HI` | `ritu_hi_customer` | `src/lib/speech.ts:84` | Hindi voice for Sarvam text to speech |
| `SARVAM_SPEAKER_EN` | `simran_en_customer` | `src/lib/speech.ts:85` | English voice for Sarvam text to speech |
| `SARVAM_STT_USD_PER_SEC` | `0.0001` | `src/lib/voice.ts:12` | Estimated speech-to-text cost per second |
| `SARVAM_TTS_USD_PER_CHAR` | `0.00002` | `src/lib/voice.ts:13` | Estimated text-to-speech cost per character |

### Featherless

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `FEATHERLESS_API_KEY` | None | `src/lib/featherless.ts:17` | Turns on the second-opinion extraction badge on voice-note drafts |
| `FEATHERLESS_MODEL` | `Qwen/Qwen2.5-7B-Instruct` | `src/lib/featherless.ts:23` | Open model used for the second opinion |

### Razorpay

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `RAZORPAY_KEY_ID` | None | `src/lib/razorpay.ts:18` | Test-mode key id (`rzp_test_...`). Both key variables are needed to create payment links |
| `RAZORPAY_KEY_SECRET` | None | `src/lib/razorpay.ts:18` | Test-mode key secret |
| `RAZORPAY_WEBHOOK_SECRET` | None; the webhook returns 503 | `src/app/api/webhooks/razorpay/route.ts:16-17` | Verifies `X-Razorpay-Signature` on `POST /api/webhooks/razorpay` |

### WhatsApp Cloud API

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `WHATSAPP_TOKEN` | None, so messages are simulated | `src/lib/whatsapp.ts:22`, `src/lib/wa-inbound.ts:101` | System-user token for sending templates and downloading inbound voice notes |
| `WHATSAPP_PHONE_NUMBER_ID` | None | `src/lib/whatsapp.ts:22`, `src/lib/wa-inbound.ts:43` | The supplier's WhatsApp Business phone number id |
| `WHATSAPP_BUSINESS_ID` | `biz_utkal` | `src/lib/wa-inbound.ts:44` | Which Bakaya business owns `WHATSAPP_PHONE_NUMBER_ID`, for inbound replies |
| `WHATSAPP_APP_SECRET` | None; the webhook returns 503 | `src/app/api/webhooks/whatsapp/route.ts:31-32` | Meta app secret; verifies `X-Hub-Signature-256` on inbound webhooks |
| `WHATSAPP_VERIFY_TOKEN` | Empty, so the subscription check fails | `src/app/api/webhooks/whatsapp/route.ts:15-17` | Token you enter in Meta's webhook settings; must be 16 or more characters |
| `WA_TEMPLATE_INVOICE` | `bakaya_invoice_issued` | `src/lib/whatsapp.ts:29` | Template for the invoice message |
| `WA_TEMPLATE_DUE` | `bakaya_payment_due_reminder` | `src/lib/whatsapp.ts:30-31` | Template for the pre-due and due-day reminders |
| `WA_TEMPLATE_OVERDUE` | `bakaya_payment_overdue` | `src/lib/whatsapp.ts:32` | Template for the firm reminder |
| `WA_TEMPLATE_DEADLINE` | `bakaya_payment_deadline` | `src/lib/whatsapp.ts:33` | Template for deadline nudges |
| `WA_TEMPLATE_OFFER` | `bakaya_settlement_offer` | `src/lib/whatsapp.ts:34` | Template for settlement offers |
| `WA_TEMPLATE_COMBINED` | `bakaya_open_invoices` | `src/lib/whatsapp.ts:35` | Template for one message covering several invoices |

### Scripts only

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `ADAPTION_API_KEY` | None; the script stops | `scripts/adaption.ts:18`, `scripts/adaption.ts:45` | Key for the Adaption dataset and fine-tuning commands in `pnpm adaption` |
| `ADAPTION_BASE_URL` | `https://api.prod.adaptionlabs.ai/api/v1` | `scripts/adaption.ts:17` | Adaption API base URL |

### GitHub repository variable

| Variable | Default | Read by | What it does |
| --- | --- | --- | --- |
| `BAKAYA_URL` (Actions variable, not an env file entry) | `https://bakaya.pallabdas.me` | `.github/workflows/daily-tick.yml:20`, `.github/workflows/evals.yml:26`, `.github/workflows/keep-warm.yml:18` | Base URL the scheduled workflows call. Set it under the repository's Actions variables to point them at another deployment |

## Secrets

| Variable | Where to get it | Where to set it in production |
| --- | --- | --- |
| `SESSION_SECRET` | Generated by Render (`generateValue: true`) | Nothing to do. To rotate, edit it on the service's Environment page; every session cookie and cluster link becomes invalid, because both are signed with it (`src/lib/auth.ts:25-32`) |
| `PAYMENT_WEBHOOK_SECRET` | Generated by Render | Nothing to do. Rotate on the Environment page |
| `WHATSAPP_VERIFY_TOKEN` | Generated by Render | Copy it from the Environment page into Meta's webhook settings |
| `PGPASSWORD` and the other `PG*` values | Read from the `bakaya-db` database by the blueprint (`fromDatabase`) | Nothing to do |
| `ANTHROPIC_API_KEY` | Anthropic Console, API keys | Render, service `bakaya`, Environment page (`sync: false` in `render.yaml`) |
| `PRUNE_API_KEY` | Prune dashboard; Prune holds the Anthropic key in its own vault (`src/lib/claude.ts:34`) | Render Environment page |
| `GNANI_API_KEY` | Gnani Vachana developer account | Render Environment page |
| `SARVAM_API_KEY` | Sarvam developer dashboard | Render Environment page |
| `FEATHERLESS_API_KEY` | Featherless account settings | Render Environment page |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay Dashboard in test mode, API keys | Render Environment page |
| `RAZORPAY_WEBHOOK_SECRET` | The secret you type when you add the webhook in the Razorpay Dashboard | Render Environment page, same value as in Razorpay |
| `WHATSAPP_TOKEN` | Meta Business settings, a system user token for the supplier's WhatsApp Business account | Render Environment page |
| `WHATSAPP_PHONE_NUMBER_ID` | The WhatsApp section of the Meta app dashboard | Render Environment page |
| `WHATSAPP_APP_SECRET` | Meta app dashboard, basic settings | Render Environment page |
| `CRON_SECRET` | Any random string of 24 or more characters; optional | Render Environment page, and as a GitHub Actions secret if a workflow uses it. The shipped workflows use OIDC instead |
| `ADAPTION_API_KEY` | Adaption Labs account | Local `.env.local` only; the app does not read it |

No variable is exposed to the browser. Keys never appear in API responses: `/api/config` reports booleans and model names only (`src/app/api/config/route.ts:20-34`).
