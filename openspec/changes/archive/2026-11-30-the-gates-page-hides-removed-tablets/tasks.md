# Tasks: the-gates-page-hides-removed-tablets

## 1. Fix

- [x] 1.1 Reproduce: production's `counter_devices` holds Kalyani Counter 2 and
  Cafe 2 removed at 03:44 IST on 1 November, each with a `device_health` row on
  `aa82e161`; `overview()` selects `device_health` with no tablet filter.
- [x] 1.2 `overview()` drops the reports of removed tablets.
- [x] 1.3 A unit test in `change-gates.test.ts`, shown to fail without the fix.
  _(Written first: it read `Cafe Laptop, Cafe 2`; with the fix, `Cafe Laptop`.)_

## 2. Gate

- [x] 2.1 Typecheck and the touched test file locally; pushed to `stage`,
  Staging green, and the staging build carries the commit.
  _(Staging run 46383683970 green on `d523105a`; promoted 30 November, Deploy
  run 46385977776 green. Archived on the owner's word once live.)_
