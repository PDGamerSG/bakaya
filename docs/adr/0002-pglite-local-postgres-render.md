# ADR-0002: Embedded PGlite locally, Render Postgres in production

## Context

Bakaya had to run on a fresh laptop with `pnpm install && pnpm dev`, with no database server to install, and in production on a managed database that survives restarts. Writing two storage layers, or branching SQL by environment, would double the places where tenant isolation (`business_id` on every query) can go wrong (`src/lib/schema.ts:1-2`).

## Decision

One small adapter in `src/lib/db.ts` exposes `q()` and `one()` and picks the engine at start-up (`src/lib/db.ts:6-49`):

1. When `PGHOST` and `PGHOST_SUFFIX` are set, it opens a `pg` pool to the external TLS endpoint built from those parts, with certificate verification. This is the Render setup.
2. Otherwise, when `DATABASE_URL` is set, it opens a `pg` pool on that URL.
3. Otherwise it starts PGlite, an embedded Postgres, in `PGLITE_DIR` (default `./.data/pglite`).

Both engines run the same SQL. Dates are stored as `YYYY-MM-DD` text so `pg` and PGlite behave the same (`src/lib/schema.ts:3`). The schema is one idempotent script run on first use, followed by the demo seed when the database is empty (`src/lib/db.ts:51-61`). Both drivers are kept out of the bundle with `serverExternalPackages` (`next.config.ts:34`).

On Render the web service is in Singapore and the database in Oregon. Internal host names resolve only inside one region, so the blueprint passes the parts of the external host and limits the database to Render Singapore's outbound IP ranges (`render.yaml:1-15`, `render.yaml:35-56`).

## Status

Accepted (retroactive).

## Consequences

Positive:

- Local setup needs no Docker or database install, and tests and demos start from a seeded state.
- Production and development share every query, so a query tested locally is the query that runs on Render.

Negative:

- There is no migration history. Schema changes must be written as `ADD COLUMN IF NOT EXISTS` after the `CREATE TABLE` statements (`src/lib/schema.ts:192-242`), and columns are never renamed or dropped this way.
- The cross-region link adds latency to every query and depends on Render's published outbound ranges staying the same.
- The pools hold at most 5 connections (`src/lib/db.ts:30`, `src/lib/db.ts:39`), which suits a single instance.

## Alternatives

- A `DATABASE_URL` connection string, still supported as the second option. The code comments say the blueprint builds the host from parts "so no connection string is ever copied by hand" (`src/lib/db.ts:19-20`, `src/lib/db.ts:37-38`).
- Render's internal host name, ruled out because it only resolves inside one region (`render.yaml:8-10`).

## Sources

- `src/lib/db.ts:6-75`
- `src/lib/schema.ts:1-4`, `src/lib/schema.ts:192-242`
- `render.yaml:1-15`, `render.yaml:35-56`
- `next.config.ts:34`
