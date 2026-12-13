# Judge guide

Each judging area, the command or file that shows it, and what you should see. Commands run from the repository root on a clean checkout. No API keys are needed: without them every model step uses its offline fallback and the money and law are computed the same way.

## Fastest path

| Time | What to do | What you should see |
| --- | --- | --- |
| 1 minute | Open [bakaya.pallabdas.me](https://bakaya.pallabdas.me/) and click "Open the demo" | A private sandbox of a handloom business in Odisha with a 7-step guided demo on the ledger |
| 2 minutes | Open [/lab](https://bakaya.pallabdas.me/lab) and press "Run all" | 14 of 14 attacks blocked, each with the evidence |
| 1 minute | Open [/api/evals](https://bakaya.pallabdas.me/api/evals) | 23 of 23 legal cases pass, live; voice-note extraction results with every miss listed |
| About 10 minutes | `scripts/verify.sh` | Every CI check on your machine, ending with `All checks passed.` |

`scripts/verify.sh` needs Node 22 with corepack (pnpm 10.18), git, and Docker for the last step (`SKIP_DOCKER=1` skips it).

## The guided demo

The ledger opens with a seven-step guided demo. [docs/RESULTS.md](docs/RESULTS.md) has the full list of stops from the landing page strip, including the call where the buyer pays.

| Step | What you should see |
| --- | --- |
| 1. Speak a sale | A spoken sentence becomes a GST invoice with the s.15 due date and a pay link |
| 2. Let 35 days pass | The demo clock jumps; reminders go out, one combined message per buyer, in the buyer's language |
| 3. The buyer promises a date | The reply is read and the promise recorded |
| 4. The promise is broken | The ladder moves on and the interest keeps running |
| 5. Draft the demand letter | A letter filled by code, waiting for the owner's approval |
| 6. Prepare the ODR filing | The statement of claim, interest working, evidence log and a ZIP bundle |
| 7. The buyer pays | A signed payment event marks the invoice paid and stops the ladder |

## Scoring areas

| Area | Evidence | Command or file | Expected result |
| --- | --- | --- | --- |
| Use case | Indian micro and small suppliers wait months for payment that the MSMED Act says is due in 45 days, and the official channel is hard to use | [README](README.md), [docs/LEGAL.md](docs/LEGAL.md) | |
| Sponsor integration: Prune | Every Claude call goes through the Prune gateway with customer, feature and run ids and a per-invoice budget; receipts are stored per AI event | `src/lib/claude.ts`, [docs/PROVIDERS.md](docs/PROVIDERS.md) | The ledger card "AI cost per recovery" |
| Sponsor integration: Gnani | Speech to text, text to speech, owner voice cloning with consent, and Evon structured text, with a cooldown and Sarvam fallback | `src/lib/gnani.ts`, `src/lib/voice.ts`, `src/lib/evon.ts`, `tests/gnani.test.ts`, `tests/provider-fallback.test.ts` | `/api/config` shows each Gnani flag and the fallback order |
| Most secure build | Tenant isolation, CSRF checks, rate limits, signed webhooks, CSP, personal data masked in text prompts to models, hash-chained audit log | [docs/security/threat-model.md](docs/security/threat-model.md), [/lab](https://bakaya.pallabdas.me/lab) | 14 of 14 attacks blocked |
| Originality | The model never writes an amount or a date: code computes every rupee from the statute and fills placeholders, then rejects wording that drops one | `src/lib/legal.ts`, `src/lib/agent.ts`, `tests/wording-guard.test.ts` | |
| Results | Voice-note extraction on the deployed service, the offline fallback, and the reminder ladder against chasing by hand | [docs/RESULTS.md](docs/RESULTS.md), [/api/evals](https://bakaya.pallabdas.me/api/evals) | 224 of 250 notes fully right in production mode; ladder +26.1 points in 30 of 30 seeded runs (simulation) |
| Results reproduce | The ladder benchmark is regenerated from the code and compared with the committed report | `pnpm bench:ladder && git diff --exit-code results/ladder-benchmark.json` | No diff |
| Tests | 64 Vitest files across the legal engine, ladder, extraction, guards, exports and portal | `pnpm test` | All tests pass (540 on 13 December 2026) |
| Frontend | Lint, typecheck and production build | `pnpm lint`, `pnpm exec next typegen && pnpm exec tsc --noEmit`, `pnpm build` | 0 lint errors; no type errors; build succeeds |
| Deployment | Render blueprint, Docker image, example environment | [`render.yaml`](render.yaml), [`Dockerfile`](Dockerfile), [`.env.example`](.env.example) | The container serves `/api/health` with `"db":true` |
| CI | Every push to `main` and every pull request | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | `check`: lint, typecheck, tests, benchmark reproduce, build. `docker`: image build and health check |
| Documentation | Index of every guide | [docs/README.md](docs/README.md) | |
| License | MIT | [`LICENSE`](LICENSE), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | |

## Known limits

The [README](README.md#known-limits) lists them. In short: no merchant has used Bakaya on real invoices yet, so recovery numbers come from a simulation, and WhatsApp messages, calls and payments run simulated or in test mode until a supplier connects their own accounts.
