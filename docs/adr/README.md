# Architecture decision records

Why Bakaya made its main technical choices. Records written after the fact say "Accepted (retroactive)" and cite the code that shows the decision. New records copy [the blank record](0000-template.md) and take the next number.

| Number | Title | Status | Record |
| --- | --- | --- | --- |
| 0001 | Code computes every amount; the model writes wording with placeholders | Accepted (retroactive) | [0001-code-computes-amounts.md](0001-code-computes-amounts.md) |
| 0002 | Embedded PGlite locally, Render Postgres in production | Accepted (retroactive) | [0002-pglite-local-postgres-render.md](0002-pglite-local-postgres-render.md) |
| 0003 | Daily tick from GitHub Actions with an OIDC token instead of a shared secret | Accepted (retroactive) | [0003-oidc-daily-tick.md](0003-oidc-daily-tick.md) |
| 0004 | Every model step has a deterministic fallback | Accepted (retroactive) | [0004-deterministic-fallbacks.md](0004-deterministic-fallbacks.md) |

## Status values

| Status | Meaning |
| --- | --- |
| Proposed | Under discussion, not in the code yet |
| Accepted | Agreed and in the code |
| Accepted (retroactive) | In the code before it was written down |
| Superseded by NNNN | Replaced by a later record; keep this one and link the new one |
