# Business model

How Bakaya plans to make money and where it starts selling. This is a plan: no merchant has used Bakaya on real invoices yet, and there is no billing code in the repository.

## Pricing

- Invoices and basic reminders: free.
- Success fee on recovered overdue money, tiered by invoice age, below the 10 to 30% that collection agencies charge.
- Fixed fee for the demand letter and filing packet.
- Later: an accountant plan (one CA, many clients), invoice-discounting referrals.

## What the product already measures for this

- **Cost of recovery per invoice.** Every model call is recorded in `ai_events` with tokens, estimated cost and, through the Prune gateway, a per-invoice receipt ([`src/lib/claude.ts`](../src/lib/claude.ts)). The ledger shows AI cost per recovered invoice next to money recovered, and each invoice page lists its own model calls. This is the unit cost a success fee has to cover. See [PROVIDERS.md](PROVIDERS.md#sponsor-integrations).
- **Owner steps per invoice.** The ladder benchmark counts how many actions the owner takes by hand against with the ladder (1.9 against 0.6 under the default assumptions). See [RESULTS.md](RESULTS.md#reminder-ladder-against-chasing-by-hand-simulation).
- **The accountant link.** A revocable read-only view for a chartered accountant already exists at `/ca/[token]`, the starting point for an accountant plan. See [user-guide.md](user-guide.md#accountant-view-catoken).
- **"Get paid now?".** Each invoice compares waiting, waiving interest, TReDS and the MSE council in rupees and days, the place where invoice-discounting referrals would sit ([`src/lib/options.ts`](../src/lib/options.ts)). Bakaya has no TReDS integration today.

## Go-to-market

Go-to-market starts in Odisha, through the state MSME department's facilitation councils and RAMP district workshops. The cluster view (`/cluster/[token]`) for a weavers' society or District Industries Centre officer is built for that channel: it shows consenting members' dues and ODR-ready cases in one place.
