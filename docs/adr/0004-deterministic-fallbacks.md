# ADR-0004: Every model step has a deterministic fallback

## Context

Bakaya calls up to five outside AI services (Anthropic through Prune or direct, Gnani, Sarvam, Featherless). Any of them can be unconfigured, down, slow, rate limited or out of quota. Gnani's default plan allows one request a second and a daily token quota (`src/lib/gnani.ts:36-43`, `src/lib/gnani.ts:62-79`). An owner's invoice or a buyer's reminder must not fail because a model did.

## Decision

Each model step tries providers in a fixed order and ends in code that needs no network:

| Step | Provider order | Final fallback |
| --- | --- | --- |
| Voice note to invoice fields | Claude via Prune, Claude direct, Gnani Evon, Sarvam chat | `extractByRules` (`src/app/api/intake/extract/route.ts:24-28`, `src/lib/extract-rules.ts:233`) |
| Reminder wording | Same chain | `templateMessage` in four languages (`src/lib/wording-guard.ts:49-53`, `src/lib/templates.ts:84`) |
| Call turn and reply classification | Same chain | `callTurnByRules`, a keyword classifier (`src/lib/agent.ts:206-291`) |
| Demand letter courtesy line | Claude | The letter without the line (`src/lib/agent.ts:295-312`, `src/lib/demand-letter.ts:19`) |
| Ask Bakaya | Claude with read-only tools | `answerQuestion` over the same data (`src/lib/ask.ts:8-16`) |
| Speech to text | Gnani, Sarvam | The owner types instead (`src/lib/speech.ts:25-56`, `src/lib/voice.ts:40-42`) |
| Text to speech | Gnani, Sarvam | Text without audio |

`claudeJson`, `claudeText` and `claudeTools` return `null` instead of throwing when no key is set, the model refuses, or every connection fails (`src/lib/claude.ts:86-117`). `agentJson` then tries Evon and Sarvam (`src/lib/claude.ts:119-145`). Output that fails validation is treated as no output, so the fallback also covers bad answers, not only outages (`src/lib/wording-guard.ts:49-53`, `src/lib/agent.ts:197-206`).

Gnani outages are detected rather than waited on: a network error, timeout, 5xx, 401 or 403 starts a cooldown (default 60 seconds) during which traffic goes to Sarvam, and a spent daily quota skips Evon until midnight IST (`src/lib/gnani.ts:16-34`, `src/lib/gnani.ts:105-128`). `/api/config` shows the current order and state under `fallbacks` (`src/app/api/config/route.ts:36-43`).

## Status

Accepted (retroactive).

## Consequences

Positive:

- The demo and the product run with no keys at all; the legal engine, ladder, payments and guards behave the same either way.
- The fallback is visible: drafts read by rules say so (`src/app/api/intake/extract/route.ts:28`), each ladder step records which source wrote it (`src/lib/repo.ts:534`), and costs are recorded per provider in `ai_events`.

Negative:

- The rules extractor and templates cover the sentence patterns they were written for; free speech outside them gives weaker drafts.
- Several providers mean several prompt and parsing paths to keep in step (`src/lib/chat-json.ts`, `src/lib/evon.ts`, `src/lib/sarvam.ts`).

## Alternatives

Not recorded in the repository.

## Sources

- `src/lib/claude.ts:86-246`
- `src/lib/agent.ts:48-70`, `src/lib/agent.ts:132-155`, `src/lib/agent.ts:176-291`, `src/lib/agent.ts:295-312`
- `src/lib/gnani.ts:11-130`
- `src/lib/speech.ts:11-56`
- `src/app/api/intake/extract/route.ts:23-30`
- `src/app/api/config/route.ts:36-43`
- `tests/provider-fallback.test.ts`
