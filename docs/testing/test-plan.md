# Test plan

What Bakaya tests, how to run the tests, and what is not tested yet.

The suite has 64 test files with 540 tests, all passing (`Test Files 64 passed (64)`, `Tests 540 passed (540)` from `pnpm test` on 13 Dec 2026, about 5 seconds). Every test is a unit test of a pure function or a small module in `src/lib/`; none needs a network, an API key or a database server.

## Test inventory

| Level | Tool | Location | What it covers |
| --- | --- | --- | --- |
| Unit | Vitest 5 | `tests/*.test.ts` (64 files) | Legal engine, ladder, extraction, guards, exports, buyer pages, providers; grouped below |
| Public evals | Vitest and `/api/evals` | `src/lib/evals.ts`, `tests/evals.test.ts` | 23 legal cases against hand-worked values ([RESULTS.md](../RESULTS.md)) |
| Benchmark reproduction | Vitest and `pnpm bench:ladder` | `tests/benchmark.test.ts`, `results/ladder-benchmark.json` | The committed ladder benchmark matches the code |
| Extraction eval | `pnpm eval:intake`, "Evals" workflow | `scripts/eval-intake.ts`, `data/intake/` | 250 held-out voice-note transcripts, field by field |
| Guard lab | Browser or `POST /api/lab/run` | `src/lib/guard-lab.ts`, `tests/lab-runner.test.ts` | 14 attacks against the real code in a throwaway sandbox |
| Container smoke test | Docker in CI | `Dockerfile`, `.github/workflows/ci.yml` | The image starts on PGlite and `/api/health` reports `"db": true` |
| End to end | none | none | Not tested yet (see below) |

Vitest is configured in [`vitest.config.ts`](../../vitest.config.ts): it runs `tests/**/*.test.ts` in the Node environment and maps the `@` alias to `src/`. Each file runs in its own worker.

### Unit tests by area

| Area | Files | What they check |
| --- | --- | --- |
| Legal engine | `legal.test.ts` (26 tests), `evals.test.ts`, `balance.test.ts`, `gst-interest.test.ts`, `limitation.test.ts`, `case-clock.test.ts`, `legal-wording.test.ts`, `supply-kind.test.ts`, `retention.test.ts` | s.15 due dates and the 45-day cap, s.16 compound interest with monthly rests and pro rata days, part payments, credit notes, retention, settlement, GST on interest, the limitation clock and s.19 cash proviso, the 2026 case clock, s.43B(h) and s.23 wording, works contracts |
| Ladder, nudges and outreach | `nudges.test.ts`, `consolidate.test.ts`, `experiments.test.ts`, `worklist.test.ts`, `date-words.test.ts`, `thread.test.ts`, `activity.test.ts` | Deadline nudges on the buyer's clock, one combined message per buyer, the reminder wording experiment, the Collect today ranking, relative promise dates ("in five days"), the buyer thread and activity feed |
| Settling and negotiation | `negotiate.test.ts`, `offer.test.ts`, `disputes.test.ts`, `autopay.test.ts`, `tds.test.ts`, `owner-payment.test.ts`, `options.test.ts` | Instalment plans inside the owner's limits, settlement offers, disputes and credit notes, UPI AutoPay notices and the ₹15,000 approval mark, TDS detection, payments recorded in the owner chat, the "Get paid now?" comparison |
| Extraction and intake | `extract-rules.test.ts`, `intake-eval.test.ts`, `try-sale.test.ts`, `csv-import.test.ts`, `owner-chat.test.ts` | The offline rules extractor in four languages and two scripts, intake scoring, the landing page try-it preview, CSV and Tally import parsing, owner chat confirmations ("HAAN" and its equivalents) |
| Model guards and privacy | `wording-guard.test.ts`, `redact.test.ts`, `privacy.test.ts`, `lab-runner.test.ts`, `audit-chain.test.ts`, `oidc.test.ts`, `whatsapp-inbound.test.ts`, `wa-media.test.ts`, `attachments.test.ts` | Model wording must keep every placeholder and write no amount, link, number or date of its own; personal data is masked before any model call and restored after; buyer erasure keeps claim records; guard lab execution and sandbox clean-up; the audit hash chain detects edits and deletions; GitHub OIDC claims for the cron; WhatsApp inbound parsing and STOP/START; disguised uploads |
| Providers | `gnani.test.ts` (17 tests), `gnani-pacing.test.ts`, `provider-fallback.test.ts` | Gnani speech requests, voice consent, request pacing and the daily quota, the outage cooldown and the fall-through to Sarvam |
| Exports and filings | `tally.test.ts`, `gstr1.test.ts`, `msme1.test.ts`, `einvoice.test.ts`, `print.test.ts`, `odr-bundle.test.ts`, `reconcile.test.ts` | Tally XML, GSTR-1 JSON and CSV, MSME-1 half-years, e-invoice QR checks, printable documents (with HTML escaping), the ODR filing bundle checklist, bank statement parsing for SBI, HDFC, ICICI, Axis and Kotak layouts and match proposals |
| Buyer pages and portal | `ap-portal.test.ts`, `buyer-ask.test.ts`, `buyer-balance.test.ts`, `buyer-i18n.test.ts`, `buyer-profile.test.ts`, `credit.test.ts` | The accounts-payable portal and payment advice, buyer questions on the pay page, buyer balances, buyer pages in four languages, buyer profiles and grades, credit checks |
| Owner views and reports | `ask.test.ts` (16 tests), `insights.test.ts` (19 tests), `ageing.test.ts`, `reports.test.ts`, `owner-i18n.test.ts`, `cluster.test.ts` | Ask Bakaya tools, buyer-side deadlines and costs, ageing buckets, the 12-month collection report (DSO, CEI), owner screens in three languages, the cluster view's 3-member naming rule |
| Simulation and benchmark | `simulate.test.ts`, `benchmark.test.ts` | The outcome simulation is deterministic per seed; the committed `results/ladder-benchmark.json` matches the code; a baseline the ladder does not beat stays in the comparison |
| Schema, seed and API contract | `schema.test.ts`, `seed.test.ts`, `openapi.test.ts` | The database schema, the seeded demo ledgers, and an OpenAPI document that lists every route and method and nothing else |

