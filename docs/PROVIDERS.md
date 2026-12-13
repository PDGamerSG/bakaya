# Models and providers

Which model does which job, the order Bakaya falls back in when a provider fails, and how the sponsor integrations work. Every model step has a deterministic fallback, so money and law never depend on a provider being up. For the environment variables themselves, see [CONFIGURATION.md](CONFIGURATION.md).

## Models by job

| Job | Provider | Model | Where |
|---|---|---|---|
| Speech to text | Gnani, then Sarvam | `prisma-v3.0`, `saaras:v4` | [`src/lib/speech.ts`](../src/lib/speech.ts) |
| Text to speech | Gnani, then Sarvam | `timbre-v3.0`, `bulbul:v4-flash` | [`src/lib/speech.ts`](../src/lib/speech.ts) |
| Owner voice for reminders and calls | Gnani | `vachana-vc-v1` | [`src/lib/speech.ts`](../src/lib/speech.ts) |
| Text fallback for extraction, reminders, reply classification and call turns | Gnani, then Sarvam | `evon-v3.5`, `sarvam-105b` | [`src/lib/evon.ts`](../src/lib/evon.ts), [`src/lib/sarvam.ts`](../src/lib/sarvam.ts) |
| Voice note to invoice, photo of a bill, reminder wording, reply classification, daily briefing | Claude | `claude-haiku-5-5` (override with `EXTRACT_MODEL`) | `MODELS.extract`, [`src/lib/claude.ts`](../src/lib/claude.ts) |
| Live call turns, Ask Bakaya | Claude | `claude-sonnet-5-5` | `MODELS.agent`, [`src/lib/claude.ts`](../src/lib/claude.ts), [`src/lib/ask.ts`](../src/lib/ask.ts) |
| Demand letter courtesy line | Claude | `claude-opus-5-5` | `MODELS.legal`, [`src/lib/claude.ts`](../src/lib/claude.ts) |
| Second opinion on extraction | Featherless | `Qwen/Qwen2.5-7B-Instruct` (override with `FEATHERLESS_MODEL`) | [`src/lib/featherless.ts`](../src/lib/featherless.ts) |
| LLM gateway, cost receipts | **Prune** | all Claude calls | [`src/lib/claude.ts`](../src/lib/claude.ts) |

`GET /api/config` lists the Claude models in use under `models` and which providers are switched on under `providers`. It never returns keys.

## Fallback order

`/api/config` reports the order each job tries, under `fallbacks`. Each step is skipped when it is not configured.

| Job | Order |
|---|---|
| Speech to text | Gnani, Sarvam |
| Text to speech | Gnani, Sarvam, text without audio |
| Structured text (extraction, wording, reply classification, call turns) | Claude, Gnani Evon, Sarvam, rules and fixed wording |

Claude itself is tried through Prune first when `PRUNE_API_KEY` is set, then directly through the Anthropic API when `ANTHROPIC_API_KEY` is set (`connections`, [`src/lib/claude.ts`](../src/lib/claude.ts)). Structured jobs go through `agentJson`, which masks personal data before any model sees it ([`src/lib/redact.ts`](../src/lib/redact.ts)) and then walks Claude, Evon and Sarvam in turn. When all three fail, the caller uses the rules extractor ([`src/lib/extract-rules.ts`](../src/lib/extract-rules.ts)), the fixed wording in four languages ([`src/lib/templates.ts`](../src/lib/templates.ts)) or the keyword classifier.

The model never writes a number. Wording comes back with placeholders such as `{AMOUNT}`, `{DUE}` and `{INTEREST}`, and code fills them from the database and rejects output that drops one ([`src/lib/wording-guard.ts`](../src/lib/wording-guard.ts)).

## Gnani

Set `GNANI_API_KEY` on the server. Bakaya sends it as `X-API-Key-ID` to `https://api.vachana.ai` ([`src/lib/gnani.ts`](../src/lib/gnani.ts)). The four flags `gnani_stt`, `gnani_tts`, `gnani_llm` and `gnani_voice_clone` in `/api/config` show configuration. They do not probe the service. A cloning access denial disables that flag for five minutes.

