# Proposal: retire-customer-list-sorts-and-picks

> **Kind**: gate retirement, no roadmap row. Seeded 2026-11-30 when
> `the-customer-list-sorts-filters-and-picks` (#86) was archived.

## Why

The `customer-list-sorts-and-picks` gate (code `CL`, `retireBy` 2027-03-15) was
turned on in production at 01:53 IST on 30 November 2026, pulled off at 13:56
and on again at 13:59 the same day, and has stayed on.

Once retired, its off path goes: the Customers page's Regulars and Gold tabs and
the customer card over the page.

## What changes

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`), both halves.

- **Code.** Every toggle point keeps its on branch, the key moves to
  `RETIRED_CHANGE_GATES`, the off tests go and the `@cg-on` tags drop. Owner
  console only, so the owner's phone reloads before the contract.
- **Database later.** Re-run the reader query; on 30 November production had no
  database reader of the key, so the contract migration is likely the row's
  retirement alone, plus anything only the old page read.

## Change gate

No gate: a retirement keeps the behaviour already on.
