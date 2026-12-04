# Tasks: retire-customer-list-sorts-and-picks

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half. Owner and manager console only.

## 0. Preconditions

- [x] 0.1 The change is archived: `the-customer-list-sorts-filters-and-picks`
  (#86), on 30 November.
- [x] 0.2 The gate is on in production and has stayed on since its pull.
  _(`change_gate_events`: on at 01:53 IST on 30 November, off at 13:56, on at
  13:59, nothing since; read on 1 December.)_
- [x] 0.3 Nothing depends on it.
- [x] 0.4 The owner's "happy to retire it": 1 December, "Yes, all three".

## 1. The retirement change — code

- [x] 1.1 The toggle point in `customers-surface.tsx` keeps its on branch: the
  page is always `CustomersList`. The off page goes with everything only it
  used: its search, Regulars and Gold tabs and paging, `customer-card-dialog.tsx`,
  and `CustomerBills` in `customer-bills.tsx` (its `BillList` stays, for the
  timeline).
- [x] 1.2 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.3 Tests: `customers-list.test.tsx`'s `describeChangeGate` block becomes
  a plain test of the list; `customers-surface.test.tsx`, which tested only the
  off page, goes; the `@cg-on` tag drops from `e2e/customer-list.spec.ts`; and
  `e2e-auth/customers.spec.ts`, whose three tests were all `@cg-off`, goes.
- [x] 1.4 `docs/` (SCREENS, DEMO_MODE) describe one list, not a gated pair. No
  spec delta: the main specs already describe only the list since #86's sync.
- [x] 1.5 The local gates; the database and browser suites on Staging.
  _(Typecheck, lint and all 3,891 unit tests locally; Staging run 46590558940
  green on `eb822665`.)_
- [x] 1.6 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on.
  _(Promoted 1 December, Deploy run 46592533662 green; `main` at `eb822665`.)_

## 2. Wait for every phone

- [x] 2.1 The readiness check (`retire-gate` §2). Customers is on no tablet, so
  the registered devices only need the retirement build; the owner's and
  managers' phones reload the app before the contract Promote.
  _(4 December, 21:24 IST: Cafe Laptop, Conti Kitchen and Shawarma Kitchen all
  report `eb822665`; Kalyani Cafe traded 1 to 4 December since Deploy
  46592533662. The phones' reload is the owner's.)_

## 3. The contract migration

- [x] 3.1 A migration headed `-- release: contract customer-list-sorts-and-picks`.
  Re-run the reader query in production and on a fresh reset first; on 30
  November production had none, so the row's retirement, plus any database
  function only the old page read (its directory list and search reads), once
  confirmed unused by the list.
  _(`20261204000000_contract_customer_list_sorts_and_picks.sql`: no reader of
  the key on 4 December; drops `customer_directory_list` and
  `customer_directory_search`, which no function and no screen calls. Their
  helpers stay for `customer_directory_card`. The adapter's `list` and `search`
  go with them, demo included; the pgTAP and REST checks that used them now
  read `customer_directory_browse`.)_
- [x] 3.2 Every database gate on a fresh reset; release it through the normal
  path.
  _(pgTAP and the REST probes green on a fresh reset; Staging green; promoted
  5 December, 03:27 IST, Promote run 47433264446, Deploy run 47433364048,
  `main` at `70ea62ff`. Production read back: the row retired, nothing reads
  the key.)_
