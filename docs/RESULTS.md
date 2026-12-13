# Measured results

What Bakaya has measured, where each number comes from, and how to rerun it. Every number here is also on [/api/evals](https://bakaya.pallabdas.me/api/evals), with the records behind it in [`?format=json`](https://bakaya.pallabdas.me/api/evals?format=json). Misses are listed, not hidden.

The page is built by [`src/app/api/evals/route.ts`](../src/app/api/evals/route.ts). It computes the legal cases and the offline extractor live on every load, reads the latest model-backed extraction run from the `eval_runs` table, and reads the committed ladder benchmark from [`results/ladder-benchmark.json`](../results/ladder-benchmark.json).

## Judge it in two minutes

No account needed. On the [landing page](https://bakaya.pallabdas.me/), the "Judge it in two minutes" strip opens a private sandbox copy of the demo business and goes straight to each stop. The stops are defined in [`src/components/landing/judge-strip.tsx`](../src/components/landing/judge-strip.tsx).

| Stop | What to do | What you should see |
|---|---|---|
| 1. Run the guided demo | Click through the 7 steps on the dashboard | A spoken sale becomes an invoice; the clock jumps; reminders go out one per buyer; a promise breaks; the letter and ODR application are ready; the buyer pays |
| 2. Tell Bakaya a sale | **Inbox → You ↔ Bakaya**, tap the sample sale, then **HAAN** | A draft invoice card in the owner's language, then a real invoice with the s.15 due date; questions answered from the ledger |
| 3. Get paid on a call | **Start the call** → **Send pay link now** → open the buyer's pay page → pay | The agent confirms the payment in the buyer's language while the call is live; a Paid stamp appears |
| 4. See the money | Opens **Reports** | Twelve months of DSO and collection effectiveness; from there, **Buyers** shows grades and credit checks, and **Collect today** on the ledger shows ranked actions with reasons |
| 5. Be the buyer | Opens the buyer portal | Every open invoice in the buyer's language, interest so far, pay several in one tap, schedule payment, send payment advice, UPI AutoPay, export for their books, the buyer's own data |
| 6. Watch it say no | Opens [/lab](https://bakaya.pallabdas.me/lab) → **Run all** | 14/14 attacks blocked (personal data masked before any model call, prompt injection, a model writing its own amount, forged webhook, another tenant's data, an edited audit log, STOP, negotiation past limits, a disguised file upload, an erasure request mid-claim, and more), each with evidence |
| 7. Check the law | Opens [/api/evals](https://bakaya.pallabdas.me/api/evals) | 23/23 legal cases pass (due dates, s.16 interest including retention, eligibility, GSTIN, case clock, limitation including the s.19 cash proviso), computed live against hand-worked values; voice-note extraction measured on the deployed service with every miss listed; the ladder against chasing by hand over 30 seeded runs |

Two more things to try once you are in the sandbox:

- **Agent at work.** On the dashboard press **+7 days**. A "While you were away" panel lists reminders sent in four languages, replies read, missed promises, payments and follow-ups ([`src/components/app/away-sheet.tsx`](../src/components/app/away-sheet.tsx)).
- **Get paid now?** On an invoice page, compare keep chasing, waive interest, TReDS and the MSE council in rupees and days ([`src/components/invoice/options-panel.tsx`](../src/components/invoice/options-panel.tsx)).

The strip also shows which AI providers are live right now, read from `/api/config`. When one is not connected, a built-in fallback runs and the money and law are unaffected.

## Legal engine: 23 of 23 cases

The cases live in [`src/lib/evals.ts`](../src/lib/evals.ts) (`legalEvals`). Each one calls the same function the product uses (`statutoryDueDate`, `statutoryInterest`, `interestWithPayments`, `checkEligibility`, `isValidGstin`, `caseClock`, `limitationClock`) and compares the answer with a value worked out by hand, with the arithmetic shown.

| Group | Cases |
|---|---|
| Due date (s.15) | 4 |
| Interest (s.16), including part payment, credit note and retention | 8 |
| Eligibility | 3 |
| GSTIN validation | 2 |
| Case clock (2026 amendment, as reported) | 3 |
| Limitation (Limitation Act, 1963), including the s.19 cash proviso | 3 |

`tests/evals.test.ts` fails if any case fails, so the same cases run in CI on every pull request.

**Rerun:** `pnpm test`, or open `/api/evals` on a running server.

## Voice note to invoice, on the deployed service

250 held-out notes in Hindi, Odia, Bengali and English, native script and romanised, run one at a time through the same path an owner uses (`POST /api/evals/run`, started by the "Evals" GitHub workflow). A note counts only if the buyer, every quantity and rate, the subtotal, GST, delivery date and due date are all right. Scoring is in [`src/lib/intake-score.ts`](../src/lib/intake-score.ts); the dataset is built from fixed seeds by [`scripts/build-intake-dataset.ts`](../scripts/build-intake-dataset.ts) into `data/intake/`.

| | Notes | Fully correct |
|---|---|---|
| All | 250 | 224 (90%, 95% CI 85 to 93%) |
| English | 32 | 32 (100%) |
| Hindi | 80 | 72 (90%) |
| Odia | 65 | 58 (89%) |
| Bengali | 73 | 62 (85%) |

These figures are from run `eval_2acd0ca0243fcd7f` (model `evon-v3.5`, 12 Dec 2026), as stored on the deployed service and served at `/api/evals?format=json`. That run is held in the production database, not in a committed file under `results/`.

### Reliability in the same run

Gnani's Evon model did not answer 207 of the 250 notes: the key allows one request a second and 100,000 tokens a day, and the run hit both limits. The offline extractor drafted every one of those notes, and no note was left without a draft. When Evon did answer, 17 of 43 notes were fully right. Most misses were dates left empty and a GST rate the speaker never said.

Since then, Gnani calls are paced to the plan's rate (`takeGnaniSlot` in [`src/lib/gnani.ts`](../src/lib/gnani.ts)), Evon is skipped once the daily quota is spent (until midnight IST), and code checks the model's dates and GST. Replaying the 43 stored Evon answers through that check gives 37 of 43.

Evon's median latency was 1.5 s and p95 1.8 s. The offline extractor takes under 0.1 s (its committed run in `results/intake-eval-rules.md` reports p50 and p95 of 0 ms).

**Rerun:** start the "Evals" workflow by hand ([`.github/workflows/evals.yml`](../.github/workflows/evals.yml)). It authenticates with a GitHub OIDC token, calls `POST /api/evals/run` in ten batches of 25, and the result appears on `/api/evals`. It is manual only, because a full run uses a large share of Gnani's daily token quota. Locally, `pnpm eval:intake --mode production` (or `--mode model`) runs the same eval with the keys in `.env.local` and writes `results/intake-eval.md` and `results/intake-eval.json`.

## Offline fallback

With no model at all, the rules extractor ([`src/lib/extract-rules.ts`](../src/lib/extract-rules.ts)) gets 250 of 250 held-out notes fully right (95% CI 98 to 100%), as committed in [`results/intake-eval-rules.md`](../results/intake-eval-rules.md). It is also scored live on every load of `/api/evals`.

It was tuned on the training split, but both splits come from the same sentence templates, so this shows it covers them. It does not show accuracy on free speech.

**Rerun:** `pnpm eval:intake --mode rules`. No network or keys are needed. It rewrites `results/intake-eval-rules.md` and `results/intake-eval-rules.json`.

## Reminder ladder against chasing by hand (simulation)

Each row is 30 seeded runs of 400 invoices through the real ladder offsets and the real s.15/s.16 rules ([`src/lib/simulate.ts`](../src/lib/simulate.ts), scenarios in [`src/lib/benchmark.ts`](../src/lib/benchmark.ts)). Both arms get the same random draws for each invoice. Buyer behaviour is assumed, so this is not field data. Intervals are 95% intervals for the mean over runs.

| Assumptions | Value collected within 90 days: by hand | Ladder | Difference, pts (95% CI) | Runs ladder ahead / behind | Owner steps per invoice: by hand | Ladder |
|---|---|---|---|---|---|---|
| Default | 61.2% | 87.4% | +26.1 (25.0 to 27.2) | 30 / 0 | 1.9 | 0.6 |
| Owner follows up every week | 90.5% | 87.4% | -3.1 (-3.7 to -2.5) | 1 / 29 | 3.6 | 0.6 |
| Polite messages rarely work | 51.1% | 82.9% | +31.7 (30.6 to 32.9) | 30 / 0 | 2.3 | 0.8 |
| Polite messages usually work | 68.7% | 87.6% | +18.9 (17.7 to 20.0) | 30 / 0 | 1.7 | 0.6 |
| Many chronic non-payers | 53.3% | 74.8% | +21.5 (20.8 to 22.2) | 30 / 0 | 2.5 | 1.0 |
| No stretchers or chronic payers | 76.8% | 99.5% | +22.8 (21.8 to 23.7) | 30 / 0 | 1.2 | 0.1 |

Owner steps: chasing by hand, every follow-up is the owner's own message or call. With the ladder, messages go out by themselves and only calls, demand letters and case packets wait for the owner's approval.

A diligent owner who personally follows up every week still collects slightly more in this model. The ladder gets within about 3 points of that owner with a sixth of the owner's steps. Change the assumptions at [/simulate](https://bakaya.pallabdas.me/simulate).

**Rerun:** `pnpm bench:ladder` ([`scripts/bench-ladder.ts`](../scripts/bench-ladder.ts)) rewrites `results/ladder-benchmark.json` and `results/ladder-benchmark.md`. `tests/benchmark.test.ts` fails if the committed JSON drifts from what the code produces, and `scripts/verify.sh` reruns the benchmark and checks that the file is unchanged.

## Guard lab: 14 of 14 attacks blocked

[/lab](https://bakaya.pallabdas.me/lab) runs 14 attacks ([`src/lib/guard-lab.ts`](../src/lib/guard-lab.ts)) through the product's real code in a throwaway copy of the demo business, then deletes the copy. Each result shows the evidence the code returned.

**Rerun:** open `/lab` and press **Run all**, or call `POST /api/lab/run` (see [API.md](../API.md)).

## See also

- [LEGAL.md](LEGAL.md) for the rules the legal cases check.
- [PROVIDERS.md](PROVIDERS.md) for the models in the extraction run and the fallback order.
- [testing/test-plan.md](testing/test-plan.md) for the unit tests and what CI runs.
