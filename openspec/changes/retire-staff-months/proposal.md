# Proposal: retire-staff-months

> **Kind**: gate retirement, no roadmap row. Written 2026-12-21 when
> `by-staff-follows-the-month` was archived.

## Why

The `staff-months` gate (code `SM`, `retireBy` 2027-03-31) has done its job. It
was turned on in production at 05:20 IST on 14 December 2026 and has stayed on:
`change_gate_events` holds that one turn and nothing since. **It was never
pulled**, which under the owner's rule of 30 October holds nothing. On 21
December By staff was checked in production (December has no Naresh, October
offers him and ends on 27 October, Next stays put, By day for November leaves
him out), and the owner asked for the change to be archived.

Its off path is now dead code with a switch on it: By staff offering everybody
with a live staff assignment whatever the month, arrows moving one month at a
time, and a reactivation turning a break into ordinary days.

Nothing depends on it.

## What changes

This follows the `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`),
in two halves.

- **Code.** The three toggle points keep their on branches:
  `useChangeGate('staff-months')` twice in
  `src/features/attendance/outlet-attendance.tsx` and once in
  `src/features/attendance/use-own-month.ts`. The key moves to
  `RETIRED_CHANGE_GATES` and out of the demo's gate words
  (`src/data-access/mock/change-gates.ts`). Its round trip is `none:`, so the
  `@cg-on` tags drop and any `describeChangeGate` block becomes plain tests.
  `docs/` stops calling the behaviour gated.
- **Database later.** The database never reads the key. What only the off path
  still used is `account_set_active`, kept for an `admin-accounts` version
  that predated `account_set_active_v2` (design D6, version skew). Every
  deployed function now calls v2, so after every registered device runs the
  retirement build and the counter has traded three services on it, a contract
  migration (`-- release: contract staff-months`) retires the gate's row and
  drops `account_set_active`. Re-run the reader query first.

## Change gate

No gate: a retirement keeps the behaviour already on.
