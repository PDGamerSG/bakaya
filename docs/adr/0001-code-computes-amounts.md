# ADR-0001: Code computes every amount; the model writes wording with placeholders

## Context

Bakaya sends messages and letters that state money owed, statutory interest, due dates and payment links. A wrong figure in a reminder is a false claim against a buyer, and a wrong link can send money to the wrong place. Language models write good Hindi, Odia and Bengali, but they can miscount, invent dates and copy instructions from a buyer's reply. The legal rules (s.15 due date, s.16 compound interest at three times the RBI bank rate) are fixed formulas (`src/lib/legal.ts:49-63`, `src/lib/legal.ts:103-129`).

## Decision

Every number, date and link comes from code and the database. Models only produce words.

- Reminder and call prompts tell the model to write `{AMOUNT}`, `{INVOICE}`, `{DUE}`, `{LINK}`, `{INTEREST}` and `{PROMISE}` instead of values, and never to supply numbers, dates or links (`src/lib/agent.ts:147`, `src/lib/agent.ts:187`).
- `acceptModelWording` rejects model text that drops a required placeholder, adds an unknown one, or contains digits, rupee amounts, links, number words, weekdays or month names (`src/lib/wording-guard.ts:24-38`). `renderReminder` also rejects text that cites the MSMED Act, the RBI or a section by number, or is in the wrong script, and falls back to a fixed message in that case (`src/lib/wording-guard.ts:41-53`).
- Only after both the buyer's version and the English version pass does code replace the placeholders with values from the ledger (`src/lib/wording-guard.ts:54-56`, `src/lib/agent.ts:194-203`).
- Extraction may return quantities and rates heard in a voice note, but code recomputes each line, the subtotal, GST and the total, checks them against any spoken total, and applies the s.15 due date (`src/lib/agent.ts:97-115`, `src/app/api/intake/extract/route.ts:32-48`). `createInvoice` recomputes them once more before inserting (`src/lib/repo.ts:346-352`).
- In the demand letter, only one courtesy sentence can come from a model; code fills the supply record, claims, interest and tax references (`src/lib/agent.ts:295-312`).

## Status

Accepted (retroactive).

## Consequences

Positive:

- A model failure or prompt injection can change tone, but not what the buyer is asked to pay or where. The guard lab shows this with the `model_amount` scenario (`src/lib/guard-lab.ts:47-55`).
- The legal engine can be tested on its own against hand-worked values (`tests/legal.test.ts`, `/api/evals`).

Negative:

- Good model text is sometimes thrown away. A sentence such as "pay within 3 days" fails the digit check and the buyer gets the fixed message instead.
- Every new value type needs a new placeholder and an update to the guard.

## Alternatives

Not recorded in the repository.

## Sources

- `src/lib/agent.ts:14-19`, `src/lib/agent.ts:97-115`, `src/lib/agent.ts:132-155`, `src/lib/agent.ts:176-207`, `src/lib/agent.ts:295-312`
- `src/lib/wording-guard.ts:24-57`
- `src/lib/legal.ts:49-63`
- `src/lib/repo.ts:329-385`
- `tests/wording-guard.test.ts`
