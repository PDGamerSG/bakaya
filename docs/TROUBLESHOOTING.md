# Troubleshooting

Fixes for problems people hit when they set up, build or deploy Bakaya. Each entry names the symptom as you see it, the cause, and the fix. For every environment variable, see [CONFIGURATION.md](CONFIGURATION.md); for the hosted setup, see [operations/deployment.md](operations/deployment.md).

## Setup

### `pnpm install` uses the wrong pnpm, or the lockfile will not install

The repository pins `"packageManager": "pnpm@10.18.0"` in `package.json`, and CI, Render (`NODE_VERSION: "22"` in `render.yaml`) and the Dockerfile (`node:22-slim`) all use Node 22. An older Node or a globally installed pnpm of another major version can rewrite or reject `pnpm-lock.yaml`. Use Node 22 and let corepack provide the pinned pnpm:

```bash
node --version          # v22.x
corepack enable
pnpm install --frozen-lockfile
```

### Port 3000 is already in use

`next dev` listens on port 3000 by default. Stop the other process, or start Bakaya on another port and set `APP_URL` to match, because pay links, statement links and the portal use `APP_URL` ([`src/lib/util.ts`](../src/lib/util.ts)):

```bash
APP_URL=http://localhost:3001 pnpm dev --port 3001
```

