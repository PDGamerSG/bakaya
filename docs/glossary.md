# Glossary

Terms used in the Bakaya code and docs, with the file where each one is defined or used most.

## Law, tax and filings

| Term | Meaning | Defined in |
| --- | --- | --- |
| Bakaya | "Dues" in Hindi and Odia; the product's name. | `README.md` |
| MSME | Micro, small or medium enterprise, as classified under the MSMED Act and registered on Udyam. | `src/lib/legal.ts` |
| MSE | Micro or small enterprise. Only MSEs are covered by the delayed-payment rules in Chapter V of the MSMED Act; medium enterprises are not. | `src/lib/legal.ts` (`checkEligibility`) |
| MSMED Act | The Micro, Small and Medium Enterprises Development Act, 2006. Chapter V (ss.15 to 24) covers delayed payments to micro and small suppliers. | `src/lib/legal.ts` |
| MSMED (Amendment) Act 2026 | The 2026 amendment as reported (assent 13 Aug 2026), which adds time limits for mediation, arbitration and recovery. Shown as targets with a commencement caveat. | `src/lib/case-clock.ts` |
| s.2 | Definitions in the MSMED Act, including the appointed day (15 days from acceptance when nothing is agreed in writing). | `src/lib/legal.ts` |
| s.15 | The buyer must pay by the agreed date, never later than 45 days from acceptance or deemed acceptance; 15 days when nothing is agreed in writing. | `src/lib/legal.ts` (`statutoryDueDate`) |
| s.16 | A late buyer owes compound interest with monthly rests at three times the RBI bank rate, notwithstanding any agreement. | `src/lib/legal.ts` (`statutoryInterest`) |
| s.18 | Reference of a delayed-payment dispute to the Micro and Small Enterprises Facilitation Council, now filed through the MSME ODR portal. The 2026 amendment adds sub-sections (3A), (4) and (4A) with time limits. | `src/lib/case-clock.ts`, `src/lib/odr.ts` |
| s.19 (MSMED Act) | To challenge an award, the buyer must first deposit 75% of it. | `src/lib/case-clock.ts` |
| s.19 (Limitation Act) | A part payment before the limitation period ends starts a fresh period; the proviso requires the buyer's written acknowledgement of that payment, so cash with no receipt is not counted. | `src/lib/limitation.ts` |
| s.23 | The buyer cannot deduct statutory interest under s.16 for income tax. | `src/lib/legal-wording.ts` (`INTEREST_TAX_NOTE`) |
| s.43B(h) | Income-tax Act, 1961: a buyer's deduction for dues to a micro or small supplier paid beyond s.15 is deferred to the year of actual payment (FY 2023-24 to FY 2025-26). From 1 April 2026 the same rule is in s.37(2)(g) of the Income-tax Act, 2025. | `src/lib/legal-wording.ts` (`taxReference`) |
| Limitation clock | Three years from the s.15 due date to bring a claim (Limitation Act, 1963, applied to MSMED s.18 by *Silpi Industries*, 2021), restarted by a written acknowledgement or a part payment. | `src/lib/limitation.ts` |
| Case clock | The countdown of each stage after filing: mediation, referral, award, deposit, recovery. | `src/lib/case-clock.ts` |
| Acceptance | The day the buyer accepts the goods or services (or is deemed to). The s.15 clock and day 45 run from it. | `src/lib/legal.ts`, `src/components/intake/draft-form.tsx` |
| Day 45 | 45 days from acceptance; the latest legal due date and the MSME-1 reporting trigger. It can fall after an earlier agreed s.15 date. | `src/lib/insights.ts` (`buyerDeadlines`) |
| Udyam | The government registration for MSMEs. Bakaya checks the Udyam number format (`UDYAM-XX-00-0000000`) and flags invoices dated before the registration date. | `src/lib/legal.ts` (`isValidUdyam`, `supplyBeforeUdyam`) |
| NIC code | National Industrial Classification code. Codes starting 45, 46 or 47 are trade, which Chapter V does not cover. | `src/lib/legal.ts` (`checkEligibility`) |
| MSEFC | Micro and Small Enterprises Facilitation Council, the state body that hears s.18 references. | `src/lib/odr.ts`, `src/lib/options.ts` |
| ODR | Online Dispute Resolution: the MSME ODR portal and scheme through which delayed-payment cases are now filed. Bakaya prepares the application (items a to h), the packet and a ZIP bundle; the owner files. | `src/lib/odr.ts`, `src/lib/odr-bundle-rules.ts` |
| Samadhaan | The legacy MSME Samadhaan portal for MSEFC applications, cited for the low disposal rates. | `docs/LEGAL.md` |
| Demand letter | A letter to the buyer drafted from the ledger at +15 days. Code fills every fact; only the courtesy line is model-written. It stays a draft until the owner approves it. | `src/lib/demand-letter.ts` |
| TReDS | Trade Receivables Discounting System (RXIL, M1xchange, Invoicemart), where an MSME can sell an accepted invoice to a financier. Shown as an option in "Get paid now?"; Bakaya has no TReDS integration. | `src/lib/options.ts` |
| GSTIN | GST identification number, 15 characters. Bakaya checks the format and the mod-36 check digit. Without a supplier GSTIN, an invoice becomes a bill of supply. | `src/lib/legal.ts` (`isValidGstin`) |
| GSTR-1 | The monthly or quarterly GST return of outward supplies. Bakaya prepares B2B JSON and CSV for a period. | `src/lib/gstr1.ts` |
| GST 180 days | Under CGST rule 37 a buyer must reverse input tax credit on an invoice not paid within 180 days. Used as a deadline nudge. | `src/lib/insights.ts`, `src/lib/nudges.ts` |
| MSME-1 (Form I) | The half-yearly return in which specified companies report dues to micro and small suppliers pending beyond 45 days. | `src/lib/msme1.ts`, `src/lib/insights.ts` (`formIPeriod`) |
| E-invoice (IRN) | A GST e-invoice with an Invoice Reference Number and a signed QR code, which Bakaya can check. | `src/lib/einvoice.ts` |
| TDS | Tax deducted at source by the buyer (0.1% on goods, 1 or 2% on contracts, 2% GST TDS). Recorded as settling that part of the invoice, with no interest on it, and listed for the accountant to check in Form 26AS / AIS. | `src/lib/tds.ts` |
| Retention | A share of the invoice a buyer holds until a release date (common with government and contractor buyers). It earns no interest before release and moves to its own release invoice. | `src/lib/retention-rules.ts` |
| Credit note | A reduction of the invoice amount. It lowers the principal from the due date, so no interest runs on it. | `src/lib/legal.ts` (`interestWithPayments`) |
| RBI bank rate | The rate s.16 is based on; `RBI_BANK_RATE_PCT`, default 6.25% from 4 December 2026, so 18.75% a year. | `src/lib/legal.ts` (`BANK_RATE_PCT`) |

