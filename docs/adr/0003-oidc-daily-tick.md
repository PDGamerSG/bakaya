# ADR-0003: Daily tick from GitHub Actions with an OIDC token instead of a shared secret

## Context

The reminder ladder must move every day, even when no owner opens the dashboard. Something outside the app has to call it on a schedule, and the endpoint that sends messages to buyers must refuse everyone else. A shared bearer secret would have to be stored in two places (GitHub and Render), could leak from either, and would need manual rotation.

## Decision

A scheduled GitHub Actions workflow runs at 03:30 UTC (09:00 IST) and can also be started by hand (`.github/workflows/daily-tick.yml:1-14`). It asks GitHub for an OIDC token with audience `bakaya-cron` and posts it as a bearer token to `POST /api/cron/tick` (`.github/workflows/daily-tick.yml:22-27`). The workflow has `id-token: write` and read-only contents permission.

The server verifies the token with Node's crypto and no extra dependency (`src/lib/oidc.ts:1-9`):

- The header must say RS256 with a key id, and the signature must check against GitHub's published keys, cached for an hour and refetched once for an unknown key id (`src/lib/oidc.ts:40-71`).
- The claims must have GitHub's issuer, the configured audience, an unexpired time, the configured repository, a ref of `refs/heads/main` or `refs/heads/release`, and a `schedule` or `workflow_dispatch` event (`src/lib/oidc.ts:26-36`).

`machineCaller` applies the same check to the eval runner, and also accepts an optional `CRON_SECRET` of 24 or more characters, compared in constant time (`src/lib/cron-auth.ts:5-28`). The tick route then runs `tickAll` for each business that is not a sandbox, writes an audit entry naming the caller, and prunes sandboxes older than 48 hours (`src/app/api/cron/tick/route.ts:17-34`).

## Status

Accepted (retroactive).

## Consequences

Positive:

- No secret is stored in GitHub, and there is nothing to rotate. Each token lives for minutes and only works for this repository's main or release branch.
- The audit log records which workflow called (`github:<workflow_ref>`).
- The same mechanism secures the manual eval workflow (`.github/workflows/evals.yml:17-44`).

Negative:

- The tick depends on GitHub Actions' scheduler, which can run late, and on reaching GitHub's key endpoint from Render.
- A fork must set `CRON_OIDC_REPOSITORY` (and maybe `CRON_OIDC_REFS`) before its own workflow is accepted (`src/lib/oidc.ts:15-21`).
- A run started from any branch other than `main` or `release` is rejected by design, so the tick cannot be tried from a feature branch against production.

## Alternatives

- A shared bearer secret, `CRON_SECRET`, kept as an optional second path (`src/lib/cron-auth.ts:5-11`, `.env.example:44-45`).

## Sources

- `.github/workflows/daily-tick.yml`
- `.github/workflows/evals.yml`
- `src/lib/oidc.ts:1-74`
- `src/lib/cron-auth.ts:1-28`
- `src/app/api/cron/tick/route.ts:1-34`
- `tests/oidc.test.ts`
