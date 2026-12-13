# User guide

What each page of Bakaya does, in the order a first-time visitor meets them. The live site is at [bakaya.pallabdas.me](https://bakaya.pallabdas.me/).

Bakaya has three kinds of user. The **owner** of a micro or small business works in the ledger under `/app`. The **buyer** who owes money gets private links (`/pay`, `/portal`, `/statement`) and never signs in. The owner can also share read-only links with an **accountant** (`/ca`) and a **trade association** (`/cluster`).

Everything in the demo runs on a demo clock with test payments, and messages are stored, not delivered. See [LEGAL.md](LEGAL.md#what-is-simulated) for the full list.

## How it works, in short

1. **Speak the sale.** The owner records a voice note in Odia, Hindi, Bengali or English: who bought, what, how much, when it is due.
2. **Invoice.** Gnani or Sarvam transcribes it. Claude, Evon, Sarvam or built-in rules extract the fields. Code checks the arithmetic, applies the statutory due date and creates a GST invoice (or bill of supply) with a UPI payment link and QR.
3. **Reminder ladder.** Code decides when each step runs; Claude, Evon, Sarvam or fixed wording supplies the words in the buyer's language. Reminders go 3 days before due, on the due day and 3 days after, then an AI voice call at +7 days, a demand letter at +15 and an MSME ODR filing packet at +30. Deadline nudges run on the buyer's own tax and filing dates. The full schedule is in [LEGAL.md](LEGAL.md#the-reminder-ladder).
4. **Interest meter.** The statutory interest runs on the dashboard, with the formula and inputs shown.
5. **Voice call.** The agent says it is automated, asks for a payment date, records a promise to pay or a dispute, and offers a human callback. STOP ends all contact. It can send the pay link while the buyer is still on the line and confirm the payment, in the buyer's language, the moment the signed payment event arrives.
6. **Demand letter.** Code fills the supply record, claims, interest estimate and tax references. Only the courtesy line can vary. The owner approves and sends the letter separately.
7. **Filing packet.** Statement of claim, invoice table, interest computation, eligibility checks, documents list and the full message and call log, for owner review before filing on the MSME ODR portal.
8. **Case clock.** After filing, Bakaya counts down each stage under the MSMED (Amendment) Act 2026 as reported, with a commencement caveat ([LEGAL.md](LEGAL.md#case-clock)).
9. **Payment.** The buyer pays through the link. A signed webhook marks the invoice paid, stops the ladder, and the dashboard shows money recovered against the AI cost of recovering it.

## Landing page (`/`)

<p align="center">
  <img src="images/hero.png" width="760" alt="Bakaya landing page: the headline 'The law gives your buyer 45 days. Bakaya makes them keep to it.' beside an Odia voice note turning into a GST invoice for Shree Ram Textiles with the s.15 due date and s.16 interest counting">
</p>

The landing page ([`src/app/page.tsx`](../src/app/page.tsx)) explains the product and lets a visitor try it without signing in. From top to bottom:

- **Hero.** A sample Odia voice note becomes invoice UHW/26-27/041 for ₹2,33,100, due 28 Oct 2026 under s.15, with s.16 interest counting and an AI call where the buyer promises a date. **Open the demo ledger** goes to `/login`; **Try a sale sentence** jumps to `#try`.
- **Try it (`#try`).** Pick a sample sentence or type your own sale in Odia, Hindi, Bengali or English. Bakaya shows the invoice fields, the s.15 due date, the s.16 interest if the buyer pays late, and an overdue reminder in each language. If a price or quantity is missing it shows the question it would ask the owner instead of guessing. A label says who read the sentence (Claude, Gnani Evon, Sarvam or the built-in rules). Nothing is saved (`POST /api/try`, [`src/components/landing/try-it.tsx`](../src/components/landing/try-it.tsx)).
- **Judge it in two minutes.** Seven numbered stops, each of which opens a private sandbox and lands on the right screen, plus a row of badges showing which AI providers are live or on fallback right now ([`src/components/landing/judge-strip.tsx`](../src/components/landing/judge-strip.tsx)). The stops and what to expect are listed in [RESULTS.md](RESULTS.md#judge-it-in-two-minutes).
- **How it works (`#ladder`), Features (`#features`), The law (`#law`), Languages (`#languages`).** The reminder ladder, the feature groups (Capture, Chase, Talk, Settle, Enforce, Know), an interest calculator for your own invoice amount, and the same reminder in four languages.
- **Compare (`#compare`).** Chasing yourself, a collection agency, filing on the portal alone and Bakaya, side by side.
- **How it is built (`#how`) and What is simulated (`#simulated`).** Links to the evals, the OpenAPI spec, the guard lab and the outcome simulation, and a plain list of what the demo does not do for real.

## Demo sign-in (`/login`)

"Pick a ledger to open." Two demo businesses from Cuttack district, both with late buyers ([`src/app/login/page.tsx`](../src/app/login/page.tsx)):

- **Utkal Handloom Weavers** (`biz_utkal`): handloom sarees and silk from Nuapatna, sold to wholesalers in Surat, Kolkata and Puri.
- **Kalinga Fab Works** (`biz_kalinga`): steel fabrication in Jagatpur, supplying structures to builders in Jharkhand and Odisha.

Clicking a card creates your own private copy of that ledger and opens `/app`. See [Accounts and sign-in](#accounts-and-sign-in).

## Ledger dashboard (`/app`)

<p align="center">
  <img src="images/dashboard.png" width="760" alt="Bakaya ledger dashboard for a demo business: totals for amount owed, overdue, s.16 interest and money recovered, the Collect today list of ranked actions, and the invoice table with s.15 due dates and status stamps">
</p>

The owner's home ([`src/app/app/page.tsx`](../src/app/app/page.tsx)). The sidebar ([`src/components/app/shell.tsx`](../src/components/app/shell.tsx)) links to Ledger, New invoice, Buyers, Activity, Inbox, Reports and the Guard lab, and holds the interface language switch (English, Hindi or Odia for the sidebar, the ledger figures, Collect today and the invoice filters).

### Demo clock

The sidebar's **Demo clock** shows the demo date and has **+1 day**, **+7 days** and a button that resets the date to today (`POST /api/clock`). Moving the clock runs every ladder step that has come due. After each move a **"While you were away"** panel lists what the agent did: reminders sent in four languages, replies read, missed promises, payments and follow-ups ([`src/components/app/away-sheet.tsx`](../src/components/app/away-sheet.tsx)). **Run due steps** in the header runs the same tick without moving the date. **Restore my demo copy**, at the foot of the ledger, restores your copy to its seeded state; nobody else is affected (`POST /api/demo/reset`).

### Guided tour

Seven steps that run the whole story on one invoice ([`src/components/app/demo-tour.tsx`](../src/components/app/demo-tour.tsx)):

1. **Speak a sale.** Creates a GST invoice with the legal due date from a sample sentence.
2. **Let 35 days pass.** The clock jumps; reminders go out before and on the due date, then a firm one citing s.15 and s.16 with the interest so far.
3. **The buyer promises a date.** A WhatsApp reply is recorded as a promise and reminders pause.
4. **The promise is broken.** Ten more days. The buyer's grade drops, the ladder resumes, and the call and demand letter come due.
5. **Draft the demand letter.** The owner reviews, approves and sends it separately.
6. **Prepare the ODR filing.** The MSME ODR application, items a to h of the scheme guidelines, filled from the ledger.
7. **The buyer pays.** The buyer portal shows every open invoice with interest; one tap pays (test mode).

At the end it suggests next things to try: get paid on a call, record a dispute and issue a credit note, start the case clock, ask Bakaya in Odia, set negotiation limits, and the guard lab.

### Header and totals

The header shows the business, the owner, the Udyam number, the category and a "Can claim under s.16" or "Check eligibility" stamp. **Briefing** plays a short spoken summary of the day (text when voice is not set up). **Speak a new sale** opens `/app/new`.

Five totals: owed, overdue (past the s.15 date), s.16 interest (single-rate estimate, monthly rests), recovered, and AI cost per recovery. The interest total opens **Show the working**: a per-invoice breakdown with the s.16 formula, a link to `src/lib/legal.ts` and to the public evals ([`src/components/app/show-working.tsx`](../src/components/app/show-working.tsx)).

### Books toolbar

Imports and exports for the accountant ([`src/components/app/dashboard-extras.tsx`](../src/components/app/dashboard-extras.tsx)):

- **Import unpaid invoices.** Existing unpaid invoices import from a CSV or a Tally export. The importer previews each row's statutory due date and interest before anything is created, and each buyer gets one up-to-date reminder, not a backlog.
- **Match bank statement.** Upload an SBI, HDFC, ICICI, Axis or Kotak export (the formats in `tests/reconcile.test.ts`). Bakaya proposes matches by invoice number, amount, buyer name or the buyer's payment advice UTR, with the reason for each. Nothing applies until the owner ticks it. A short payment that matches TDS is proposed as TDS.
- **Ledger CSV**, **Tally XML** (sales and receipts) and **GSTR-1** (JSON or B2B CSV; needs a supplier GSTIN).

### Ask Bakaya

The owner asks by voice or text, in Odia, Hindi, Bengali or English: "Who owes me most?", "What is due this week?". Claude answers from read-only tools over the owner's own records and the answer is spoken back ([`src/lib/ask.ts`](../src/lib/ask.ts), [`src/lib/ask-tools.ts`](../src/lib/ask-tools.ts)). Without a model key, common questions are answered from code ([`src/lib/ask-rules.ts`](../src/lib/ask-rules.ts)).

### Collect today

Open invoices ranked by amount × days late × buyer risk, raised for owner actions, broken promises, the buyer's 180-day GST credit deadline and claims within 180 days of the limitation bar, each with plain reasons ([`src/lib/worklist.ts`](../src/lib/worklist.ts)). Promises still within their date and disputed invoices are listed apart. Each item links to the invoice, or straight to its call.

### Invoice table and panels below it

- **Invoices**: filter by open, overdue, paid or all; each row shows the buyer, the s.15 due date, balance, interest, status stamp and next step.
- **Ageing**: days past the s.15 due date, with a note on the different MSME-1 clock.
- **Your voice**: record the consent sentence to have reminders and calls in the owner's own voice ([PROVIDERS.md](PROVIDERS.md#voice-cloning-consent)).
- **Your accountant**: create or revoke the read-only accountant link (`/ca/[token]`).
- **Your association**: share totals with a trade association and open its cluster view (`/cluster/[token]`).
- **Negotiation limits**: when a buyer needs time, the agent proposes an instalment plan built by code inside limits the owner set (most parts, latest date, minimum today), and the buyer's "yes" makes it binding. The model never chooses the numbers ([`src/lib/negotiate.ts`](../src/lib/negotiate.ts)).
- **Which reminder works**: each buyer gets one reminder wording (plain, signed by the owner, a social norm computed from the ledger, or a possible tax timing effect), drawn from published field experiments, and the panel shows who paid or replied within 7 days per wording ([`src/lib/experiments.ts`](../src/lib/experiments.ts)). Demo numbers are simulated, and real differences need many reminders.
- **Buyers**: grades from how each buyer has paid, with links to the profile, a statement of account, the buyer portal link and a check of public web signals (not a credit report).
- **Expected cash**: scheduled balances weighted by each buyer's payment history.

## New invoice (`/app/new`)

Three ways to describe a sale ([`src/app/app/new/page.tsx`](../src/app/app/new/page.tsx)):

- **Speak.** Record a voice note. Choose the language or let it detect, and choose who listens (automatic or Sarvam; Odia recordings use Sarvam when it is available). The transcript appears so you can fix any word before Bakaya reads the invoice from it.
- **Type it.** Write the sale in any of the four languages.
- **Photo of a bill.** A photo of a handwritten bill or delivery challan (JPEG, PNG, WebP or GIF, up to 5 MB), read by Claude, with an optional note for anything the photo does not show.

Bakaya then shows a **draft invoice** to check ([`src/components/intake/draft-form.tsx`](../src/components/intake/draft-form.tsx)): the buyer (existing or new, with optional GSTIN), items with quantities and rates, the date goods were accepted, an optional payment date agreed in writing, the computed due date under s.15, and the reminder language. Without a supplier GSTIN it becomes a bill of supply with no GST. When a second model (Featherless) is configured, it re-reads the note and marks any field where the two disagree. Creating the invoice sends it with the pay link.

## Invoice detail (`/app/invoices/[id]`)

<p align="center">
  <img src="images/invoice.png" width="760" alt="An invoice detail page in Bakaya: the header with balance due and s.15 due date, the estimated s.16 interest meter and time limit to claim, the reminder ladder with each step's status, and side panels for payments, disputes and offers">
</p>

Everything about one invoice ([`src/app/app/invoices/[id]/page.tsx`](../src/app/app/invoices/[id]/page.tsx)). Another business's invoice returns "This invoice is not in your ledger."

- **Header.** Invoice date, goods accepted, due date, cash received and balance due, the next action, **Copy pay link**, **Buyer's pay page**, **Print invoice** (PDF with the MSMED Act payment terms), **Open ODR packet** and **ODR application for this buyer**.
- **Meters.** Estimated s.16 interest and the limitation clock: when the claim becomes time-barred (three years, restarted by a part payment or a signed balance confirmation).
- **Reminder ladder.** Each step with its date and status; run due steps for this invoice alone.
- **Buyer messages.** The WhatsApp-style thread. **Simulate a reply from the buyer** sends a reply through the same agent as a real inbound message. A buyer's "already paid" claim is flagged for the owner to check against the bank, never trusted on its own.
- **Voice call.** **Start the call**, talk as the buyer, and **Send pay link now** during the call; when the buyer pays, the agent confirms on the call ("Paid while the buyer was on the call"). The ladder suggests a call 7 days after the due date. Calls are capped per invoice per day.
- **Demand letter.** Draft, review, approve and print. It stays a draft until the owner approves it.
- **E-invoice (IRN).** Paste the signed QR text of an e-invoice to check it ([`src/lib/einvoice.ts`](../src/lib/einvoice.ts)).
- **Proof of delivery.** Attach the signed challan, e-way bill or transporter receipt (JPEG, PNG or PDF, up to 1 MB). The s.15 clock runs from acceptance, and the file goes into the ODR filing bundle.
- **Payments.** Record a payment, a part payment or TDS; set up an instalment plan of up to 6 dated parts (a missed part restarts reminders); create a Razorpay test link. A short payment that matches 0.1% goods TDS, 1 or 2% contract TDS or 2% GST TDS is recorded as TDS, so it settles the invoice instead of being chased or charged interest ([`src/lib/tds.ts`](../src/lib/tds.ts)). With UPI AutoPay on (test mode), each instalment is debited on its date after a notice the day before; debits above ₹15,000 are marked as needing the buyer's approval ([`src/lib/autopay.ts`](../src/lib/autopay.ts)).
- **Disputes.** Disputes pause the ladder. The buyer can raise one on the pay page, in a reply or on a call, and the owner can record one taken by phone. The owner resumes, issues a credit note (which lowers the principal from the due date, so no interest on it), or escalates to ODR ([`src/lib/disputes.ts`](../src/lib/disputes.ts)).
- **Settlement offers.** The owner can offer to waive some or all of the statutory interest if the buyer pays the principal by a date. The buyer accepts with one tap on the pay page. If the date passes, the offer lapses and the full claim stands ([`src/lib/offer-rules.ts`](../src/lib/offer-rules.ts)).
- **Retention and contract type.** Record retention money a government or contractor buyer holds, so Bakaya stops chasing that share early; it moves to its own release invoice.
- **Get paid now?** Keep chasing, waive interest for quick payment, TReDS (company buyers, rate you choose) or the MSE council, in rupees, days and worth today. Estimates, clearly labelled: TReDS needs the buyer on RXIL, M1xchange or Invoicemart and its acceptance, Bakaya has no TReDS integration, and MSEFC timing uses the statutory maximum ([`src/lib/options.ts`](../src/lib/options.ts)).
- **Buyer panel.** How this buyer pays, from your own history only, and the dates that hurt the buyer (day 45, GST 180 days, year end, MSME-1).
- **Cost of recovery** and **Activity log.** Every model call on this invoice with tokens and receipts, and the hash-chained log with "Chain verified" or where it breaks ([LEGAL.md](LEGAL.md#tamper-evident-audit-log)).

### ODR filing packet (`/app/invoices/[id]/packet`)

A printable packet ([`src/components/docs/packet-view.tsx`](../src/components/docs/packet-view.tsx)): statement of claim, eligibility of the claimant, principal outstanding, interest under section 16 with possible tax effects, balance confirmations, documents to attach and the full message and call log. Each invoice shows any recorded dispute and distinguishes letter approval from delivery. Owner notes are local to the printout.

## Buyers (`/app/buyers`)

A directory of buyers with search (buyer, contact, phone or GSTIN), sort and grades that reflect how each buyer has paid your business ([`src/app/app/buyers/page.tsx`](../src/app/app/buyers/page.tsx)). From a buyer's profile, or the Buyers panel on the ledger, the owner can create a **statement of account** (a `/statement/[token]` link), copy the **buyer portal link** (`/portal/[token]`) or open the **MSME-1 statement** for a company buyer ([`src/components/app/buyer-actions.tsx`](../src/components/app/buyer-actions.tsx), [`src/lib/msme1.ts`](../src/lib/msme1.ts)).

### Buyer profile (`/app/buyers/[id]`)

Grade and payment score, open principal, interest so far, average days late, promises kept and broken, open disputes, a days-late chart by invoice, the timeline, every document for that buyer, and **Buyer credit**: limit, credit days (capped at 45 by s.15), exposure and a verdict with a suggested advance before the next sale ([`src/lib/credit.ts`](../src/lib/credit.ts)).

### ODR application (`/app/buyers/[id]/odr`)

The MSME ODR application for one buyer, items a to h of the scheme guidelines, filled from the ledger: seller and buyer details, supply record, amount due with interest, payments received, brief facts and supporting documents, undertakings and signature ([`src/components/docs/odr-view.tsx`](../src/components/docs/odr-view.tsx)). Invoices dated before the Udyam registration date are flagged, because coverage of such supplies is pending before a larger Supreme Court bench. **Download filing bundle (ZIP)** gives the application, invoice copies, approved letters, interest working, communication log, audit-log extract and a pre-flight checklist ([`src/lib/odr-bundle-rules.ts`](../src/lib/odr-bundle-rules.ts)). After filing on the portal, enter the date and the **case clock** counts down each stage.

## Reports (`/app/reports`)

Twelve months of collections from your own ledger, every figure computed in code from invoices and recorded payments ([`src/lib/reports.ts`](../src/lib/reports.ts)): invoiced against collected each month, receivables at month end, days sales outstanding (DSO), Collection Effectiveness Index (CEI), share paid on time, s.16 interest recovered, and buyer concentration ("Who holds your money", top 3 buyers).

## Inbox (`/app/inbox`)

A WhatsApp-style inbox ([`src/app/app/inbox/page.tsx`](../src/app/app/inbox/page.tsx)). In production these go through the WhatsApp Business API; here they are simulated.

- **You ↔ Bakaya (owner chat).** A voice note or a line of text becomes a draft invoice card in the owner's language; "HAAN" (or yes in any of the four languages) creates it; a payment received can be recorded the same way; anything else is answered by Ask Bakaya ([`src/components/app/owner-chat.tsx`](../src/components/app/owner-chat.tsx), [`src/lib/owner-chat-rules.ts`](../src/lib/owner-chat-rules.ts)). Samples include a new sale and "same as last time".
- **Buyer conversations.** One thread per buyer, with call transcripts. Reply as the buyer by text or a recorded voice note to see how the agent reads it.

## Activity (`/app/activity`)

The full feed of what the agent and the owner did, newest first, in India Standard Time, filterable by buyer and by kind of activity, with older entries loaded on demand ([`src/app/app/activity/page.tsx`](../src/app/app/activity/page.tsx)).

## Guard lab (`/lab`)

<p align="center">
  <img src="images/lab.png" width="760" alt="The Bakaya guard lab titled 'Watch Bakaya say no', showing a blocked count out of 14 and a list of attacks such as instructions hidden in a voice note and a forged payment webhook, each marked blocked with its evidence">
</p>

"Watch Bakaya say no." Fourteen attacks run through the product's real code in a throwaway copy of the demo business, which is then deleted ([`src/lib/guard-lab.ts`](../src/lib/guard-lab.ts)). Run one or **Run all**; each result shows the evidence the code returned. The attacks: instructions hidden in a voice note, a model writing its own amount, a buyer claiming the interest was waived, a buyer saying it already paid, a forged payment webhook, reading another business's invoice, a buyer saying STOP, a buyer pushing past the owner's limits, an edited audit log, a tampered GSTIN, a script in a buyer's name, a web page disguised as a delivery challan, a buyer asking to be erased mid-claim, and personal data sent to a model. No sign-in is needed.

## Outcome simulation (`/simulate`)

<p align="center">
  <img src="images/simulate.png" width="760" alt="The Bakaya outcome simulation page comparing chasing by hand with the reminder ladder: sliders for buyer behaviour and the owner's follow-up gap, and a chart of value collected over time for both">
</p>

Compare chasing by hand with the Bakaya ladder on the same synthetic invoices ([`src/components/simulate/simulate-view.tsx`](../src/components/simulate/simulate-view.tsx), [`src/lib/simulate.ts`](../src/lib/simulate.ts)). Sliders set how often a polite reminder works, the share of buyers who delay, the share of chronic non-payers and the owner's follow-up gap; a seed field gives a fresh set of invoices. The chart and totals update in the browser. Buyer behaviour is assumed, so this is not field data; the committed benchmark is in [RESULTS.md](RESULTS.md#reminder-ladder-against-chasing-by-hand-simulation).

## Buyer pay page (`/pay/[token]`)

<p align="center">
  <img src="images/pay.png" width="760" alt="A buyer's pay page in Bakaya for one invoice: supplier and buyer, remaining principal, interest so far under s.16, total due now, a UPI QR code and a test payment button, with a language switch">
</p>

One invoice for the buyer, in the buyer's language (Odia, Hindi, Bengali or English, switchable), opened from the link in each reminder ([`src/components/pay/pay-view.tsx`](../src/components/pay/pay-view.tsx), [`src/lib/pay-page.ts`](../src/lib/pay-page.ts)). The token is unguessable (144 bits) and the page exposes only invoice fields. It shows:

- the invoice lines, remaining principal, s.16 interest so far and total due now;
- a UPI QR code and an "open in UPI app" link, a test payment of the full amount or a part, and a Razorpay test button when configured;
- a receipt after payment, and an invoice copy to print or save as PDF;
- a WhatsApp opt-in that names the supplier (reply STOP to turn reminders off);
- any settlement offer or early-payment discount to accept;
- "Is there a problem with this invoice?" to raise a dispute, which pauses reminders;
- UPI AutoPay set-up for an agreed instalment plan (test mode);
- **Ask about this bill**: the buyer asks by voice or text how much is left, the due date, interest or how to pay.

Every payment here is test mode; no money moves.

## Buyer portal (`/portal/[token]`)

One private link per buyer shows every open invoice from the supplier, in the buyer's language, with interest so far, offers and disputes ([`src/components/portal/portal-view.tsx`](../src/components/portal/portal-view.tsx)). The buyer can:

- pay several invoices at once;
- **Schedule payment** for today or a date within 60 days (a promise only; the s.15 due date stays and s.16 interest continues);
- send payment advice with a transfer reference ("I've paid"), which never marks the invoice paid by itself; the owner's bank matching can use its UTR;
- download the invoices as CSV for their own books;
- under **Your data**, download what is held about them or ask for erasure: automated contact stops and contact details go, while records needed for a legal claim stay ([`src/lib/privacy.ts`](../src/lib/privacy.ts)).

## Statement of account (`/statement/[token]`)

A statement of every open invoice for one buyer, as of the day it was created, with interest shown separately ([`src/lib/statements.ts`](../src/lib/statements.ts)). The buyer responds once: **The balance is correct** or **I disagree**, with their name and role. A confirmed balance is a written acknowledgement, strong evidence for the ODR filing and a restart of the limitation clock.

## Accountant view (`/ca/[token]`)

A revocable, read-only page for the owner's accountant ([`src/components/ca/ca-view.tsx`](../src/components/ca/ca-view.tsx)): debtors (open), overdue past s.15, interest accrued and received, GST on interest received, TDS deducted by buyers to check in Form 26AS / AIS, the audit-chain check, downloads (debtors ledger CSV, Tally XML for the financial year, and last month's GSTR-1 as JSON or CSV), and notes to the owner, which are saved to the owner's audit log.

## Cluster view (`/cluster/[token]`)

For a weavers' society or District Industries Centre officer ([`src/app/cluster/[token]/page.tsx`](../src/app/cluster/[token]/page.tsx), [`src/lib/cluster.ts`](../src/lib/cluster.ts)): consenting members' dues by member, amounts past 45 days, buyers late to many members (matched by GSTIN, and named only when 3 or more members report them), and ODR-ready invoices for a group filing camp. Only members who opted in appear. In the demo, the other members are synthetic businesses created with each sandbox.

## Public API pages

- [`/api/evals`](https://bakaya.pallabdas.me/api/evals): the legal cases, guards, extraction results and ladder benchmark ([RESULTS.md](RESULTS.md)).
- [`/api/openapi`](https://bakaya.pallabdas.me/api/openapi): the OpenAPI 3.1 document, generated from the request validators. The contract is in [API.md](../API.md).
- `/api/config`: which providers are on, the ladder, the legal constants and what is simulated. It never returns keys.

## Accounts and sign-in

There are no passwords and no real accounts. A visitor signs in as one of the two demo businesses on `/login` or from a "Judge it in two minutes" stop.

- **Private sandbox.** Each visitor gets a private sandbox copy of the chosen demo business (`POST /api/demo/start`, [`src/app/api/demo/start/route.ts`](../src/app/api/demo/start/route.ts)), so judges never collide: moving the clock, taking payments or resetting touches only your copy. Sandboxes are dropped after 48 hours by the daily tick (`pruneSandboxes`, [`src/lib/db.ts`](../src/lib/db.ts)). If too many sandboxes exist (`MAX_SANDBOXES`, default 500) the server answers 503 and the page signs you into the shared demo account instead (`POST /api/session`).
- **Session.** The session is a signed, httpOnly, SameSite=Lax cookie (`bk_session`), Secure in production, valid for 7 days ([`src/lib/auth.ts`](../src/lib/auth.ts)). The business is always resolved from the cookie, never from the request, and every query filters on it, so another tenant's invoice returns 404.
- **Sign out.** The sidebar's sign-out button clears the cookie (`DELETE /api/session`).
- **Buyers, accountants and associations** never sign in. Their pages work from unguessable tokens that the owner shares and can revoke.
- **Shared accounts.** A shared demo account cannot enrol an owner voice; use a private sandbox for that.
