# Bakaya intake dataset

Spoken-style descriptions of a sale by a small Indian supplier, paired with the invoice fields they should produce. Built for the **Best Use of Adaption** track: a dataset to adapt or fine-tune a small open model for Indic voice-note-to-invoice extraction, and to compare it against Claude Haiku on the same held-out set.

## Files

| File | Records | Use |
|---|---|---|
| `train.jsonl` | 1,000 | Training records with targets |
| `test.jsonl` | 250 | Held-out evaluation set. Never train on it |
| `train.chat.jsonl` | 1,000 | Same training records in chat format (`system`, `user`, `assistant` JSON) for fine-tuning platforms |

| `train.adaption.jsonl` | 1,000 | Same training records with a single `chat` column, for Adaption (`column_mapping: { chat: "chat" }`) |

Regenerate with `pnpm dataset [count] [seed]`. Output is deterministic for a given seed (default 1,250 records, seed 2026). AutoScientist instruction runs need at least 1,000 rows, which the training split meets.

## Coverage

Seven language and script styles, evenly spread:

- Hindi in Devanagari, and romanised Hinglish (with Indian number words such as *pandrah sau*, *dedh sau*)
- Odia in Odia script, and romanised Odia-English
- Bengali in Bengali script, and romanised Bengali-English
- Indian English

Each record varies the buyer, one or two line items (eight product families across handloom, fabrication, packaging, cashew, terracotta, brass), units (pieces, kg), GST (none, 5, 12, 18%), delivery date (today, yesterday, two days ago, last week) and credit period (none, 15, 30, 45, 60 days). About 30% also say a total, so the arithmetic check has something to confirm. Credit periods over 45 days are kept on purpose: the extractor must report what was said, and the legal engine then caps the due date at 45 days.

## Record schema

```json
{
  "id": "intake-0092",
  "language": "hi-IN",
  "style": "native",
  "today": "2026-12-12",
  "utterance": "दो दिन पहले Puri Saree Emporium को 250 पीस प्रिंटेड कार्टन, 18 रुपये पीस के भाव से …",
  "target": {
    "buyer_name": "Puri Saree Emporium",
    "items": [{ "description": "printed cartons", "qty": 250, "unit": "pcs", "rate": 18 }],
    "gst_rate": 18,
    "delivery_date": "2026-12-10",
    "agreed_credit_days": 60,
    "agreed_due_date": "2027-02-08",
    "subtotal": 8100
  }
}
```

## Adaption pipeline

`scripts/adaption.ts` drives the Adaption API (`https://api.prod.adaptionlabs.ai/api/v1`, Bearer `ADAPTION_API_KEY`):

```bash
pnpm adaption upload                      # initiate → PUT → complete; prints dataset_id
pnpm adaption adapt <dataset_id> --estimate
pnpm adaption adapt <dataset_id>          # dedupe + prompt rephrase
pnpm adaption models
pnpm adaption train <dataset_id> [model]  # AutoScientist instruction fine-tune
pnpm adaption run <run_id>
```

Run ids are appended to `data/intake/adaption-runs.json`. A trained model downloads as a LoRA checkpoint (`GET /autoscientist/{id}/download`). Adaption's docs show no hosted inference for it, so the comparison with Claude runs offline with the eval harness.

## Evaluation

`pnpm eval:intake` runs the production extraction path (model call plus the arithmetic checks in code) on `test.jsonl` and writes `results/intake-eval.md`: per-field exact-match accuracy (buyer, item count, quantities, rates, subtotal, GST, delivery date, due date, all fields) overall and per language and style. Set `EXTRACT_MODEL` to compare models.

## Limits

The utterances are generated from templates, not recorded speech, so they are cleaner than real ASR output. Next step: record real voice notes from suppliers, run them through Sarvam STT, and add the transcripts with hand-checked targets. All businesses and amounts are fictional.
