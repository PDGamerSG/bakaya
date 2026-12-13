# Legal rules

The law Bakaya applies, where each rule lives in the code, and what the demo simulates. The legal engine is code, not a prompt: due dates, interest, eligibility, ladder timing and deadlines come from pure functions with unit tests and the public cases on [/api/evals](https://bakaya.pallabdas.me/api/evals). Nothing here is legal advice.

## The problem

About **Rs 8.1 lakh crore** owed to Indian MSMEs is stuck in delayed payments ([Economic Survey 2025-26, as reported](https://www.businesstoday.in/industry/story/rs-81-lakh-crore-stuck-in-dues-msme-growth-hinges-on-dispute-reform-warns-white-paper-518307-2026-02-27)). The law is on the supplier's side. The MSMED Act, 2006 says a buyer must pay a covered supplier by the written due date, at most **45 days** from acceptance or deemed acceptance (15 days without written terms), and a late buyer owes **compound interest at three times the RBI bank rate** that no contract can waive. Yet the official channel is barely used. On the legacy [Samadhaan portal](https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx), Odisha's council disposed of about **1.7%** of applications, against about 25.5% nationally.

Using the law takes legal language, paperwork and an English web portal. A weaver in Nuapatna or a fabricator in Jagatpur has none of these. They have a phone and a voice.

## The legal engine

[`src/lib/legal.ts`](../src/lib/legal.ts). Rules in code.

| Rule | Source | Implementation |
|---|---|---|
| Due date | MSMED Act s.15 | Agreed date, capped at 45 days from acceptance. 15 days when nothing is agreed in writing. `statutoryDueDate`, [`src/lib/legal.ts:49`](../src/lib/legal.ts#L49). |
| Interest | s.16 | `A = P × (1 + 3r/12)^m`, monthly rests from the day after the due date, pro rata for part months. `r` is the RBI bank rate, configurable (`RBI_BANK_RATE_PCT`, default 6.25% from [4 December 2026](https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64116), so 18.75% p.a.; [`src/lib/legal.ts:22`](../src/lib/legal.ts#L22)). Estimates use one rate throughout and omit historical rate changes. `statutoryInterest`, [`src/lib/legal.ts:103`](../src/lib/legal.ts#L103). Part payments, credit notes and retention: `interestWithPayments`, [`src/lib/legal.ts:234`](../src/lib/legal.ts#L234). |
| Statutory interest | [MSMED Act s.23](https://dcmsme.gov.in/MSMED2006.pdf) | The buyer cannot deduct statutory interest (`INTEREST_TAX_NOTE`, [`src/lib/legal-wording.ts:30`](../src/lib/legal-wording.ts#L30)). |
| Purchase deduction | [Income-tax Act, 1961, s.43B(h)](https://www.incometaxindia.gov.in/documents/20117/6507196/Circular-1-2024.pdf/a88097f3-169d-65fa-2232-0e8d47076331?t=1762868793763&version=1.0#page=68) for FY 2023-24 through FY 2025-26. [Income-tax Act, 2025, s.37(2)(g) read with s.37(1) and (3)](https://www.incometaxindia.gov.in/documents/20117/43006/Income-tax-Act-2025_2026_2026-08-25_10-41-45_a1d3cd_en.pdf/b6240d88-c54c-d2b6-04ee-5703d0bcde4f#page=55) for tax years starting on or after 1 April 2026. | For covered micro or small enterprise dues beyond s.15, the otherwise allowable business deduction is deferred to the year of actual payment. The return-filing grace period does not apply. Check the buyer's tax regime and books. Turnover can matter for presumptive taxation, which may allow no separate purchase deduction. `taxReference` and `deductionNote`, [`src/lib/legal-wording.ts:17`](../src/lib/legal-wording.ts#L17). |
| [MSME-1](https://www.mca.gov.in/bin/dms/getdocument?mds=5d6WlpyCZCPzZo0CHi%252B7oA%253D%253D&type=open#page=5) | Specified companies | Check half-yearly reporting for dues pending more than 45 days from acceptance or deemed acceptance. A name match alone cannot establish the duty. Periods: `formIPeriod`, [`src/lib/insights.ts:41`](../src/lib/insights.ts#L41); statement: [`src/lib/msme1.ts`](../src/lib/msme1.ts). |
| Eligibility | Udyam; s.2 | Udyam number format, micro or small, NIC code not 45/46/47 (traders are outside Chapter V). `checkEligibility`, [`src/lib/legal.ts:156`](../src/lib/legal.ts#L156). |
| Open question | Supreme Court reference | Whether Udyam registration must pre-date the contract is flagged, not decided. `supplyBeforeUdyam`, [`src/lib/legal.ts:334`](../src/lib/legal.ts#L334), marks invoices dated before registration in the ODR application and the filing checklist. |
| Filing | s.18 | [ODR Scheme Guidelines §12.3.2](https://odr.msme.gov.in/assets/pdf/MSE_Scheme_on_ODR_for_Delayed_Payment_Guidelines.pdf) make pre-council settlement voluntary with both parties' consent. |

GSTIN gets a format and check-digit (mod 36) test (`isValidGstin`, [`src/lib/legal.ts:152`](../src/lib/legal.ts#L152)); Udyam gets a format test only. There is no free official verification API.

### Worked example

₹2,33,100 due on 28 October 2026 and 45 days overdue on 12 December 2026, at 18.75% p.a., carries ₹5,368.43 of interest: one monthly rest (₹2,33,100 × 1.5625% = ₹3,642.19) plus 14 days pro rata on the compounded amount (₹2,36,742.19 × 1.5625% × 14/30 = ₹1,726.24). This is the invoice on the landing page ([`src/components/landing/hero.tsx`](../src/components/landing/hero.tsx)).

## The reminder ladder

Code decides when each step runs; a model or fixed wording only supplies the words. The offsets are days from the s.15 due date, in `LADDER` at [`src/lib/ladder.ts:29`](../src/lib/ladder.ts#L29):

| When | Step | Waits for the owner? |
|---|---|---|
| Invoice date | Invoice sent with payment link | No |
| 3 days before due | Polite reminder | No |
| Due day | Reminder | No |
| +3 days | Firm reminder citing sections 15 and 16 and the interest so far | No |
| +7 days | AI voice call to the buyer in their language | Yes, the call is marked ready |
| +15 days | Demand letter drafted for the owner's approval | Yes, it stays a draft until approved |
| +30 days | MSME ODR filing packet prepared | Yes, the owner files separately |

Step statuses are `pending`, `done`, `ready`, `awaiting_approval`, `approved` and `skipped` ([`src/lib/ladder.ts:57`](../src/lib/ladder.ts#L57)). A step is skipped once the invoice is paid or the buyer says STOP. A call is blocked while the invoice is settled, stopped, disputed or inside a promise date (`callBlockReason`, [`src/lib/ladder.ts:3`](../src/lib/ladder.ts#L3)).

The ladder runs by itself once a day. A scheduled GitHub Actions job ([`.github/workflows/daily-tick.yml`](../.github/workflows/daily-tick.yml), 03:30 UTC) calls `/api/cron/tick` with a GitHub OIDC token, which the server verifies against GitHub's keys ([`src/lib/oidc.ts`](../src/lib/oidc.ts), [`src/lib/cron-auth.ts`](../src/lib/cron-auth.ts)). No shared secret is needed; `CRON_SECRET` is an optional second way in.

### Deadline nudges

The ladder runs on the supplier's clock. Deadline nudges run on the buyer's clock instead: the dates when staying unpaid starts to cost the buyer with the tax and corporate regulators ([`src/lib/nudges.ts`](../src/lib/nudges.ts), dates from `buyerDeadlines` at [`src/lib/insights.ts:142`](../src/lib/insights.ts#L142)).

| Deadline | Nudge goes out | Applies when |
|---|---|---|
| Day 45 from acceptance (independent of the s.15 date, which may be earlier) | 7 days before | Supplier is an eligible micro or small enterprise |
| MSME-1 (Form I) filing date | 14 days before | Buyer looks like a company, supplier eligible |
| GST 180-day input credit reversal (CGST rule 37) | 14 days before | The invoice carries GST |
| Year end, 31 March (deduction timing) | 21 days before | Supplier eligible |

The windows are `NUDGE_WINDOW` at [`src/lib/nudges.ts:17`](../src/lib/nudges.ts#L17). A nudge goes only to an open invoice already past its s.15 date, not while a promise to pay is still within its date, at most one per tick, and each deadline only once (`nudgeKey`, [`src/lib/nudges.ts:66`](../src/lib/nudges.ts#L66)). Each is one short factual message in fixed wording, with amounts written by code.

## Case clock

After filing, Bakaya counts down each stage under the MSMED (Amendment) Act 2026 as reported (assent 13 Aug 2026). `caseClock`, [`src/lib/case-clock.ts:59`](../src/lib/case-clock.ts#L59):

| Stage | Limit | Section as reported |
|---|---|---|
| Mediation | 90 days from the reference | s.18(3A) |
| Referral to arbitration | 30 days after mediation ends | s.18(4) |
| Award | 90 days after pleadings are complete | s.18(4A) |
| Challenge | Buyer deposits 75% of the award; the supplier can ask for part release after 6 months | s.19 |
| Recovery | As arrears of land revenue, if unpaid and not challenged | s.18A (new), once in force |

Commencement is reported differently by different sources ([Bar & Bench](https://www.barandbench.com/law-firms/view-point/the-msmed-amendment-act-2026-reinforcing-the-regime-for-timely-payments), [BUSY](https://busy.in/business-updates/msme-amendment-act-2026-what-businesses-should-know/)), so every date is shown as a target with the caveat in `CASE_CAVEAT` ([`src/lib/case-clock.ts:51`](../src/lib/case-clock.ts#L51)), not as a settled deadline.

## Limitation clock

Each invoice shows when the claim becomes time-barred: three years from the s.15 due date, restarted by a part payment or a signed balance confirmation before the bar (Limitation Act, 1963, ss.18 and 19; *Silpi Industries v Kerala SRTC*, 2021, held that the Act applies to MSMED s.18). Under the s.19 proviso a cash payment with no written acknowledgement does not restart the clock, so it is shown and not counted. `limitationClock`, [`src/lib/limitation.ts:23`](../src/lib/limitation.ts#L23). Collect today raises claims within 180 days of the bar ([`src/lib/worklist.ts`](../src/lib/worklist.ts)).

## WhatsApp and calling rules

- **WhatsApp.** Meta's Business Messaging Policy prohibits *debt collection* as a business type. Bakaya is built so that it never messages as a collector ([`src/lib/whatsapp.ts`](../src/lib/whatsapp.ts)):
  - Each reminder goes from the **supplier's own** WhatsApp Business number, about the supplier's own invoice.
  - Reminders are **utility** templates from Meta's Template Library (PAYMENTS topic: payment due reminder, payment overdue). Template names are in `TEMPLATE_FOR`, [`src/lib/whatsapp.ts:28`](../src/lib/whatsapp.ts#L28), and can be overridden with the `WA_TEMPLATE_*` variables.
  - They go only to buyers who **opted in** on the invoice page. The opt-in names the supplier.
  - Replying **STOP** withdraws consent and halts the reminders; **START** gives it ([`src/lib/keywords.ts`](../src/lib/keywords.ts)). Inbound replies arrive on a signed webhook (`X-Hub-Signature-256`, [`src/app/api/webhooks/whatsapp/route.ts`](../src/app/api/webhooks/whatsapp/route.ts)) and go through the same agent as the in-app simulator.
  - Without Cloud API keys, messages are stored and shown, marked `simulated`.
- **Calls.** Every call says up front that it is an automated assistant and offers a human callback. There is a cap on attempts per invoice per day (`CALLS_PER_DAY`, default 3) and an optional 08:00 to 19:00 IST window (`CALL_HOURS_ENFORCED=true`); see `CALL_POLICY` at [`src/lib/calls.ts:151`](../src/lib/calls.ts#L151). That window is RBI's rule for lenders' recovery agents, used here as best practice. Production calls need an approved number; for service calls TRAI uses the 1600 series.

## Tamper-evident audit log

Every audit entry stores the SHA-256 of the previous entry's hash plus its own fields (canonical JSON, sorted keys), per business ([`src/lib/audit-chain.ts`](../src/lib/audit-chain.ts)). Editing or deleting an entry breaks every hash after it. `GET /api/audit/verify` recomputes the chain (`verifyChain`, [`src/lib/audit-chain.ts:22`](../src/lib/audit-chain.ts#L22)); the invoice's activity log shows "Chain verified" or where it breaks. The guard lab edits an entry and shows verification fail. The same log becomes the annexure of the filing packet.

## What is simulated

Said out loud in the demo, because judges will ask. `/api/config` returns the same list under `simulated`.

1. **Elapsed days** run on a demo clock (`POST /api/clock`), shown on screen.
2. **WhatsApp messages** to the buyer are generated and stored, not delivered. Production needs a WhatsApp business provider and message formats approved by Meta.
3. **The buyer call** runs in the browser. Production needs an approved Indian business number.
4. **Payments** are test mode; no money moves. The webhook path is real and signed.
5. **ODR filing**: Bakaya prepares a draft. The owner checks the details and submits separately on the portal.
6. **GSTIN and Udyam** get format checks only.
7. **The demand letter** is a draft for the owner, not legal advice.
8. **Demo businesses, buyers and UPI IDs** are fictional.

## See also

- [RESULTS.md](RESULTS.md) for the 23 public legal cases and how to rerun them.
- [user-guide.md](user-guide.md) for where each rule shows up on screen.
- [glossary.md](glossary.md) for the terms used here.
