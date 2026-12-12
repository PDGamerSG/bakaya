# Ladder benchmark (simulation)

Each scenario runs 30 seeded simulations of 400 invoices through the real ladder offsets and the real s.15/s.16 rules (src/lib/simulate.ts). Both arms get the same random draws for each invoice. Buyer behaviour is assumed, so this is not field data. Intervals are 95% intervals for the mean over runs.

| Scenario | Value collected in 90 days: by hand | ladder | difference (pts) | Runs ladder ahead / behind | Owner steps per invoice: by hand | ladder |
|---|---|---|---|---|---|---|
| Default assumptions | 61.2% | 87.4% | +26.1 (25 to 27.2) | 30 / 0 | 1.9 | 0.6 |
| Owner chases every week | 90.5% | 87.4% | -3.1 (-3.7 to -2.5) | 1 / 29 | 3.6 | 0.6 |
| Polite messages rarely work | 51.1% | 82.9% | +31.7 (30.6 to 32.9) | 30 / 0 | 2.3 | 0.8 |
| Polite messages usually work | 68.7% | 87.6% | +18.9 (17.7 to 20) | 30 / 0 | 1.7 | 0.6 |
| Many chronic non-payers | 53.3% | 74.8% | +21.5 (20.8 to 22.2) | 30 / 0 | 2.5 | 1 |
| No stretchers or chronic payers | 76.8% | 99.5% | +22.8 (21.8 to 23.7) | 30 / 0 | 1.2 | 0.1 |

Owner steps: chasing by hand, every follow-up is the owner's own message or call; with the ladder, messages go out by themselves and only calls, demand letters and case packets wait for the owner's approval.
