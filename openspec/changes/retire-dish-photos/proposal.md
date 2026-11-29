# Proposal: retire-dish-photos

> **Kind**: gate retirement, no roadmap row. Written 2026-11-30 when
> `a-dish-can-show-its-photo` (#84) was archived, at the owner's request to
> retire it early.

## Why

The `dish-photos` gate (code `DP`, `retireBy` 2027-02-15) has done its job. It
was turned on in production at 11:23 IST on 19 November 2026 and has stayed on:
`change_gate_events` holds that one turn and nothing since. **It was never
pulled**, which under the owner's rule of 30 October holds nothing. On 30
November the owner confirmed photos render as designed locally, on Staging and
in production, and asked for the change to be archived and the gate retired
early.

Its off path is now dead code with a switch on it: Menu's dish editor without
the Photo field, rows without thumbnails, and a customer menu with no photos.

Nothing depends on it.

## What changes

This follows the `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`),
in two halves.

- **Code.** The one toggle point, `useChangeGate('dish-photos')` in
  `menu-surface.tsx`, keeps its on branch: Menu always has the Photo field and
  the row thumbnails. The key moves to `RETIRED_CHANGE_GATES` and out of the
  demo's gate words. Its round trip is `none:`, so the `@cg-on` tags drop from
  both browser specs and `menu-photos.test.tsx`'s `describeChangeGate` block
  becomes plain tests. `docs/` stops calling the app's behaviour gated.
- **Database later.** The database reads the key in eight places: the
  `menu-photos` bucket's four policies, `set_menu_item_photo` and
  `clear_menu_item_photo`, and the brand-site Worker's two reads,
  `public_menu_v2` and `public_menu_photo`. The Worker lives in the landing
  repository and asks the database, so it never reads the gate itself. After
  every registered device runs the retirement build and the counter has traded
  three services on it, a contract migration (`-- release: contract
  dish-photos`) rewrites each reader to its on branch and retires the row.
  Re-run the reader query first.

## Change gate

No gate: a retirement keeps the behaviour already on.
