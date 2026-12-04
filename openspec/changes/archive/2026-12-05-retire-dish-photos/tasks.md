# Tasks: retire-dish-photos

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half.

## 0. Preconditions

- [x] 0.1 The change is archived: `a-dish-can-show-its-photo` (#84), on 30
  November, the pull waived under the owner's rule of 30 October.
- [x] 0.2 The gate is on in production and has stayed on.
  _(`change_gate_events`: on at 11:23 IST on 19 November, nothing since; read on
  30 November.)_
- [x] 0.3 Nothing depends on it.
- [x] 0.4 The owner's "happy to retire it": 30 November, "we can archive and
  retire early".

## 1. The retirement change — code

- [x] 1.1 The toggle point in `menu-surface.tsx` keeps its on branch: Menu reads
  the photo adapter whenever it has one.
- [x] 1.2 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.3 Tests: `menu-photos.test.tsx`'s `describeChangeGate` block becomes
  plain tests of the on behaviour, its off cases deleted; the `@cg-on` tag drops
  from `e2e/dish-photos.spec.ts` and `e2e-auth/dish-photos.spec.ts`.
  `supabase/tests/99_a_dish_can_show_its_photo.sql` still turns the row, which
  the database reads until the contract migration.
- [x] 1.4 `docs/` (SCREENS, DEMO_MODE, OPERATIONS, TESTING) no longer calls the
  app's behaviour gated. DATA_MODEL and SECURITY_AND_PRIVACY describe the
  database, which still reads the gate; they change with the contract.
- [x] 1.5 The local gates; the database and browser suites on Staging.
- [x] 1.6 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on.
  _(Promoted 30 November, Deploy run 46334606485 green; `main` at `2842dd1b`.)_

## 2. Wait for every tablet

- [x] 2.1 The readiness check (`retire-gate` §2): every registered device on the
  retirement build or later, and three services on it. Menu is a manager's
  screen, so their phones reload the app before the contract Promote.
  _(3 December, 10:05 IST: Cafe Laptop, Conti Kitchen and Shawarma Kitchen all
  report `eb822665`, which contains `ccb5dca3`; Kalyani Cafe traded 30 November,
  1 and 2 December since Deploy 46334606485. The phones' reload is the owner's.)_

## 3. The contract migration

- [x] 3.1 A migration headed `-- release: contract dish-photos`.
  _(`20261203000001_contract_dish_photos.sql`. Production's readers on 3
  December: the four bucket policies, `menu_photo_item_for_change` (the gate
  check behind both write functions), `public_menu_v2`, `public_menu_photo`.)_
  - Re-run the reader query in production and on a fresh reset first.
  - The four `menu-photos` bucket policies, `set_menu_item_photo`,
    `clear_menu_item_photo`, `public_menu_v2` and `public_menu_photo` keep their
    on branches.
  - Then retire the row, and update the pgTAP file's gate-off cases.
- [x] 3.2 A `## MODIFIED Requirements` delta for `menu-management` and
  `public-menu` drops the gate sentences and the gate-off scenarios; DATA_MODEL
  and SECURITY_AND_PRIVACY stop naming the gate.
- [x] 3.3 Every database gate on a fresh reset; release it through the normal
  path.
  _(pgTAP and the REST probes green on a fresh reset; Staging green; promoted
  5 December, 03:27 IST, Promote run 47433264446, Deploy run 47433364048,
  `main` at `70ea62ff`. Production read back: the row retired, nothing reads
  the key.)_
