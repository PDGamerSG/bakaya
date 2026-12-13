# Bakaya

- Pallab ([@PDGamerSG](https://github.com/PDGamerSG))
- Sri ([@Sriramdevs](https://github.com/Sriramdevs))
- Aditya ([@hydraofmalice](https://github.com/hydraofmalice))

Live link: [bakaya.pallabdas.me](https://bakaya.pallabdas.me/)

<p align="center">
  <img src="docs/images/hero.png" width="760"
       alt="Bakaya's landing page: the headline 'The law gives your buyer 45 days. Bakaya makes them keep to it.' above an Odia voice note turned into a GST invoice for Shree Ram Textiles, Surat, total 2,33,100 rupees, due under s.15 on 28 Oct 2026">
</p>

Judges: start with the [judge guide](JUDGING.md), then run `scripts/verify.sh` to repeat every CI check on your machine.

Bakaya gets India's micro and small businesses paid. The owner says the sale out loud in Odia, Hindi, Bengali or English. Bakaya writes the GST invoice with the legal due date, reminds and calls the buyer in the buyer's language, and if the buyer still does not pay, prepares the demand letter and the MSME online dispute (ODR) filing under the MSMED Act, 2006. *Bakaya* means "dues" in Hindi and Odia. It was built at HackOdisha 6.0, starting 12 December 2026.

The repository holds one Next.js app: the landing page, the owner's ledger, the buyer's pay page and portal, the guard lab and the outcome simulation, the HTTP API behind them, the legal engine that computes due dates and statutory interest in code, the reminder ladder, the speech and model adapters with offline fallbacks, the Postgres schema, 64 test files, and the evaluation scripts whose results are committed under `results/`.

## Features

| Feature | What it does |
| --- | --- |
| Voice note to invoice | A spoken or typed sale becomes a GST invoice (or bill of supply) with the s.15 due date, a UPI pay link and a QR code. Code checks the arithmetic. |
| Reminder ladder | Reminders go out by themselves: 3 days before due, on the due day, a firm reminder at +3 days citing ss.15 and 16, an AI voice call at +7, a demand letter draft at +15 and the ODR packet at +30. One combined message per buyer. |
| Statutory interest meter | Compound interest at three times the RBI bank rate, with monthly rests, runs on every overdue invoice, with the formula and inputs shown. |
| Voice call that collects | The agent says it is automated, asks for a date, records a promise or a dispute, sends the pay link during the call and confirms the payment the moment the signed webhook arrives. |
| Demand letter and ODR filing | Code fills the claim, the interest working and the evidence log. The owner approves the letter and gets a filing packet, an ODR application and a ZIP bundle to submit on the government portal. |
| Buyer pay page and portal | Every open invoice in the buyer's language, interest so far, pay several at once, schedule payment, send payment advice, raise a dispute, download or erase their data. |
| Money views for the owner | Collect today ranks what to chase and why. Reports show twelve months of DSO and collection effectiveness. Buyer profiles, credit checks, bank statement matching, Tally XML and GSTR-1 export. |
| Guard lab and public evals | 14 attacks run against the real code in throwaway sandboxes at `/lab`, and 23 hand-worked legal cases run live at `/api/evals`. |

## How it works

The owner speaks a sale, code turns it into a legally dated invoice, and a daily tick moves every unpaid invoice up the reminder ladder until the buyer pays.

```mermaid
flowchart TB
  owner["Owner<br/>voice note, text or Tally CSV"]
  subgraph app["Next.js app · src/app and src/lib"]
    direction LR
    intake["Speech and extraction<br/>voice.ts, agent.ts, extract-rules.ts"] --> legal["Legal engine in code<br/>legal.ts: s.15 due date, s.16 interest"]
    tick["Daily tick<br/>ladder.ts, nudges.ts"] --> words["Wording with placeholders<br/>agent.ts, templates.ts"]
  end
  db[("Postgres or PGlite<br/>invoices, buyers, messages,<br/>calls, audit_log")]
  models["Model providers<br/>Claude via Prune, Gnani, Sarvam"]
  cron["GitHub Actions<br/>daily-tick.yml with OIDC"]
  buyer["Buyer<br/>WhatsApp, call, pay page"]
  pay["Signed payment webhook<br/>Razorpay test mode"]

  owner --> intake
  legal --> db
  cron --> tick
  db --> tick
  words --> buyer
  intake -.-> models
  words -.-> models
  buyer --> pay
  pay --> db
```

The owner's voice note goes through speech to text and field extraction. Models from Gnani, Sarvam or Claude help when they answer, and built-in rules take over when they do not. The legal engine then sets the due date and stores the invoice. Once a day a GitHub Actions job calls `/api/cron/tick` with an OIDC token. The ladder decides which step each invoice is due for, a model or a template writes the words with `{AMOUNT}`-style placeholders, and code fills every number from the database before anything reaches the buyer. When the buyer pays, a signed webhook marks the invoice paid and stops the ladder. Every step is written to a hash-chained audit log. [The architecture notes](docs/ARCHITECTURE.md) have the component diagram, the request flows and the data model.

## Screenshots

Taken from the live site at 1440 × 900 in headless Chrome, light theme, with reduced motion turned on, using a fresh demo sandbox of the fictional business Utkal Handloom Weavers.

<p align="center">
  <img src="docs/images/dashboard.png" width="860"
       alt="The owner's ledger for Utkal Handloom Weavers: the Books toolbar, the seven-step guided demo, and cards for 25,42,717 rupees owed, 16,15,462 overdue, 43,212.45 of s.16 interest and 48,38,652.82 recovered, with the demo clock in the sidebar">
  <br><em>The ledger: what is owed, what is late, the interest built up, and the guided demo.</em>
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/invoice.png"
         alt="Invoice UHW/26-27/010 for Ujjwal Exports Pvt Ltd, 159 days overdue, balance 1,52,145 rupees, estimated s.16 interest 12,777.40 rupees with the formula, and payment and tax checks for the buyer"></td>
    <td width="50%"><img src="docs/images/lab.png"
         alt="The guard lab after Run all: 14 of 14 attacks blocked, including instructions hidden in a voice note, a model writing its own amount and a forged payment webhook, each with the evidence"></td>
  </tr>
  <tr>
    <td><em>An overdue invoice: the s.16 interest with its working, and the tax checks.</em></td>
    <td><em>The guard lab: each attack runs through the real code and shows why it was blocked.</em></td>
  </tr>
</table>

More screens, including the buyer's pay page and the outcome simulation, are in [the user guide](docs/user-guide.md).

## Tech stack

| Component | Purpose | License |
| --- | --- | --- |
| Next.js 16 and React 19 | Pages, server rendering and the API routes | MIT |
| TypeScript and zod 4 | Types and validation of every request body | Apache 2.0, MIT |
| Postgres via `pg`, or PGlite | The ledger on Render, or embedded Postgres in `./.data` locally | MIT, Apache 2.0 |
| Tailwind CSS 4, shadcn, Base UI | Styling and accessible UI primitives | MIT |
| motion, NumberFlow, recharts | The interest counter, animated numbers and report charts | MIT |
| GSAP and Lenis | Scroll animation of the ladder on the landing page | GSAP standard license, MIT |
| Anthropic SDK through the Prune gateway | Claude for extraction, wording, call turns and the letter's courtesy line | Apache 2.0 (SDK) |
| Gnani and Sarvam APIs | Speech to text, text to speech, voice cloning and the Evon and Sarvam text models | Commercial APIs |
| Razorpay and WhatsApp Cloud API | Test-mode payments and supplier-owned WhatsApp messages, both with signed webhooks | Commercial APIs |
| Vitest | Unit and integration tests | MIT |

Fonts, icons and other bundled third-party parts are listed in [the third-party notices](THIRD_PARTY_NOTICES.md).

## Quick start

You need Node 22 and pnpm 10.18 (run `corepack enable`; `package.json` pins the version). No API keys are needed: without them every model step uses its offline fallback, and without `DATABASE_URL` the app uses embedded Postgres. If a step fails, see [the troubleshooting guide](docs/TROUBLESHOOTING.md).

```bash
git clone https://github.com/PDGamerSG/bakaya.git
cd bakaya
corepack enable
cp .env.example .env.local    # optional keys are listed in docs/CONFIGURATION.md
pnpm install
pnpm dev                      # http://localhost:3000
```

The schema is created and the demo businesses are seeded on the first request. Open the landing page and click "Open the demo" for a private sandbox, or sign in from a terminal:

```bash
curl -c jar -H "Origin: http://localhost:3000" -H "content-type: application/json" \
  -d '{"business_id":"biz_utkal"}' http://localhost:3000/api/session
curl -b jar "http://localhost:3000/api/dashboard?tick=1"
```

To run the production image instead:

```bash
docker build -t bakaya .
sed -E 's/[[:space:]]+#.*$//; /^[[:space:]]*#/d; /^[[:space:]]*$/d' .env.example > docker.env
docker run --env-file docker.env -e SESSION_SECRET="$(openssl rand -hex 32)" \
  -e PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)" -p 3000:3000 bakaya
```

### Checks

Run every check with one command: `scripts/verify.sh` (add `SKIP_DOCKER=1` without Docker). Or one at a time:

```bash
pnpm lint
pnpm exec next typegen && pnpm exec tsc --noEmit
pnpm test
pnpm bench:ladder && git diff --exit-code results/ladder-benchmark.json
pnpm build
```

`.github/workflows/ci.yml` runs these on every pull request and every push to `main` in the `check` job. Its `docker` job builds the image, starts it with the variables from `.env.example`, and waits for `/api/health` to report the database up. The voice-note extraction eval runs against the deployed service from the manual `evals.yml` workflow, because it uses the live model quota.

### Deploy

The live site runs on Render from the blueprint in `render.yaml`: a Node web service in Singapore that builds `main` with `pnpm build`, a Postgres database, generated session and webhook secrets, the health check `/api/health` and the domain `bakaya.pallabdas.me`. Model, payment and WhatsApp keys are set in the Render dashboard. `daily-tick.yml` runs the ladder once a day and `keep-warm.yml` pings the service every 10 minutes. See [the deployment notes](docs/operations/deployment.md).

## Repository map

| Path | What it holds |
| --- | --- |
| `src/app/` | Pages: landing, login, the owner app under `app/`, pay page, buyer portal, accountant view, cluster view, guard lab, simulation |
| `src/app/api/` | The HTTP API, one folder per resource. Described in [API.md](API.md) and served as OpenAPI 3.1 at `/api/openapi` |
| `src/lib/` | Server logic: `legal.ts`, `ladder.ts`, `agent.ts`, `repo.ts`, `db.ts`, `schema.ts`, the provider adapters and the guards |
| `src/components/` | UI by area: `landing`, `app`, `invoice`, `intake`, `pay`, `portal`, `lab`, `simulate`, `docs` (printable letters and packets), `ui` |
| `tests/` | Vitest suites for the legal engine, ladder, extraction, guards, exports, portal and more |
| `scripts/` | Dataset builder, intake eval, ladder benchmark, and `verify.sh` |
| `data/`, `results/` | The intake dataset splits and the committed eval and benchmark reports |
| `.github/workflows/` | CI, the daily ladder tick, the manual evals run and the keep-warm ping |
| `render.yaml`, `Dockerfile` | The Render blueprint and the container image |
| `.env.example` | Every setting with its default. Copy it to `.env.local`, which git ignores |

## Documentation

- [Judge guide](JUDGING.md): each scoring area mapped to a command, a file and the expected result.
- [Documentation index](docs/README.md): every document in reading order.
- [Architecture](docs/ARCHITECTURE.md): how the parts fit together, the request flows, the data model and deployment.
- [User guide](docs/user-guide.md): each page of the site and what it does.
- [Measured results](docs/RESULTS.md): voice-note extraction on the deployed service, the offline fallback and the ladder benchmark, with every miss.
- [The law in code](docs/LEGAL.md): the problem, the legal engine, the ladder, WhatsApp and calling rules, and what is simulated.
- [Models and providers](docs/PROVIDERS.md): which model does which job, the Gnani integration and the fallback order.
- [Configuration](docs/CONFIGURATION.md): every environment variable, its default, and what reads it.
- [HTTP API](API.md): every route, its input and output.
- [Threat model](docs/security/threat-model.md): what data the app holds and how each part is protected.
- [Test plan](docs/testing/test-plan.md): what is tested and what CI runs.
- [Troubleshooting](docs/TROUBLESHOOTING.md): setup, build and deploy problems and their fixes.
- [Design](DESIGN.md): colours, type, components and motion.
- [Business model](docs/business-model.md): pricing and go-to-market.

## Known limits

- No merchant has used Bakaya on real invoices yet. The recovery numbers come from a simulation with stated buyer behaviour, not from field data.
- WhatsApp messages and buyer calls are simulated in the browser unless the supplier's own WhatsApp Business keys are set. Production calls need an approved Indian business number.
- Payments run in Razorpay test mode. No money moves, though the signed webhook path is real.
- Bakaya prepares the ODR filing. The owner checks it and submits it on the government portal. The demand letter is a draft, not legal advice.
- GSTIN is checked for format and check digit, and Udyam for format only. There is no free official verification API.
- The voice-note eval uses generated transcripts, so speech recognition errors are not in those numbers. The rules fallback scores 250 of 250 because it was tuned on sentences from the same templates, which shows coverage, not accuracy on free speech.
- Statutory interest uses one configured RBI bank rate (6.25% from 4 December 2026) for the whole period. Historical rate changes are not applied, and every estimate says so.
- Gnani's default plan allows one request a second and 100,000 text tokens a day. Past that, extraction and wording use the offline fallback until midnight IST.

## License

MIT. See [LICENSE](LICENSE) and the [third-party notices](THIRD_PARTY_NOTICES.md).