## How to run

```bash
pnpm install --frozen-lockfile
pnpm test                          # all unit tests, about 5 seconds
pnpm exec vitest run tests/legal.test.ts   # one file
pnpm exec vitest                   # watch mode
```

Other checks:

```bash
pnpm lint                          # ESLint (eslint.config.mjs)
pnpm exec next typegen && pnpm exec tsc --noEmit   # typecheck; typegen first
pnpm bench:ladder                  # regenerate results/ladder-benchmark.{json,md}
pnpm eval:intake --mode rules      # offline extractor on the 250 held-out notes
pnpm eval:intake --mode production # model path; needs keys in .env.local
pnpm build                         # production build
```

## CI

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) runs on every pull request and every push to `main`, in two jobs:

- **Lint, typecheck, tests and build**, on Node 22: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm exec next typegen`, `pnpm exec tsc --noEmit`, `pnpm test`, then `pnpm bench:ladder` followed by `git diff --exit-code results/ladder-benchmark.json` (the committed benchmark must reproduce), then `pnpm build`.
- **Docker image builds and serves /api/health**: builds the `Dockerfile`, runs it with the variables from `.env.example` plus generated `SESSION_SECRET` and `PAYMENT_WEBHOOK_SECRET`, and waits up to two minutes for `/api/health` to report `"db": true`.

[`.github/workflows/evals.yml`](../../.github/workflows/evals.yml) ("Evals") runs the voice-note extraction eval on the deployed service with its real keys and stores the result shown on `/api/evals`. It is started by hand only, because a full run uses a large share of Gnani's daily token quota. It authenticates with a GitHub OIDC token; there is no shared secret.

`scripts/verify.sh` runs the same checks on a local machine in one command: install, lint, typecheck, tests, the benchmark reproduction, build and the Docker health check (`SKIP_DOCKER=1` skips the last).

The [API reference](../../API.md) lists the routes that `tests/openapi.test.ts` keeps in step with the OpenAPI document.

## Not tested yet

- **No browser end-to-end tests.** No Playwright or similar suite drives the pages; the guided tour, the call screen and the buyer pages are checked by hand.
- **No component tests for the React UI.** Files under `src/components/` and `src/app/**/page.tsx` have no tests; only the pure logic they call in `src/lib/` does.
- **API routes are not called in tests.** Route handlers in `src/app/api/` are covered through the functions they call and the OpenAPI route list, not by HTTP requests against a running server. The Docker job checks only `/api/health`.
- **Speech recognition is not in the extraction eval.** The eval uses generated transcripts, not recorded speech, and starts after speech to text, so recognition errors and latency are not in those numbers. Real voice notes from suppliers with hand-checked targets are the next step.
- **The extraction dataset is generated from sentence patterns.** The rules extractor's 250 of 250 shows it covers those sentence patterns, not that it reads free speech.
- **No real WhatsApp delivery.** Messages are stored and shown, not sent; Meta approval of message formats and delivery through the WhatsApp Cloud API are untested.
- **No real calls or payments.** Calls run in the browser and payments are test mode. Razorpay is covered only by signature checks and event parsing.
- **The ladder benchmark is a simulation.** Buyer behaviour is assumed; no merchant has used Bakaya on real invoices yet.
- **Gnani and Sarvam are not called live in tests.** Provider tests use stubbed `fetch`; a live run happens only through the manual Evals workflow.
- **No load or concurrency tests.** Rate limits are in memory on one instance and are not exercised under load.
