# Tasks: retire-deactivate-then-leave

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half. Retired together with
`retire-owner-access-in-the-database`, in one commit.

## 0. Preconditions

- [x] 0.1 The change is archived: `a-deactivated-person-leaves-in-two-steps`
  (#82), on 12 November, the pull waived under the owner's rule of 30 October
  and staging standing in for production use (the owner, 12 November).
- [x] 0.2 The gate is on in production and has stayed on.
  _(`change_gate_events`: on at 13:06 IST on 3 November, nothing since; read on
  12 November.)_
- [x] 0.3 Nothing depends on it.
- [x] 0.4 The owner's "happy to retire it": 12 November, "Yes, retire both".

## 1. The retirement change — code

- [x] 1.1 Every toggle point keeps its on branch:
  - Team lists the people who may sign in, under it *Deactivated · N*, where
    the menu is Reactivate and Remove.
  - Deactivate's words say they move to Deactivated, and it says so with Undo.
  - By day lists a deactivated person only through their day, and By staff's
    month stops there.
  - The `admin-accounts` function no longer asks before `mark-as-left-v2`.
- [x] 1.2 The off path's code goes:
  - *Show people who have left*.
  - Edit's *Leaving the business* with the one-step Mark as left dialog.
  - The old Deactivate words.
  - The adapter's `markAsLeft`, live and demo. The function keeps its
    `mark-as-left` action for a build from before #82, which no build since
    calls.
  - The demo's `accountGates` option.
- [x] 1.3 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.4 Tests:
  - The `describeChangeGate` blocks in the Team, attendance and demo adapter
    suites become plain tests of the on behaviour.
  - The `@cg-off` browser tests are deleted:
    - *the people states* in `e2e/setup.spec.ts`;
    - the departure end of *promotes, expands* in `e2e-auth/auth.spec.ts`,
      whose remainder stays untagged;
    - and *deactivation ends an open session*, which now runs untagged with
      today's words.
  - The `@cg-on` tags drop from `e2e/deactivate-then-leave.spec.ts`.
  - The snapshot, build stamp and demo switchboard tests use `probe`, the one
    gate left.
  - `supabase/tests/99_a_deactivated_person_leaves_in_two_steps.sql` and the
    REST probe still turn the row, which the database reads until the contract
    migration.
- [x] 1.5 `docs/` (DATA_MODEL, OPERATIONS, ROLES_AND_PERMISSIONS, SCREENS) no
  longer calls the behaviour gated. No spec named the gate.
- [x] 1.6 `npm run lint`, `format:check`, `typecheck`, `contrast`, `test`,
  `build`, `lint:change-gates`, `functions:typecheck`; the database and browser
  suites on Staging.
  _(12 November: every local gate green, 3,359 unit tests; Staging run
  43202647663 green on `40a52498`, every database, demo and auth browser job,
  publish and smoke. The first run, on `7d60c505`, caught two account-flow
  REST probes still granting owner access through the function; they now
  expect the refusal.)_
- [x] 1.7 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on, so a page on an older build keeps the behaviour it has.
  *(Promote run 43997094683 moved `main` to `cef7bb68`; Deploy run 43997193183
  green at 07:12 IST on 17 November. The row stays on.)*

## 2. Wait for every tablet

- [x] 2.1 The readiness check (`retire-gate` §2): every registered device on the
  retirement build or later, and three services on it. Team and Attendance are
  the owner's and managers' screens, so their phones reload the app before the
  contract Promote.

  _(30 November, read-only in production: Cafe Laptop, Conti Kitchen and Shawarma Kitchen, every registered device, on `1a1dd572`, which contains the retirement commit `7d60c505`; Kalyani Cafe traded thirteen services from the retirement's Deploy on 17 November to 29 November. The owner's and managers' phones reload the app before the contract Promote.)_

## 3. The contract migration

- [x] 3.1 A migration headed `-- release: contract deactivate-then-leave`.
  - Re-run the reader query in production and on a fresh reset first.
  - `mark_account_as_left_v2` refuses while the gate is off; it keeps its on
    branch.
  - Then retire the row, and update the pgTAP file and the REST probe that turn
    it.

  _(`20261130000001_contract_deactivate_then_leave.sql`. One reader, in production and on a fresh reset alike: `mark_account_as_left_v2`. The owner-access contract lands first and makes the owner refusal unconditional; the deactivate-then-leave contract then drops the off refusal. The pgTAP file asserts both rows retired, the REST probe no longer turns them, and the function's `not_available` reply and the page's message for it go.)_
- [x] 3.2 Every database gate on a fresh reset; release it through the normal
  path.

  _(Fresh-reset database gates green locally on 30 November, 108 files; Staging run 46321779796; promoted with `main` at `2842dd1b`, Deploy 46334606485 green. In production both rows read retired and off, and `mark_account_as_left_v2` reads no gate.)_