## Payments and money views

| Term | Meaning | Defined in |
| --- | --- | --- |
| UPI | Unified Payments Interface. Each invoice has a UPI payment link and QR code. | `src/lib/pay-page.ts` |
| UPI AutoPay | A UPI mandate the buyer approves once so each instalment is debited on its date, with a notice the day before. Debits above ₹15,000 also need the buyer's approval. Test mode only. | `src/lib/autopay.ts` |
| Pay link | The buyer's private page for one invoice, `/pay/[token]`, with a 144-bit random token. | `src/lib/util.ts` (`token`), `src/lib/pay-page.ts` |
| Buyer portal | The buyer's private page for every open invoice from one supplier, `/portal/[token]`. | `src/lib/portal.ts` |
| Statement of account | A list of a buyer's open invoices that the buyer can confirm or dispute once, at `/statement/[token]`. A confirmation is a written acknowledgement. | `src/lib/statements.ts` |
| Payment advice | Transfer details a buyer sends from the portal. It never marks an invoice paid by itself; its UTR helps bank matching. | `src/lib/reconcile-advice.ts` |
| UTR | Unique Transaction Reference of a bank transfer, used to match statement lines to payment advice. | `src/lib/reconcile.ts` |
| DSO | Days sales outstanding: receivables at month end divided by sales in the 90 days before, times 90. Lower is better. | `src/lib/reports.ts` |
| CEI | Collection Effectiveness Index: (opening + sales − closing) ÷ (opening + sales − closing current) × 100. Higher is better. | `src/lib/reports.ts` |
| Collect today | The ranked worklist of open invoices: balance × lateness × buyer risk, raised for owner actions, broken promises and near deadlines. | `src/lib/worklist.ts` |
| Grade | A buyer's letter grade from how it has paid: on time, late, broken promises. | `src/lib/insights.ts` (`scoreBuyer`) |
| Settlement offer | The owner's offer to waive some or all statutory interest if the buyer pays the principal by a date. It lapses after the date. | `src/lib/offer-rules.ts` |
| Negotiation limits | The most parts, latest date and minimum payment today that the agent may offer in an instalment plan without asking the owner. | `src/lib/negotiate.ts` |
| Cost of recovery | The AI cost recorded for an invoice in `ai_events`, shown against money recovered. | `src/lib/claude.ts` |

## Product mechanics

