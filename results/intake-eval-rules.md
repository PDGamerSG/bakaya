# Intake extraction eval: rules fallback

Mode: `rules` · held-out records: 250 · run 2026-12-12T21:24:58.634Z

**All fields exact: 250/250 (100%, 95% CI 98–100%).** Errors: 0. Latency p50 0 ms, p95 0 ms. Answered by: rules 250.

| Group | n | buyer | item_count | quantities | rates | subtotal | gst | delivery_date | due_date | all |
|---|---|---|---|---|---|---|---|---|---|---|
| overall | 250 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Bengali | 73 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| English | 32 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Hindi | 80 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Odia | 65 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Bengali · native | 36 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Bengali · romanised | 37 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| English · english | 32 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Hindi · native | 44 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Hindi · romanised | 36 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Odia · native | 31 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |
| Odia · romanised | 34 | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% |

"all" = every field exact on the same record. Subtotal is recomputed in code from extracted quantity × rate. Due date is the agreed date, or delivery date + credit days.

The rules extractor runs with no network. It is what an owner gets when every model call fails. The owner sees the draft and a question for anything it could not read before an invoice is created. It was tuned on the training split only, but both splits are generated from the same sentence templates, so a high score here shows it covers those templates, not that it reads free speech.

## Misses (0)

None.
