# Tasks: retire-staff-months

The `retire-gate` workflow (`.claude/skills/retire-gate/SKILL.md`). No gate of
its own, and no migration in the code half.

## 0. Preconditions

- [x] 0.1 The change is archived: `by-staff-follows-the-month`, on 21 December,
  the pull waived under the owner's rule of 30 October.
- [x] 0.2 The gate is on in production and has stayed on.
  _(`change_gate_events`: on at 05:20 IST on 14 December, nothing since; read on
  21 December.)_
- [x] 0.3 Nothing depends on it (`change_gate_dependencies`, 21 December).
- [x] 0.4 The owner's "happy to retire it": 21 December, "Retire both now".

## 1. The retirement change — code

- [x] 1.1 The three toggle points keep their on branches: By day lists and notes
  a person by `switchedOnAt` and closed breaks; By staff always offers from
  everybody who was ever staff, month by month, with the arrows following the
  person and the month picker; My attendance always reads its own breaks. The
  off path's live-only list and month-a-step arrows on By staff go.
- [x] 1.2 The key moves from `CHANGE_GATES` to `RETIRED_CHANGE_GATES`, and out of
  the demo's gate words.
- [x] 1.3 Tests: `staff-months-screen.test.tsx`'s `describeChangeGate` block
  becomes a plain test of the on behaviour, its off case deleted; the `@cg-on`
  tag drops from `e2e/attendance.spec.ts`.
- [x] 1.4 `docs/` (SCREENS, DEMO_MODE, DATA_MODEL, TESTING) no longer calls the
  behaviour gated. The database never read this gate.
- [x] 1.5 The local gates; the database and browser suites on Staging.
  _(21 December, locally: typecheck, format, eslint, every `lint:*`, build, and
  the unit suite but one real-clock test, `running-sync-check`, that passes on
  its own and waits 3.6 s of wall time under a full run's load. The bill detail
  and paper bill tests stub `BillGst`, which now always reads its invoice.
  Staging still to run.)_
- [ ] 1.6 Release: push to `stage`, Staging green, the owner promotes. The row is
  left on.

## 2. Wait for every tablet

- [ ] 2.1 The readiness check (`retire-gate` §2): every registered device on the
  retirement build or later, and three services on it. Attendance and My
  attendance are on people's phones, so they reload the app before the
  contract Promote.

## 3. The contract migration

- [ ] 3.1 A migration headed `-- release: contract staff-months`.
  - Re-run the reader query in production and on a fresh reset first; on 21
    December nothing in the database reads the key.
  - Drop `account_set_active`, kept only for an `admin-accounts` version from
    before `account_set_active_v2` (design D6); every deployed function calls
    v2. Keep the `_v2` name.
  - Then retire the row, and update `99_by_staff_follows_the_month.sql`'s cases
    that named the gate row or v1.
- [ ] 3.2 A `## MODIFIED Requirements` delta for `attendance-and-location` and
  `identity-and-access` drops the gate sentences and the gate-off scenarios;
  `TESTING` stops naming the gate row.
- [ ] 3.3 Every database gate on a fresh reset; release it through the normal
  path.
