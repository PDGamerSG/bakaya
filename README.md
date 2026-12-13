# Bakaya

**A voice-first agent that gets India's micro and small businesses paid.**

> Built at **HackOdisha 6.0**. All code in this repository was written during the event, starting **12 December 2026**. The repository was created that day; the commit and pull request history shows the build.

*Bakaya* means "dues" in Hindi and Odia.

Live: https://bakaya.pallabdas.me · Guard lab: [/lab](https://bakaya.pallabdas.me/lab) · Evals: [/api/evals](https://bakaya.pallabdas.me/api/evals) · API: [/api/openapi](https://bakaya.pallabdas.me/api/openapi) · Contract: [API.md](API.md)

## Judge it in two minutes

No account needed. On the landing page, the dark "Judge it in two minutes" strip opens a private sandbox and goes straight to each stop:

| Stop | What to do | What you should see |
|---|---|---|
| 1. Guided demo | Click through the 7 steps on the dashboard | A spoken sale becomes an invoice; the clock jumps; reminders go out one per buyer; a promise breaks; the letter and ODR application are ready |
| 2. Paid on a call | Start the call → "Send pay link now" → open the buyer's pay page → pay | The agent confirms the payment in Hindi while the call is live; a Paid stamp appears |
| 3. Guard lab | Open [/lab](https://bakaya.pallabdas.me/lab) → Run all | 14/14 attacks blocked (personal data masked before any model call, prompt injection, a model writing its own amount, forged webhook, another tenant's data, an edited audit log, STOP, negotiation past limits, a disguised file upload, an erasure request mid-claim, …), each with evidence |
| 4. Evals | Open [/api/evals](https://bakaya.pallabdas.me/api/evals) | 23/23 legal cases pass (due dates, s.16 interest including retention, eligibility, GSTIN, case clock, limitation including the s.19 cash proviso), computed live against hand-worked values; voice-note extraction measured on the deployed service with every miss listed; the ladder against chasing by hand over 30 seeded runs |
| 5. Buyer portal | Open it from the strip | Every open invoice in the buyer's language, interest so far, pay several in one tap, schedule payment, send payment advice, export for their books |
| 6. Agent at work | On the dashboard press **+7 days** | "While you were away": reminders sent in four languages, replies read, missed promises, payments, follow-ups |
| 7. Owner chat | **Inbox → You ↔ Bakaya**, tap the sample sale, then **HAAN** | A draft invoice card in the owner's language, then a real invoice with the s.15 due date; questions answered from the ledger |
| 8. Money views | **Collect today** on the ledger, **Reports**, **Buyers**, an invoice's **Get paid now?** | Ranked actions with reasons; twelve months of DSO and collection effectiveness; buyer profiles with grades and credit checks; wait vs waive vs TReDS vs MSEFC in rupees and days |

The strip also shows which AI providers are live right now; when one is not connected, a built-in fallback runs and the money and law are unaffected.


---

## Measured results

Every number here is on [/api/evals](https://bakaya.pallabdas.me/api/evals), with the records behind it in `?format=json`. Misses are listed, not hidden.

**Voice note to invoice, on the deployed service.** 250 held-out notes in Hindi, Odia, Bengali and English, native script and romanised, run one at a time through the same path an owner uses (`POST /api/evals/run`, started by the "Evals" GitHub workflow). A note counts only if the buyer, every quantity and rate, the subtotal, GST, delivery date and due date are all right.

| | Notes | Fully correct |
|---|---|---|
| All | 250 | 224 (90%, 95% CI 85–93%) |
| English | 32 | 32 (100%) |
| Hindi | 80 | 72 (90%) |
| Odia | 65 | 58 (89%) |
| Bengali | 73 | 62 (85%) |

That run, on 12 Dec 2026, also measured reliability. Gnani's Evon model did not answer 207 of the 250 notes: the key allows one request a second and 100,000 tokens a day, and the run hit both limits. The offline extractor drafted every one of those notes, and no note was left without a draft. When Evon did answer, 17 of 43 notes were fully right. Most misses were dates left empty and a GST rate the speaker never said. Since then, Gnani calls are paced to the plan's rate, Evon is skipped once the daily quota is spent, and code checks the model's dates and GST. Replaying the 43 stored Evon answers through that check gives 37 of 43. Evon's median latency was 1.5 s and p95 1.8 s; the offline extractor takes under 0.1 s.

**Offline fallback.** With no model at all, the rules extractor gets 250 of 250 held-out notes fully right. It is scored live on every page load. It was tuned on the training split, but both splits come from the same sentence templates, so this shows it covers them. It does not show accuracy on free speech.

**Reminder ladder against chasing by hand (simulation).** Each row is 30 seeded runs of 400 invoices through the real ladder offsets and the real s.15/s.16 rules. Both arms get the same random draws for each invoice. Buyer behaviour is assumed, so this is not field data.

| Assumptions | Value collected within 90 days: by hand | Ladder | Owner steps per invoice: by hand | Ladder |
|---|---|---|---|---|
| Default | 61.2% | 87.4% (+26.1 pts, 95% CI 25.0–27.2, ahead in 30/30 runs) | 1.9 | 0.6 |
| Polite messages rarely work | 51.1% | 82.9% (+31.7 pts) | 2.3 | 0.8 |
| Many chronic non-payers | 53.3% | 74.8% (+21.5 pts) | 2.5 | 1.0 |
| Owner follows up every week | 90.5% | 87.4% (−3.1 pts, behind in 29/30 runs) | 3.6 | 0.6 |

A diligent owner who personally follows up every week still collects slightly more in this model. The ladder gets within about 3 points of that owner with a sixth of the owner's steps. Change the assumptions at [/simulate](https://bakaya.pallabdas.me/simulate). Rerun with `pnpm bench:ladder`; a test fails if `results/ladder-benchmark.json` drifts from the code.

## The problem

About **Rs 8.1 lakh crore** owed to Indian MSMEs is stuck in delayed payments ([Economic Survey 2025-26, as reported](https://www.businesstoday.in/industry/story/rs-81-lakh-crore-stuck-in-dues-msme-growth-hinges-on-dispute-reform-warns-white-paper-518307-2026-02-27)). The law is on the supplier's side. The MSMED Act, 2006 says a buyer must pay a covered supplier by the written due date, at most **45 days** from acceptance or deemed acceptance (15 days without written terms), and a late buyer owes **compound interest at three times the RBI bank rate** that no contract can waive. Yet the official channel is barely used. On the legacy [Samadhaan portal](https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx), Odisha's council disposed of about **1.7%** of applications, against about 25.5% nationally.

Using the law takes legal language, paperwork and an English web portal. A weaver in Nuapatna or a fabricator in Jagatpur has none of these. They have a phone and a voice.

## What Bakaya does

1. **Speak the sale.** The owner records a voice note in Odia, Hindi, Bengali or English: who bought, what, how much, when it is due.
2. **Invoice.** Gnani or Sarvam transcribes it. Claude, Evon, Sarvam or built-in rules extract the fields. Code checks the arithmetic, applies the statutory due date and creates a GST invoice (or bill of supply) with a UPI payment link and QR.
3. **Reminder ladder.** Code decides when each step runs. Claude, Evon, Sarvam or a template supplies the words in the buyer's language.
   - 3 days before due: polite reminder
   - due day: reminder
   - +3 days: firm reminder citing sections 15–16 and the interest so far
   - +7 days: **AI voice call** to the buyer in their language
   - +15 days: **demand letter** drafted for the owner's approval
   - +30 days: **MSME ODR filing packet**
   - **Deadline nudges** run on the buyer's clock instead: a week before day 45 from acceptance, independently of the s.15 deadline, two weeks before the Form I filing date and the GST 180-day credit reversal, and three weeks before 31 March. Each is one short factual message, with amounts written by code, sent once.
   - The ladder runs by itself once a day: a scheduled GitHub Actions job calls `/api/cron/tick` with a GitHub OIDC token, which the server verifies against GitHub's keys. No shared secret is stored anywhere.
   - **Ask Bakaya.** The owner asks by voice, in Odia, Hindi, Bengali or English: "Who owes me most?", "What is due this week?". Claude answers from read-only tools over the owner's own records and the answer is spoken back.
   - **Bring your ledger.** Existing unpaid invoices import from a CSV or a Tally export. The importer previews each row's statutory due date and interest before anything is created, and each buyer gets one up-to-date reminder, not a backlog.
   - **Buyer portal.** One private link per buyer shows every open invoice from the supplier, with interest so far, offers and disputes, and pays several invoices at once.
   - **One message per buyer.** A buyer with several invoices due gets one combined message with the total, not a burst. After a gap, only the latest reminder per invoice goes out.
   - **Disputes** pause the ladder. The buyer can raise one on the pay page, in a reply or on a call. The owner resumes, issues a credit note (which lowers the principal from the due date, so no interest on it), or escalates to ODR.
   - **Which reminder works.** Each buyer gets one reminder wording (plain, signed by the owner, a social norm computed from the ledger, or a possible tax timing effect), drawn from published field experiments, and the dashboard shows who paid within 7 days per wording.
   - **Negotiation inside the owner's limits.** When a buyer needs time, the agent proposes an instalment plan built by code inside limits the owner set (most parts, latest date, minimum today), and the buyer's "yes" makes it binding. The model never chooses the numbers.
   - **Settlement offers.** The owner can offer to waive some or all of the statutory interest if the buyer pays the principal by a date. The buyer accepts with one tap on the pay page. If the date passes, the offer lapses and the full claim stands.
4. **Interest meter.** The statutory interest runs on the dashboard, with the formula and inputs shown.
5. **Voice call.** The agent says it is automated, asks for a payment date, records a promise to pay or a dispute, and offers a human callback. STOP ends all contact. It can send the pay link while the buyer is still on the line and confirm the payment, in the buyer's language, the moment the signed payment event arrives.
6. **Demand letter.** Code fills the supply record, claims, interest estimate and tax references. Only the courtesy line can vary. The owner approves and sends the letter separately.
7. **Filing packet.** Statement of claim, invoice table, interest computation, eligibility checks, documents list and the full message and call log, for owner review before filing on the MSME ODR portal. Each invoice shows any recorded dispute and distinguishes letter approval from delivery. Owner notes are local to the printout. The ODR application, the demand letter and the tax invoice (with the MSMED Act payment terms printed on it) all print to PDF.
8. **Case clock.** After filing, Bakaya counts down each stage under the MSMED (Amendment) Act 2026 as reported (assent 13 Aug 2026): mediation 90 days, referral 30 days, award 90 days after pleadings, 75% deposit to challenge, recovery as arrears of land revenue. It shows the caveat that commencement is reported differently.
9. **More for the owner, the buyer, the accountant and the cluster.**
   - **Owner chat** (Inbox → You ↔ Bakaya): a voice note or a line of text becomes a draft invoice card; "HAAN" in any of four languages creates it; anything else is answered by Ask Bakaya.
   - **Collect today**: open invoices ranked by amount × days late × buyer risk, raised for owner actions, broken promises and the buyer's 180-day GST credit deadline, each with plain reasons.
   - **Agent at work**: after each clock move a "While you were away" panel, a full Activity feed and a WhatsApp-style Inbox where you can reply as the buyer.
   - **Buyers**: directory and profiles with grade, balance, interest, days-late chart, timeline, credit terms and every document for that buyer.
   - **Reports**: twelve months of invoiced vs collected, receivables, DSO, Collection Effectiveness Index, on-time share and buyer concentration.
   - **Get paid now?**: keep chasing, waive interest for quick payment, TReDS (company buyers, rate you choose) or the MSE council, in rupees, days and worth today. Estimates, clearly labelled.
   - **Credit check before a sale**: limit, credit days (capped at 45 by s.15), exposure and a verdict with a suggested advance.
   - **Bank statement matching**: SBI, HDFC, ICICI, Axis and Kotak exports; proposals by invoice number, amount, buyer name or the buyer's payment advice UTR; nothing applies until the owner ticks it.
   - **For the accountant**: Tally XML, GSTR-1 JSON/CSV, the MSME-1 statement for company buyers, an e-invoice QR check, and a revocable read-only **accountant link** with debtors, interest accrued and received, the audit-chain check and notes.
   - **Buyer pages in the buyer's language** (Odia, Hindi, Bengali, English) with s.16 interest so far, receipts after payment, and accounts-payable actions: schedule payment, send payment advice (never marks the invoice paid by itself), export.
   - **Cluster view** for a weavers' society or District Industries Centre officer: consenting members' dues past 45 days, buyers late to many members (named only when 3 or more members report them) and ODR-ready cases.
   - **Reminders in the owner's own voice**: Gnani voice cloning after the owner reads a consent sentence; calls still say they are automated.
   - **TDS-aware payments**: a short payment that matches 0.1% goods TDS, 1–2% contract TDS or 2% GST TDS is recorded as TDS, so it settles the invoice instead of being chased or charged interest; bank matching spots it; the accountant link lists TDS to check in Form 26AS / AIS.
   - **UPI AutoPay for instalment plans** (test mode): the buyer approves once on the pay page; each instalment is debited on its date after a notice the day before; debits above ₹15,000 are marked as needing the buyer's approval.
   - **One-click ODR filing bundle**: a ZIP with the application, invoice copies, approved letters, interest working, communication log, audit-log extract and a pre-flight checklist.
   - **Show the working**: the interest total on the ledger opens a per-invoice breakdown with the s.16 formula, links to the code and the evals.
   - **Buyer privacy rights**: on the portal the buyer can download what is held about them or ask for erasure; automated contact stops and contact details go, records needed for a legal claim stay.
   - **Limitation clock**: each invoice shows when the claim becomes time-barred (three years, restarted by a part payment or a signed balance confirmation, Limitation Act ss.18–19; *Silpi Industries*, 2021), and Collect today raises claims within 180 days of it.
   - **Udyam registration date**: invoices dated before registration are flagged in the ODR application and the filing checklist, because coverage of such supplies is pending before a larger Supreme Court bench.
   - **Owner screens in Hindi and Odia** for the sidebar, the ledger figures, Collect today and the invoice filters.
10. **Payment.** The buyer pays through the link. A signed webhook marks the invoice paid, stops the ladder, and the dashboard shows money recovered against the AI cost of recovering it.

## Architecture

```mermaid
flowchart LR
  V[Voice note / photo / Tally CSV] --> STT[Sarvam or Gnani STT<br/>Claude Haiku vision]
  STT --> X[Claude, Evon or Sarvam extracts fields<br/>Featherless cross-checks]
  X --> L[Legal engine in code<br/>s.15 due date · s.16 interest<br/>part payments · credit notes]
  L --> D[(Postgres ledger)]
  D --> T{Daily tick<br/>GitHub OIDC cron}
  T --> R[Reminders<br/>Claude, Evon or Sarvam wording + placeholders<br/>code fills every number]
  T --> N[Deadline nudges<br/>Year end · MSME-1 · GST 180]
  R --> W[WhatsApp utility templates<br/>opt-in · STOP]
  T --> C[AI voice call<br/>pay during call · negotiation in limits]
  C --> P[Signed payment webhook<br/>Razorpay / UPI]
  W --> P
  P --> D
  D --> F[Demand letter · ODR application a–h<br/>case clock · printable PDFs]
```


```
 Owner (browser, mic)                          Buyer (pay page, browser call)
        │                                                   │
        ▼                                                   ▼
 ┌──────────────────────────── Next.js on Render ───────────────────────────┐
 │  /api/intake  /api/invoices  /api/clock  /api/…/call  /api/pay  webhook  │
 │        │              │             │           │           │            │
 │        ▼              ▼             ▼           ▼           ▼            │
 │   voice.ts       repo.ts ──── ladder.ts    calls.ts    payments.ts       │
 │   (Sarvam,       (tenant-      (when)      (turn loop)  (HMAC events)    │
 │    Gnani)         scoped)        │                                       │
 │        │              │          ▼                                       │
 │        │              │      legal.ts  ← s.15 due date, s.16 interest,   │
 │        │              │                  eligibility (code, not model)   │
 │        ▼              ▼                                                  │
 │                   agent.ts (what to say) ──► claude.ts ──► Prune gateway │
 │                                                    │          │          │
 │                                                    └── direct ┘          │
 │                                                        Anthropic API     │
 │                         Postgres (Render) / PGlite (local)               │
 │      businesses · buyers · invoices · ladder_steps · messages · calls     │
 │                letters · ai_events (cost + receipts) · audit_log          │
 └──────────────────────────────────────────────────────────────────────────┘
```

### Design rules

- **Code decides when; the model decides wording.** Ladder timing, due dates, interest and eligibility are deterministic code.
- **Numbers never come from the model.** The model writes `{AMOUNT}`, `{LINK}`, `{INVOICE}`, `{DUE}`, `{INTEREST}` placeholders. Code fills them from the database and rejects any output that drops one.
- **Untrusted input stays data.** Voice transcripts and buyer replies are wrapped as untrusted in every prompt. Extraction calls have no tools.
- **Owner approval for anything with legal weight.** The demand letter needs an explicit approve call.
- **Append-only audit log.** Every agent action is logged. The same log becomes the packet's annexure.
- **Works without keys.** Every model step has a deterministic fallback (templates in four languages, keyword classifier), so the demo never dies on a provider outage.

## The legal engine

`src/lib/legal.ts`. Rules in code.

| Rule | Source | Implementation |
|---|---|---|
| Due date | MSMED Act s.15 | Agreed date, capped at 45 days from acceptance. 15 days when nothing is agreed in writing. |
| Interest | s.16 | `A = P × (1 + 3r/12)^m`, monthly rests from the day after the due date, pro rata for part months. `r` is the RBI bank rate, configurable (`RBI_BANK_RATE_PCT`, default 6.25% from [4 December 2026](https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116), so 18.75% p.a.). Estimates use one rate throughout and omit historical rate changes. |
| Statutory interest | [MSMED Act s.23](https://dcmsme.gov.in/MSMED2006.pdf) | The buyer cannot deduct statutory interest. |
| Purchase deduction | [Income-tax Act, 1961, s.43B(h)](https://www.incometaxindia.gov.in/documents/20117/6507196/Circular-1-2024.pdf/a88097f3-169d-65fa-2232-0e8d47076331?t=1762868793763&version=1.0#page=68) for FY 2023–24 through FY 2025–26. [Income-tax Act, 2025, s.37(2)(g) read with s.37(1) and (3)](https://www.incometaxindia.gov.in/documents/20117/43006/Income-tax-Act-2025_2026_2026-08-25_10-41-45_a1d3cd_en.pdf/b6240d88-c54c-d2b6-04ee-5703d0bcde4f#page=55) for tax years starting on or after 1 April 2026. | For covered micro or small enterprise dues beyond s.15, the otherwise allowable business deduction is deferred to the year of actual payment. The return-filing grace period does not apply. Check the buyer’s tax regime and books. Turnover can matter for presumptive taxation, which may allow no separate purchase deduction. |
| [MSME-1](https://www.mca.gov.in/bin/dms/getdocument?mds=5d6WlpyCZCPzZo0CHi%252B7oA%253D%253D&type=open#page=5) | Specified companies | Check half-yearly reporting for dues pending more than 45 days from acceptance or deemed acceptance. A name match alone cannot establish the duty. |
| Eligibility | Udyam; s.2 | Udyam number format, micro or small, NIC code not 45/46/47 (traders are outside Chapter V). |
| Open question | Supreme Court reference | Whether Udyam registration must pre-date the contract is flagged, not decided. |
| Filing | s.18 | [ODR Scheme Guidelines §12.3.2](https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf) make pre-council settlement voluntary with both parties’ consent. |

Worked example: ₹2,33,100 overdue 45 days at 18.75% p.a. carries ₹5,368.43 of interest.

## Models and providers

| Job | Provider | Model |
|---|---|---|
| Speech to text | Gnani, then Sarvam | `prisma-v3.0`, `saaras:v4` |
| Text to speech | Gnani, then Sarvam | `timbre-v3.0`, `bulbul:v4-flash` |
| Owner voice for reminders and calls | Gnani | `vachana-vc-v1` |
| Text fallback for extraction, reminders, reply classification and call turns | Gnani, then Sarvam | `evon-v3.5`, `sarvam-105b` |
| Voice note to invoice, reminder wording, reply classification | Claude | `claude-haiku-5-5` |
| Live call turns | Claude | `claude-sonnet-5-5` |
| Demand letter courtesy line | Claude | `claude-opus-5-5` |
| LLM gateway, cost receipts | **Prune** | all Claude calls |

## Gnani

Set `GNANI_API_KEY` on the server. Bakaya sends it as `X-API-Key-ID` to `https://api.vachana.ai`. The four flags `gnani_stt`, `gnani_tts`, `gnani_llm` and `gnani_voice_clone` in `/api/config` show configuration. They do not probe the service. A cloning access denial disables that flag for five minutes.

| Model | Where Bakaya uses it | Fallback |
|---|---|---|
| [Prisma](https://docs.gnani.ai/api/STT/speech-to-text.md) `prisma-v3.0` | Invoice notes, owner questions, buyer call audio and spoken consent. Unknown languages use `indic-auto`. The transcript includes the detected language when available. `transcribe` requests digits. Buyer names and recent item descriptions from the same business guide spelling. | Sarvam `saaras:v4` on failure or for Odia. Type the input if speech is unavailable. Consent requires audio. |
| [Timbre](https://docs.gnani.ai/api/TTS/tts-inference.md) `timbre-v3.0` | Reminders, browser calls, answers and daily briefings. The server chooses a [catalog voice](https://docs.gnani.ai/api/TTS/available-voices.md) per language unless `GNANI_VOICE` overrides it. Browser playback uses 24 kHz WAV. | Sarvam `bulbul:v4-flash` on failure or for Odia, then text only. |
| [Vachana](https://docs.gnani.ai/api/VC/vc-inference.md) `vachana-vc-v1` | Saved reminders, the dashboard preview and automated buyer calls with the owner's consent. The opening identifies the automated assistant and names the owner when a clone speaks. | Standard Timbre voice, then Sarvam. Odia audio always uses Sarvam. |
| [Evon](https://docs.gnani.ai/api/LLM/chat-completions.md) `evon-v3.5` | After Claude via Prune or Anthropic, Evon handles text invoice extraction, reply classification, call turns and reminder wording including Odia. JSON is validated with Zod and gets one repair attempt. | Sarvam `sarvam-105b`, then rules and templates. Code validates wording and inserts amounts, links and dates. |

### When Gnani is down

Bakaya keeps working on Sarvam when Gnani fails. A network error, a timeout, an HTTP 5xx or a rejected key puts Gnani in a 60-second cooldown (`GNANI_COOLDOWN_SECONDS`). During the cooldown, speech to text and text to speech go straight to Sarvam, and structured text goes from Claude (when set) to Sarvam's `sarvam-105b` chat model, so requests do not wait for Gnani to time out. When the cooldown ends, the next request tries Gnani again. A bad recording (HTTP 4xx other than 401 and 403) does not start a cooldown. Evon's spent daily token quota is handled the same way until midnight IST. If Sarvam also fails, extraction falls back to the built-in rules and reminders to templates; the owner sees text without audio. Without `SARVAM_API_KEY`, Gnani is still tried during a cooldown, since there is nothing else to use.

`/api/config` shows the state under `fallbacks`: `gnani_up`, `gnani_retry_at`, `gnani_llm_quota_ok` and the order each job tries. `SARVAM_LLM=off` turns the Sarvam chat backup off; `SARVAM_LLM_MODEL` picks another Sarvam chat model.

Set `GNANI_LLM=off` to disable Evon independently. `GNANI_LLM_USD_PER_1K_TOKENS` sets the estimated cost per thousand combined input and output tokens in `ai_events` (default USD 0.0002). Each completion, including a repair, records usage separately. Selecting `provider: "sarvam"` overrides automatic speech routing.

In a private demo, open **Your voice**, read the named consent sentence for 5–30 seconds and select **Agree and save my voice**. Browser recordings are converted to mono PCM16 WAV. Bakaya compares the transcript with the sentence before requesting an [embedding](https://docs.gnani.ai/api/VC/voice-clone-embeddings.md). This checks the words only and cannot verify speaker identity. Odia consent requires Sarvam. Bakaya stores the embedding and consent details, discards the recording and keeps the embedding out of API responses. **Delete my voice** removes it even if Gnani is offline. Shared demo accounts cannot enrol a voice.

## Sponsor integrations

- **Prune.** Every Claude call goes through the Prune gateway when `PRUNE_API_KEY` is set, tagged with `X-Prune-Customer-Id` (business), `X-Prune-Feature-Id` (step) and `X-Prune-Run-Id` (invoice), with an optional per-invoice budget. The `prune_metadata` receipt is stored beside each AI event. The dashboard turns this into **cost of recovery per invoice**, the unit economics of a success-fee business.
- **[Gnani](#gnani).** Speech recognition, speech synthesis, owner voice cloning and structured text generation.
- **ArgosX (Most Secure Build).** A product that handles money and legal claims must be secure. See below.

## Security

- **Public evals** at [`/api/evals`](https://bakaya.pallabdas.me/api/evals): the legal engine's due-date, interest, part-payment, credit-note, eligibility and GSTIN cases, each against a value worked out by hand and shown with its arithmetic; the guards that keep model output away from money and law; voice-note extraction measured on the deployed service, with every miss; and the ladder benchmark. See [Measured results](#measured-results).

- Each visitor who clicks "Try the demo" gets a private sandbox copy of the demo business, so judges never collide. A GitHub Actions job pings the free Render instance every 10 minutes so it does not cold-start during judging.

- OpenAPI 3.1 at `/api/openapi`, generated from the request validators; a test fails if any route is missing from it.

- Signed, httpOnly, SameSite session cookie. The business is always resolved from the cookie, never from the request. Each query filters on `business_id`; another tenant's invoice returns 404.
- Same-origin check on every write (CSRF), on top of SameSite.
- Per-IP rate limits on AI, payment and session routes.
- zod validation on every request body; audio size cap.
- Payment webhook verifies HMAC-SHA256 over the raw body with a constant-time compare before parsing.
- Strict security headers: CSP, HSTS, `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy (mic only on self), COOP, CORP.
- No secrets in the client bundle. `/api/config` reports which providers are on, never keys.
- Buyer pay page uses an unguessable 144-bit token and exposes only invoice fields.

## WhatsApp and calling rules

- **WhatsApp.** Meta's Business Messaging Policy prohibits *debt collection* as a business type. Bakaya is built so that it never messages as a collector:
  - Each reminder goes from the **supplier's own** WhatsApp Business number, about the supplier's own invoice.
  - Reminders are **utility** templates from Meta's Template Library (PAYMENTS topic: payment due reminder, payment overdue).
  - They go only to buyers who **opted in** on the invoice page. The opt-in names the supplier.
  - Replying **STOP** withdraws consent and halts the reminders; **START** gives it. Inbound replies arrive on a signed webhook (`X-Hub-Signature-256`) and go through the same agent as the in-app simulator.
  - Without Cloud API keys, messages are stored and shown, marked `simulated`.
- **Calls.** Every call says up front that it is an automated assistant and offers a human callback. There is a cap on attempts per day and an optional 08:00–19:00 IST window. That window is RBI's rule for lenders' recovery agents, used here as best practice. Production calls need an approved number; for service calls TRAI uses the 1600 series.

## Tamper-evident audit log

Every audit entry stores the SHA-256 of the previous entry's hash plus its own fields (canonical JSON), per business. `GET /api/audit/verify` recomputes the chain; the invoice's activity log shows "Chain verified" or where it breaks. The guard lab edits an entry and shows verification fail.

## Honest limits

- No AI provider key is set on the public demo unless the landing strip says "live". Without keys, extraction uses rules (which read Odia, Hindi and Bengali script too), wording uses fixed templates and Ask Bakaya answers common questions from code. Gnani Evon steps in for Claude when its key is set. The legal engine, ladder, payments and guards are identical either way.
- WhatsApp messages and calls are simulated in the browser; production needs the supplier's own WhatsApp Business number and an approved calling number.
- The MSMED (Amendment) Act 2026 time limits come from two secondary sources and are shown as targets with a commencement caveat, not as settled deadlines.
- The reminder wording experiment needs many reminders before differences mean anything; demo numbers are simulated.
- GSTIN is checked for format and check digit, Udyam for format only; there is no free official verification API.
- The voice-note eval uses generated transcripts, not recorded speech, and starts after speech-to-text, so speech recognition errors and its latency are not in those numbers. The next step is real voice notes from suppliers with hand-checked targets.
- Gnani's default plan allows one request a second and 100,000 LLM tokens a day. Past that, extraction and wording use the offline fallback until midnight IST.
- s.16 interest uses one configured RBI bank rate (6.25% from 4 December 2026) for the whole period; historical rate changes are not applied, and every estimate says so.
- "Get paid now?" figures are estimates: TReDS needs the buyer on RXIL, M1xchange or Invoicemart and its acceptance, and Bakaya has no TReDS integration; MSEFC timing uses the statutory maximum.
- The owner chat and the buyer inbox are simulated WhatsApp; the cluster view's other members are synthetic businesses created with each demo sandbox.
- No merchant has used Bakaya on real invoices yet. Recovery numbers come from a simulation with stated assumptions, not from field data.

## What is simulated

Said out loud in the demo, because judges will ask.

1. **Elapsed days** run on a demo clock (`POST /api/clock`), shown on screen.
2. **WhatsApp messages** to the buyer are generated and stored, not delivered. Production needs a WhatsApp business provider and approved templates.
3. **The buyer call** runs in the browser. Production needs an approved Indian business number.
4. **Payments** are test mode; no money moves. The webhook path is real and signed.
5. **ODR filing**: Bakaya prepares a draft. The owner checks the details and submits separately on the portal.
6. **GSTIN and Udyam** get format checks only.
7. **The demand letter** is a draft for the owner, not legal advice.
8. **Demo businesses, buyers and UPI IDs** are fictional.

## Run it locally

```bash
pnpm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY and SARVAM_API_KEY
pnpm dev
```

Without `DATABASE_URL`, the app uses embedded Postgres (PGlite) in `./.data`. The schema is created and demo data seeded on first request. Without model keys, the app runs on deterministic fallbacks.

Sign in as a demo business:

```bash
curl -c jar -H "Origin: http://localhost:3000" -H "content-type: application/json" \
  -d '{"business_id":"biz_utkal"}' http://localhost:3000/api/session
curl -b jar "http://localhost:3000/api/dashboard?tick=1"
```

## Deploy

`render.yaml` is a Render Blueprint: a free Node web service and a free Postgres database on the private network, with generated session and webhook secrets and the custom domain `bakaya.pallabdas.me`. Set `ANTHROPIC_API_KEY`, `SARVAM_API_KEY` and optionally `PRUNE_API_KEY` and `GNANI_API_KEY` in the dashboard. With both `GNANI_API_KEY` and `SARVAM_API_KEY` set, Sarvam takes over speech and text whenever Gnani is down.

## Business model

- Invoices and basic reminders: free.
- Success fee on recovered overdue money, tiered by invoice age, below the 10–30% that collection agencies charge.
- Fixed fee for the demand letter and filing packet.
- Later: an accountant plan (one CA, many clients), invoice-discounting referrals.

Go-to-market starts in Odisha, through the state MSME department's facilitation councils and RAMP district workshops.

## Repository layout

```
src/lib/
  legal.ts      MSMED Act rules: due date, interest, eligibility
  ladder.ts     reminder ladder timing
  templates.ts  fallback wording in Odia, Hindi, Bengali, English
  agent.ts      Model steps: extraction, reminders, call turns, demand letter
  claude.ts     Claude client, Prune gateway, cost ledger
  voice.ts      Speech routing, business vocabulary and cost records
  evon.ts       Structured text generation and validation
  sarvam.ts     Sarvam chat backup when Gnani is down
  gnani.ts      Gnani requests, voice catalog and embeddings
  calls.ts      browser voice call loop
  repo.ts       tenant-scoped data access, ladder tick, dashboard
  payments.ts   signed test-mode payment events
  auth.ts       signed demo sessions
  api.ts        route wrappers: auth, CSRF, rate limits, validation
  db.ts         Postgres / PGlite adapter; schema.ts; seed.ts
src/app/api/    REST routes (see API.md)
```