If you use the `curl` sign-in example from the README, change its `Origin` header and URL to the new port too (see [403 "Cross-origin request blocked"](#a-post-returns-403-cross-origin-request-blocked)).

### Demo data looks wrong, or you want a clean database

Without `DATABASE_URL` (or the `PG*` variables), Bakaya uses embedded Postgres (PGlite) stored in `./.data/pglite` (`PGLITE_DIR` overrides the folder; [`src/lib/db.ts`](../src/lib/db.ts)). The schema is created and the demo data seeded on the first request. The folder is ignored by git. To start over, stop the dev server and delete it:

```bash
rm -rf .data
pnpm dev
```

To reset only one business from the browser, use **Restore my demo copy** at the foot of the ledger (`POST /api/demo/reset`). It leaves other businesses and sandboxes untouched.

### AI features say "fallback", or no model seems to answer

This is expected without keys. Every model step has a deterministic fallback: the rules extractor reads sales, fixed wording in four languages covers reminders, and Ask Bakaya answers common questions from code. The legal engine, ladder, payments and guards are identical either way. Check what is switched on:

```bash
curl -s http://localhost:3000/api/config | jq '{providers, fallbacks}'
```

`providers` shows which keys are set (`claude`, `sarvam`, `gnani_stt`, `gnani_tts`, `gnani_llm`, `gnani_voice_clone`, `sarvam_llm`, `featherless`, `razorpay`, `whatsapp`); it never shows the keys themselves. Add `ANTHROPIC_API_KEY` (or `PRUNE_API_KEY`) and `SARVAM_API_KEY` to `.env.local` and restart. The landing page's "Right now" badges read the same endpoint. See [PROVIDERS.md](PROVIDERS.md#fallback-order).

### Speech says "Speech recognition is unavailable. Please type instead."

Neither Gnani nor Sarvam could take the recording ([`src/lib/speech.ts`](../src/lib/speech.ts)). Set `SARVAM_API_KEY` (needed for Odia in any case) or `GNANI_API_KEY`, or type the sale. Odia voice consent returns "Odia consent needs Sarvam" without `SARVAM_API_KEY`.

### Evon stops answering partway through the day

Gnani's default plan allows one request a second and 100,000 LLM tokens a day. Once the daily token quota is spent, Bakaya skips Evon until midnight IST; after a network error, timeout, HTTP 5xx or rejected key it skips Gnani for `GNANI_COOLDOWN_SECONDS` (default 60) and uses Sarvam ([`src/lib/gnani.ts`](../src/lib/gnani.ts)). Check the state:

```bash
curl -s http://localhost:3000/api/config | jq .fallbacks
# gnani_up: false and gnani_retry_at: in cooldown
# gnani_llm_quota_ok: false: daily quota spent until midnight IST
```

Nothing is lost: extraction and wording fall through to Sarvam, then to rules and fixed wording. A bigger plan can raise `GNANI_RATE_PER_SECOND`. A full extraction eval uses a large share of the daily quota, which is why the "Evals" workflow is manual only.

### The microphone does not start

The app sends `Permissions-Policy: microphone=(self)` ([`next.config.ts`](../next.config.ts)), so only Bakaya's own pages may use the microphone, never an embedding page. Browsers also allow `getUserMedia` only in a secure context: `https://` or `http://localhost`. Opening the dev server on a LAN address such as `http://192.168.x.x:3000` blocks the microphone. The recorder then shows one of these messages ([`src/components/intake/recorder.tsx`](../src/components/intake/recorder.tsx)):

- "Could not record. Check your microphone and browser permissions." Allow the microphone for the site in the browser's settings.
- "No microphone was found on this device." Plug one in, or type the sale.
- "This browser cannot record audio here." Use `localhost` or HTTPS, or type the sale.

### A `POST` returns 403 "Cross-origin request blocked"

Every write goes through a same-origin check on top of the SameSite cookie ([`src/lib/api.ts`](../src/lib/api.ts)). A request is rejected when its `Origin` header names a different host from the request's `Host` (or `X-Forwarded-Host`), or when it has no `Origin` but the browser marks it `Sec-Fetch-Site` other than `same-origin`. A plain `curl` with no `Origin` passes. The usual causes:

- The `Origin` header does not match the URL: for example `-H "Origin: http://localhost:3000"` sent to `http://127.0.0.1:3000` or to port 3001.
- A proxy in front of the app changes `Host` without setting `X-Forwarded-Host`.

Send an `Origin` that matches exactly what you call, as in the README example:

```bash
curl -c jar -H "Origin: http://localhost:3000" -H "content-type: application/json" \
  -d '{"business_id":"biz_utkal"}' http://localhost:3000/api/session
curl -b jar "http://localhost:3000/api/dashboard?tick=1"
```

Machine routes that take a GitHub OIDC token (`/api/cron/tick`, `/api/evals/run`) and the webhooks skip this check.

## Build

### `tsc --noEmit` fails with "Cannot find name 'PageProps'"

Some pages type their props with Next.js's generated `PageProps<"/route">` helper (for example [`src/app/cluster/[token]/page.tsx`](../src/app/cluster/[token]/page.tsx)). Those types exist only after Next.js generates them. Run the same steps as CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):

```bash
pnpm exec next typegen
pnpm exec tsc --noEmit
```

`pnpm build` and `pnpm dev` generate them as well. `scripts/verify.sh` runs every CI step in order.

### A test fails after changing the ladder or the simulation

`tests/benchmark.test.ts` compares `results/ladder-benchmark.json` with what the code now produces. If the change is intended, regenerate and commit the results:

```bash
pnpm bench:ladder
git diff results/
```

### `pnpm start` stops with "SESSION_SECRET must be set in production"

In production mode the app refuses to sign sessions or verify payment events with a made-up secret ([`src/lib/auth.ts`](../src/lib/auth.ts), [`src/lib/payments.ts`](../src/lib/payments.ts)). Set both secrets, 32 or more random bytes each:

```bash
export SESSION_SECRET="$(openssl rand -hex 32)"
export PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)"
pnpm start
```

The Render Blueprint generates both. The Dockerfile comment and `scripts/verify.sh` pass them with `-e`.

## Deploy

### The live site is up but `/api/health` says `"db": false`

`/api/health` always answers 200 while the process runs, so a slow database never blocks a deploy; `db` says whether Postgres answered within 3 seconds ([`src/app/api/health/route.ts`](../src/app/api/health/route.ts)). On Render, the web service runs in Singapore and the database in Oregon. Internal hostnames resolve only inside one region, so the app connects to the external TLS endpoint (`PGHOST` plus `PGHOST_SUFFIX`, `.oregon-postgres.render.com`), and the database's `ipAllowList` in `render.yaml` admits only Render Singapore's outbound ranges (`74.220.52.0/24`, `74.220.60.0/24`). If Render changes those ranges, or the service moves region, update the allow list. The same list is why you cannot connect to that database from your own machine unless you add your address in the Render dashboard.

### Payment webhook returns 401 "Invalid signature"

`/api/webhooks/payment` checks `X-Bakaya-Signature`, the hex HMAC-SHA256 of the raw request body with `PAYMENT_WEBHOOK_SECRET`, before parsing ([`src/app/api/webhooks/payment/route.ts`](../src/app/api/webhooks/payment/route.ts)). Common causes:

- The sender and the server use different secrets. In local development without `PAYMENT_WEBHOOK_SECRET`, the server makes a random secret per process, so an outside signature can never match. Set the variable.
- The body was re-serialised after signing (pretty-printed, keys reordered, a trailing newline added). Sign and send the exact same bytes.

```bash
body='{"event":"payment_link.paid","pay_token":"TOKEN","amount":1000,"mode":"test","reference":"test-1"}'
sig=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$PAYMENT_WEBHOOK_SECRET" -hex | sed 's/^.* //')
curl -s -H "content-type: application/json" -H "X-Bakaya-Signature: $sig" -d "$body" http://localhost:3000/api/webhooks/payment
```

### Razorpay or WhatsApp webhook returns 503 or 401

- **503 "Webhook not configured".** `RAZORPAY_WEBHOOK_SECRET` or `WHATSAPP_APP_SECRET` is not set on the server.
- **401 "Invalid signature".** The secret on the server differs from the one in the Razorpay dashboard (`X-Razorpay-Signature`) or the Meta app (`X-Hub-Signature-256`, `sha256=` plus hex).
- **403 on Meta's verification `GET`.** `hub.verify_token` does not match `WHATSAPP_VERIFY_TOKEN`.

### The "Evals" workflow fails with 503 "No extraction model is configured on this service"

`POST /api/evals/run` refuses a model run when the deployed service has no Claude, Evon or Sarvam chat key, because it would only measure the fallback under the model's name ([`src/app/api/evals/run/route.ts`](../src/app/api/evals/run/route.ts)). Set a key on the service, or run `pnpm eval:intake --mode rules` locally for the offline extractor.
