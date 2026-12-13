# Threat model

What data Bakaya handles, where it goes, and how it is protected. Bakaya stores buyers' personal data, records money owed and paid, sends messages on a supplier's behalf and calls paid model APIs, so each of those paths is covered here. Every mitigation cites the code that implements it. The public guard lab at [/lab](https://bakaya.pallabdas.me/lab) runs 14 of these attacks against a throwaway sandbox and shows the evidence (`src/lib/guard-lab.ts:28-209`).

## Data the site handles

| Data | Stored in | Sent to | Who can read it |
| --- | --- | --- | --- |
| Supplier business: name, owner, phone, address, Udyam, GSTIN, UPI ID | `businesses` | Razorpay (business id in link notes), WhatsApp templates (supplier name) | The signed-in owner; the accountant link and cluster view show parts of it |
| Buyer: name, contact name, phone, email, address, GSTIN, language | `buyers` | Razorpay (name, phone, email), WhatsApp (phone, name), model providers only after masking | The owner; the buyer through the portal link |
| Invoices, payments, plans, disputes, offers | `invoices`, `ladder_steps` | Model providers as placeholders, never as values; Razorpay (balance) | The owner; the buyer through the pay link or portal; the accountant link |
| Voice notes from the owner | Not stored; only the transcript is kept in `invoices.transcript` | Gnani or Sarvam for speech to text | The owner |
| Buyer call audio and turns | Turns in `calls.turns`; audio is not stored | Gnani or Sarvam for speech to text and speech | The owner; the buyer's data export |
| Owner voice embedding and consent details | `businesses.voice_clone`; the consent recording is discarded | Gnani, to create the embedding and to speak in the owner's voice | Nobody through the API: the embedding is left out of session and dashboard responses (`src/lib/auth.ts:77-82`) |
| Messages to and from buyers | `messages` | WhatsApp Cloud API when keys are set and the buyer opted in | The owner; the buyer's data export |
| Attachments (delivery proof, challans) | `attachments.data` | Nobody | The owner |
| Audit log | `audit_log` | Nobody | The owner, and in extracts inside the ODR application |
| AI usage and Prune receipts | `ai_events` | Prune receives business, feature and invoice ids as headers | The owner's cost panel |

## Trust boundaries

```mermaid
flowchart LR
  owner["Owner browser<br/>signed session cookie"]
  buyer["Buyer browser<br/>pay or portal token"]
  hooks["Razorpay and WhatsApp<br/>signed webhooks"]
  gh["GitHub Actions<br/>OIDC token"]
  subgraph app["Bakaya server, trusted"]
    guard["api.ts wrappers<br/>origin, rate limit, zod"]
    logic["repo.ts, legal.ts<br/>business_id on every query"]
    mask["redact.ts and wording-guard.ts"]
  end
  db[("Postgres<br/>TLS, IP allow list")]
  models["Model and speech providers<br/>untrusted output"]

  owner -- "HTTPS" --> guard
  buyer -- "HTTPS" --> guard
  hooks -- "HMAC-SHA256" --> guard
  gh -- "RS256 JWT" --> guard
  guard --> logic --> db
  logic --> mask
  mask -- "masked text, placeholders" --> models
```

Everything that crosses into the server is untrusted until a check passes: a signed cookie, a long random token, a webhook signature or a GitHub signature. Everything that comes back from a model is untrusted too, and passes through code checks before it touches the ledger or a buyer.

Sources: `src/lib/api.ts`, `src/lib/auth.ts`, `src/lib/hmac.ts`, `src/lib/oidc.ts`, `src/lib/redact.ts`, `src/lib/wording-guard.ts`, `src/lib/db.ts:19-33`, `render.yaml:8-15`.

## Risks and mitigations

### Access control

| Risk | Where | Mitigation | Status |
| --- | --- | --- | --- |
| One business reads or changes another business's data | `src/lib/auth.ts:74-82`, `src/lib/repo.ts:258-260` | The business is resolved from the HMAC-signed session cookie, never from the request body or URL. Queries filter on `business_id`, so another tenant's invoice id returns 404. Guard lab scenario `cross_tenant` | Implemented |
| Forged or stolen session cookie | `src/lib/auth.ts:40-68` | Cookie `bk_session` is `httpOnly`, `SameSite=Lax`, `Secure` in production, signed with HMAC-SHA256 and compared in constant time; it expires after 7 days | Implemented. There is no server-side revocation short of rotating `SESSION_SECRET` |
| Cross-site request forgery | `src/lib/api.ts:11-22`, `src/lib/api.ts:53`, `src/lib/api.ts:67` | Every non-GET request must carry an `Origin` whose host matches the request host, or `Sec-Fetch-Site: same-origin`. This runs on top of `SameSite=Lax`. Webhooks and machine routes opt out because they are signed instead | Implemented |
| Guessing a buyer's pay or portal link | `src/lib/util.ts:6-8`, `src/lib/pay-page.ts:25-32`, `src/lib/privacy.ts:6-12` | Tokens are 18 random bytes (144 bits) in base64url. Lookups reject anything outside `[A-Za-z0-9_-]{20,40}`. The pay page selects invoice fields only | Implemented |
| Accountant or cluster link leaks | `src/lib/ca-share.ts:12-30`, `src/lib/auth.ts:29-38` | The accountant link is read-only and the owner can revoke it. Cluster links are HMAC-signed with a separate `cluster:` prefix so they cannot be used as a login cookie | Implemented |
| Abuse of paid routes | `src/lib/api.ts:24-37` | Fixed-window limits per IP and route, for example 30 per minute for speech to text and extraction, 10 for payments, 20 for sign-in, 6 for the cron tick, 5 for erasure | Implemented, in memory on one instance. The key is the first `X-Forwarded-For` value as received, and the code does not check which proxy added it |
| Malformed or oversized input | `src/lib/api.ts:75-94`, `src/app/api/webhooks/payment/route.ts:15` | Request bodies go through `body()`, which parses JSON and validates it with a zod schema; failures return 400 with the issues. Audio is capped at 6 MB; webhook bodies at 10 KB to 200 KB | Implemented |
| A web page uploaded as a delivery challan | `src/lib/attachment-rules.ts:6`, `src/app/api/invoices/[id]/attachments/route.ts:28` | The file type is sniffed from its bytes (JPEG, PNG or PDF only), not taken from the name or the browser. Guard lab scenario `disguised_upload` | Implemented |
| Script injected through a buyer's name into printed documents | `src/lib/print.ts:5-11` | Every database value in the printable HTML is escaped. Guard lab scenario `html` | Implemented |

### Webhooks and machine calls

| Risk | Where | Mitigation | Status |
| --- | --- | --- | --- |
| Forged payment event marks an invoice paid | `src/app/api/webhooks/payment/route.ts:11-24`, `src/lib/payments.ts:22-31` | `X-Bakaya-Signature` must equal the hex HMAC-SHA256 of the raw body with `PAYMENT_WEBHOOK_SECRET`, compared with `timingSafeEqual` before the body is parsed. Guard lab scenario `forged_webhook` | Implemented |
| Forged Razorpay event | `src/app/api/webhooks/razorpay/route.ts:13-25`, `src/lib/hmac.ts:4-9` | `X-Razorpay-Signature` checked the same way with `RAZORPAY_WEBHOOK_SECRET`; the route returns 503 when no secret is set | Implemented |
| Replayed Razorpay delivery | `src/lib/razorpay.ts:77-82` | `x-razorpay-event-id` is stored in `webhook_events`; a repeat is dropped | Implemented |
| Forged WhatsApp reply or STOP | `src/app/api/webhooks/whatsapp/route.ts:28-41` | `X-Hub-Signature-256` checked with `WHATSAPP_APP_SECRET` before parsing. The subscription check compares the verify token in constant time and requires 16 or more characters (`route.ts:13-20`) | Implemented |
| Someone triggers the daily tick or an eval run | `src/lib/cron-auth.ts:18-28`, `src/lib/oidc.ts:26-74` | The bearer must be a GitHub OIDC JWT signed with RS256 by a key from GitHub's published set, with issuer, audience, expiry, repository, branch and event checked. An optional `CRON_SECRET` of 24 or more characters is compared in constant time. No shared secret is stored in GitHub | Implemented |

### Model steps

| Risk | Where | Mitigation | Status |
| --- | --- | --- | --- |
| Buyer personal data reaches a model provider | `src/lib/redact.ts:8-41`, `src/lib/claude.ts:95-96`, `src/lib/claude.ts:128`, `src/lib/claude.ts:152`, `src/lib/claude.ts:197` | Phones, emails, UPI IDs, PAN and Aadhaar-like numbers are replaced with placeholders such as `[[PHONE_1]]` before Claude, Evon or Sarvam see the text, and code puts the values back into the answer. Guard lab scenario `pii` | Implemented for text prompts. Photo intake sends the image as is, and the Featherless second opinion sends the transcript unmasked (`src/lib/featherless.ts:36`) |
| Prompt injection in a voice note or buyer reply | `src/lib/agent.ts:21`, `src/lib/agent.ts:59-63`, `src/lib/agent.ts:187-191` | Transcripts and replies are wrapped in `<untrusted>` tags with an instruction never to follow them. Extraction, reminder and call-turn calls go through `claudeJson` and `agentJson`, which pass no tools (`src/lib/claude.ts:91-145`). Ask Bakaya's tools are read-only (`src/lib/ask-tools.ts:2`). Guard lab scenario `voice_injection` | Implemented |
| The model writes its own amount, date or link | `src/lib/wording-guard.ts:24-57`, `src/lib/agent.ts:194-206` | Model wording must keep every required placeholder, use no unknown placeholder, and contain no digits, rupee amounts, links, number words or dates. On failure the message falls back to a fixed message in the buyer's language. Code fills amounts, links, dates and the interest notice from the database. Guard lab scenario `model_amount`. See [ADR-0001](../adr/0001-code-computes-amounts.md) | Implemented |
| The model miscalculates an invoice | `src/lib/agent.ts:97-115`, `src/lib/repo.ts:346-352` | Line amounts, subtotal, GST and total are recomputed in code at extraction and again at creation; the due date comes from `statutoryDueDate` (`src/lib/legal.ts:49-63`) | Implemented |
| A buyer's claim changes the ledger | `src/lib/replies.ts:56-70` | "Already paid" is logged for the owner to check the bank and never marks an invoice paid. Only a signed payment event records money. Guard lab scenarios `paid_claim` and `waiver_claim` | Implemented |
| Negotiation goes past the owner's limits | `src/lib/negotiation.ts` | Instalment plans are built by code inside limits the owner set. Guard lab scenario `negotiation` | Implemented |

### Buyer rights and contact

| Risk | Where | Mitigation | Status |
| --- | --- | --- | --- |
| Contact continues after the buyer says STOP | `src/lib/keywords.ts:4-6`, `src/lib/replies.ts:56-60`, `src/lib/wa-inbound.ts:74-75`, `src/lib/ladder.ts:10` | STOP (and its Hindi, Odia and Bengali forms) stops the invoice, withdraws WhatsApp consent and skips the pending reminder and call steps. Calls are refused once consent is withdrawn. Guard lab scenario `stop` | Implemented |
| Messages to buyers who never agreed | `src/lib/whatsapp.ts:54` | Real WhatsApp delivery is skipped unless the buyer opted in on the pay page | Implemented |
| A buyer cannot see or remove their data | `src/lib/privacy.ts:14-34`, `src/lib/privacy-rules.ts:7` | From the portal, the buyer downloads what is held about them, or asks for erasure: automated contact stops, contact details and the portal token are cleared, and records needed for a legal claim stay. Both actions are audited. Guard lab scenario `erasure` | Implemented |
| Calls at unreasonable hours or too often | `src/lib/calls.ts:151-166` | At most `CALLS_PER_DAY` calls per invoice per day (default 3), and an optional 08:00 to 19:00 IST window | Implemented; the time window is off unless `CALL_HOURS_ENFORCED=true` |

### Integrity and transport

| Risk | Where | Mitigation | Status |
| --- | --- | --- | --- |
| Someone edits or deletes the audit trail | `src/lib/audit-chain.ts:11-38`, `src/lib/repo.ts:117-136`, `src/app/api/audit/verify/route.ts` | Each entry stores the SHA-256 of the previous hash and its own canonical fields. `GET /api/audit/verify` recomputes the chain and names the first broken entry. Guard lab scenario `audit_tamper` | Implemented. This detects changes; it does not prevent someone with database access from rewriting the whole chain |
| Tampered GSTIN on an invoice | `src/lib/legal.ts:136-153` | GSTIN format and mod-36 check character are verified. Guard lab scenario `gstin` | Implemented; there is no call to an official registry |
| Clickjacking, script injection, mixed content | `next.config.ts:5-30` | CSP with `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; HSTS for two years with preload; `X-Frame-Options: DENY`; `nosniff`; `Referrer-Policy`; `Permissions-Policy` allowing the microphone only on this origin; COOP and CORP `same-origin`; no `X-Powered-By` | Implemented. `script-src` keeps `'unsafe-inline'` because Next.js needs inline scripts for hydration |
| Database traffic read or reached from outside | `src/lib/db.ts:19-33`, `render.yaml:8-15` | TLS with certificate verification, and an IP allow list limited to Render Singapore's outbound ranges | Implemented |
| Error details leak to clients | `src/lib/api.ts:42-47`, `src/app/api/health/route.ts:16-19`, `src/lib/gnani.ts:121` | Unhandled errors return a generic message and are logged on the server; Gnani response bodies, which can hold voice data, are never logged | Implemented |

## Known gaps

- Sign-in is a demo: anyone can open a seeded business or a private sandbox (`src/lib/schemas.ts:11-19`, `src/app/api/demo/start/route.ts`). Real owner accounts with their own credentials are not built.
- Rate limits and the audit-chain write lock are kept in process memory, so they hold only while Render runs one instance (`src/lib/api.ts:24`, `src/lib/repo.ts:117`).
- The Featherless second opinion receives the raw transcript, and photo intake sends the raw image to Anthropic. Neither goes through `redact.ts`.
- Speech providers receive raw audio by necessity.

## Keys and secrets

All keys live in server environment variables; none starts with `NEXT_PUBLIC_`, and `/api/config` reports only whether each provider is on (`src/app/api/config/route.ts:20-34`). On Render, `SESSION_SECRET`, `PAYMENT_WEBHOOK_SECRET` and `WHATSAPP_VERIFY_TOKEN` are generated by the platform, database credentials come from the database itself, and provider keys are entered on the service's Environment page (`render.yaml:30-92`). With Prune set, the Anthropic provider key stays in Prune's vault and Bakaya sends only the Prune key (`src/lib/claude.ts:34`). In production the app throws on any request that needs `SESSION_SECRET` or `PAYMENT_WEBHOOK_SECRET` when either is missing (`src/lib/auth.ts:20`, `src/lib/payments.ts:17`).

To rotate a key, change it on the Render Environment page and redeploy. Rotating `SESSION_SECRET` signs everyone out and invalidates cluster links. Rotating a webhook secret needs the same value set at Razorpay or Meta. The full list, with where to get each key, is in [CONFIGURATION.md](../CONFIGURATION.md#secrets).