| Term | Meaning | Defined in |
| --- | --- | --- |
| Reminder ladder | The fixed sequence of steps after an invoice: reminders at −3, 0 and +3 days from the due date, an AI call at +7, a demand letter at +15 and an ODR packet at +30. Code decides when; a model or fixed wording supplies the words. | `src/lib/ladder.ts` (`LADDER`) |
| Deadline nudge | One short factual message before a date that costs the buyer (day 45, MSME-1, GST 180 days, year end), sent once. | `src/lib/nudges.ts` |
| Tick | One run of every ladder step and nudge that has come due. A GitHub Actions job runs it daily through `/api/cron/tick`; moving the demo clock also runs it. | `src/lib/repo.ts`, `.github/workflows/daily-tick.yml` |
| Demo clock | A per-business day offset (`clock_offset_days`) that moves the demo date forward, so a month of reminders can be seen in seconds. | `src/app/api/clock`, `src/components/app/shell.tsx` |
| Sandbox | A private copy of a demo business created for each visitor, so nobody else's clicks change it. Dropped after 48 hours. | `src/lib/db.ts` (`createSandbox`, `pruneSandboxes`) |
| Guard lab | The `/lab` page that runs 14 attacks against the real code in a throwaway sandbox and shows the evidence for each block. | `src/lib/guard-lab.ts` |
| Placeholder | A token such as `{AMOUNT}`, `{INVOICE}`, `{DUE}`, `{LINK}`, `{INTEREST}` or `{PROMISE}` that a model writes instead of a real value. Code fills it from the database and rejects output that drops one or writes its own number, amount, date or link. | `src/lib/wording-guard.ts` (`acceptModelWording`) |
| Untrusted input | Voice transcripts and buyer replies, wrapped as data in every prompt so the model only classifies them and never follows instructions in them. | `src/lib/agent.ts` |
| Redaction | Masking phone numbers, emails, UPI IDs, PAN and Aadhaar-like numbers before any model call, and restoring them in the answer. | `src/lib/redact.ts` |
| Audit chain | The append-only audit log in which each entry stores the SHA-256 of the previous entry's hash plus its own fields, so an edit or deletion shows. | `src/lib/audit-chain.ts` |
| Rules extractor | The offline, deterministic extractor that reads a sale with no model; the last fallback. | `src/lib/extract-rules.ts` |
| Second opinion | A Featherless open model that re-extracts a voice note and flags fields where it disagrees. | `src/lib/featherless.ts`, `src/lib/agreement.ts` |
| Cluster view | The `/cluster/[token]` page for a trade association: consenting members' dues, buyers late to many members (named only at 3 or more members) and ODR-ready cases. | `src/lib/cluster.ts` |
| Accountant link | A revocable read-only page for the owner's chartered accountant, `/ca/[token]`. | `src/lib/ca-share.ts` |
| HAAN | Hindi "yes". In the owner chat it, or yes in Odia, Bengali or English, confirms a draft invoice. | `src/lib/owner-chat-rules.ts` |
| Khata | Hindi and Odia for a ledger account. Kept as a colour token name (`--khata`) in the styles; the older bahi-khata ledger look was retired. | `src/app/globals.css`, `DESIGN.md` |

## Providers and models

| Term | Meaning | Defined in |
| --- | --- | --- |
| Prune | The LLM gateway every Claude call goes through when `PRUNE_API_KEY` is set. It tags calls per business, step and invoice and returns a cost receipt. | `src/lib/claude.ts` |
| Gnani | The Indian voice AI provider behind Prisma, Timbre, Vachana and Evon, reached at `api.vachana.ai`. | `src/lib/gnani.ts` |
| Prisma | Gnani's speech-to-text model, `prisma-v3.0`. | `src/lib/speech.ts` |
| Timbre | Gnani's text-to-speech model, `timbre-v3.0`. | `src/lib/speech.ts` |
| Vachana | Gnani's voice-cloning model, `vachana-vc-v1`, used for reminders in the owner's own voice after spoken consent. | `src/lib/speech.ts`, `src/lib/voice-consent.ts` |
| Evon | Gnani's chat model, `evon-v3.5`, the second choice for structured text after Claude. | `src/lib/evon.ts` |
| Sarvam | The backup provider for speech (`saaras:v4`, `bulbul:v4-flash`) and structured text (`sarvam-105b`), and the only one used for Odia speech. | `src/lib/speech.ts`, `src/lib/sarvam.ts` |
| Cooldown | The period (default 60 seconds, `GNANI_COOLDOWN_SECONDS`) after a Gnani outage sign during which Bakaya goes straight to Sarvam. | `src/lib/gnani.ts` |
| PGlite | Embedded Postgres used when no `DATABASE_URL` is set, stored in `./.data/pglite`. | `src/lib/db.ts` |
| OIDC | OpenID Connect. GitHub Actions jobs prove who they are with a short-lived OIDC token instead of a stored secret. | `src/lib/oidc.ts`, `src/lib/cron-auth.ts` |
