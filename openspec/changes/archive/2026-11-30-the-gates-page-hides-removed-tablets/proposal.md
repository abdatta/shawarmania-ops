# Proposal: the-gates-page-hides-removed-tablets

> **Model**: Opus · **Kind**: production bug fix, not a roadmap change ·
> **Gate**: none, away from the counter (the owner's Change gates page) and a
> revert cleanly undoes it

## Why

A gate's page lists every tablet with its build, and reads a tablet that has not
loaded the gate's state as *waiting*. It drew that list from every
`device_health` row, and a tablet removed from **Tablets** keeps its last report.
On 30 November production showed Kalyani Counter 2 and Cafe 2, both removed on 1
November, as waiting on build `aa82e161`, which they will never leave.

## What Changes

- The adapter's `overview()` reads each report's tablet with its `removed_at`
  and drops the reports of removed tablets, as **Tablets** and Overview already
  do with `removed_at is null`.
- No database change: the stale `device_health` rows stay, harmless and read by
  nothing else that lists tablets.

## Change gate

No gate: a change away from the counter, on the owner's Change gates page,
that a revert cleanly undoes.

## Non-goals

- Deleting a removed tablet's health row on removal. That is a migration, for
  the database lane, and not needed once nothing lists it.
- The demo's tablets, which are never removed.

The `change-gates` spec already asks for "every tablet", and a removed tablet is
no longer one: Tablets does not list it and it cannot sign in. No spec delta.