| Model | Where Bakaya uses it | Fallback |
|---|---|---|
| [Prisma](https://docs.gnani.ai/api/STT/speech-to-text.md) `prisma-v3.0` | Invoice notes, owner questions, buyer call audio and spoken consent. Unknown languages use `indic-auto`. The transcript includes the detected language when available. `transcribe` requests digits. Buyer names and recent item descriptions from the same business guide spelling (sent as `keyterms`). | Sarvam `saaras:v4` on failure or for Odia. Type the input if speech is unavailable. Consent requires audio. |
| [Timbre](https://docs.gnani.ai/api/TTS/tts-inference.md) `timbre-v3.0` | Reminders, browser calls, answers and daily briefings. The server chooses a [catalog voice](https://docs.gnani.ai/api/TTS/available-voices.md) per language unless `GNANI_VOICE` overrides it. Browser playback uses 24 kHz WAV. | Sarvam `bulbul:v4-flash` on failure or for Odia, then text only. |
| [Vachana](https://docs.gnani.ai/api/VC/vc-inference.md) `vachana-vc-v1` | Saved reminders, the dashboard preview and automated buyer calls with the owner's consent. The opening identifies the automated assistant and names the owner when a clone speaks. | Standard Timbre voice, then Sarvam. Odia audio always uses Sarvam. |
| [Evon](https://docs.gnani.ai/api/LLM/chat-completions.md) `evon-v3.5` | After Claude via Prune or Anthropic, Evon handles text invoice extraction, reply classification, call turns and reminder wording including Odia. JSON is validated with Zod and gets one repair attempt ([`src/lib/chat-json.ts`](../src/lib/chat-json.ts)). | Sarvam `sarvam-105b`, then rules and fixed wording. Code validates wording and inserts amounts, links and dates. |

Gnani's catalog voices cover Hindi, Bengali and English among Bakaya's languages but not Odia (`voices`, [`src/lib/gnani.ts`](../src/lib/gnani.ts)), which is why Odia speech goes to Sarvam.

### Rate and quota

Gnani's default plan allows one request a second per key, with a burst of two, and 100,000 LLM tokens a day. Bakaya paces requests with a token bucket (`takeGnaniSlot`); `GNANI_RATE_PER_SECOND` raises the rate for a bigger plan, and `0` turns pacing off. When Gnani answers that the daily token quota is spent, Evon is skipped until midnight IST and extraction and wording use the next fallback.

### When Gnani is down

Bakaya keeps working on Sarvam when Gnani fails. A network error, a timeout, an HTTP 5xx or a rejected key puts Gnani in a 60-second cooldown (`GNANI_COOLDOWN_SECONDS`). During the cooldown, speech to text and text to speech go straight to Sarvam, and structured text goes from Claude (when set) to Sarvam's `sarvam-105b` chat model, so requests do not wait for Gnani to time out. When the cooldown ends, the next request tries Gnani again. A bad recording (HTTP 4xx other than 401 and 403) does not start a cooldown. Evon's spent daily token quota is handled the same way until midnight IST. If Sarvam also fails, extraction falls back to the built-in rules and reminders to fixed wording; the owner sees text without audio. Without `SARVAM_API_KEY`, Gnani is still tried during a cooldown, since there is nothing else to use (`preferGnani`, [`src/lib/speech.ts`](../src/lib/speech.ts)).

`/api/config` shows the state under `fallbacks`: `gnani_up`, `gnani_retry_at`, `gnani_llm_quota_ok` and the order each job tries. `SARVAM_LLM=off` turns the Sarvam chat backup off; `SARVAM_LLM_MODEL` picks another Sarvam chat model.

Set `GNANI_LLM=off` to disable Evon independently. `GNANI_LLM_USD_PER_1K_TOKENS` sets the estimated cost per thousand combined input and output tokens in `ai_events` (default USD 0.0002). Each completion, including a repair, records usage separately. Selecting `provider: "sarvam"` overrides automatic speech routing.

### Voice cloning consent

In a private demo, open **Your voice** on the ledger, read the named consent sentence for 5 to 30 seconds and select **Agree and save my voice**. Browser recordings are converted to mono PCM16 WAV ([`src/lib/recording.ts`](../src/lib/recording.ts)). Bakaya compares the transcript with the sentence ([`src/lib/voice-consent.ts`](../src/lib/voice-consent.ts)) before requesting an [embedding](https://docs.gnani.ai/api/VC/voice-clone-embeddings.md). This checks the words only and cannot verify speaker identity. Odia consent requires Sarvam. Bakaya stores the embedding and consent details, discards the recording and keeps the embedding out of API responses. **Delete my voice** removes it even if Gnani is offline. Shared demo accounts cannot enrol a voice ([`src/app/api/settings/voice`](../src/app/api/settings/voice)). Calls in a cloned voice still say they are automated.

## Sponsor integrations

- **Prune.** Every Claude call goes through the Prune gateway (`https://api.withprune.com`) when `PRUNE_API_KEY` is set, tagged with `X-Prune-Customer-Id` (business), `X-Prune-Feature-Id` (step) and `X-Prune-Run-Id` (invoice), with an optional per-invoice budget (`PRUNE_RUN_BUDGET_USD`, sent as `X-Prune-Run-Budget-Usd`). The `prune_metadata` receipt is stored beside each AI event in `ai_events`. The dashboard turns this into **cost of recovery per invoice**, the unit economics of a success-fee business, and each invoice page lists its model calls under "Cost of recovery".
- **[Gnani](#gnani).** Speech recognition, speech synthesis, owner voice cloning and structured text generation.
- **ArgosX (Most Secure Build).** A product that handles money and legal claims must be secure. The guard lab at [/lab](https://bakaya.pallabdas.me/lab) runs 14 attacks against the real code; see [security/threat-model.md](security/threat-model.md) for the controls.

## See also

- [RESULTS.md](RESULTS.md) for the extraction eval that measured Evon and the offline extractor.
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for missing keys and Gnani quota problems.
