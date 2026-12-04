# Proposal: retire-customer-names-capitalised

> **Kind**: gate retirement, no roadmap row. Seeded 2026-11-30 when
> `a-customer-name-is-capitalised` was archived.

## Why

The `customer-names-capitalised` gate (code `NC`, `retireBy` 2027-02-28) was
turned on in production at 12:34 IST on 24 November 2026 and has stayed on. On
30 November, 129 of the 130 customers saved since then read as the rule reads them.
**It was never pulled**; under the owner's rule of 30 October that holds
nothing, but the code half waits for the owner's "happy to retire it".

Once retired, its off path goes: the counter's name field saving a name exactly
as typed.

Nothing depends on it.

## What changes

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`), both halves.

- **Code.** Every toggle point keeps its on branch: the counter's name field
  capitalises each finished word. The key moves to `RETIRED_CHANGE_GATES`; its
  round trip is `none:`, so the `@cg-on` tags drop and the off tests go. Counter
  runtime, so the full local gate set.
- **Database later.** Re-run the reader query. The change added the row and no
  database reader, so the contract migration is likely the row's retirement
  alone, once every registered device has run the retirement build for three
  services.

## Change gate

No gate: a retirement keeps the behaviour already on.
