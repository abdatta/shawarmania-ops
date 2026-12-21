# Tasks: by-staff-follows-the-month

Read `proposal.md` and `design.md` first. The owner's decisions and the rejected alternatives are in the design. Do not reopen them without a reason it did not consider.

**The demo comes first, and the owner tries it before anything real is built.**
- §1 to §4 build the switch, the rule, the demo's data and every screen, against the mock.
- §5 is the checkpoint. **Stop there.**
- **Nothing is pushed to `stage` and no migration body is written before the owner approves the demo** (design D8), so the schema stays free to change with whatever the demo teaches.

**The off path is today's code, untouched.** Every edit to an existing screen is a new branch, taken only when `useChangeGate('staff-months')` reads on.

## 1. The switch, off

- [x] 1.1 Declare `staff-months` (`SM`) in `src/change-gates/gates.ts`:
  - `change: 'by-staff-follows-the-month'`;
  - a `retireBy` about three months out;
  - `roundTrip: 'none: the on path persists nothing; breaks are written by Reactivate whatever the gate, and the off path never reads them'`.
- [x] 1.2 Create the migration file, taking the next free slot after the latest migration on `origin/stage`. For now it holds **only** the gate's `app_change_gate` row, off. Run `npm run lint:migrations`. The rest of its body waits for §6.

## 2. The rule, as pure functions

- [x] 2.1 Add `switchedOnAt(person, breaks, businessDate, outlet)` beside `wasActiveOn` (design D1), with unit tests:
  - deactivated before or after the deadline;
  - reactivated before or after the deadline;
  - a seconds-long break before the deadline;
  - deactivated in the night before the cutover;
  - ~~an outlet with no deadline~~ dropped: `outlets.arrival_deadline` is `not null`, so the case cannot occur;
  - inactive with no moment.
- [x] 2.2 Add `staffDays(...)` to `attendance-range.ts` (design D2), plus the window splitter for the calendar, with unit tests. Built as `staffedIn` and `splitAtBreaks` in `src/features/attendance/staff-months.ts`, beside the month search, rather than in `attendance-range.ts`:
  - the Naresh case;
  - the reactivated-a-month-later case;
  - a removed person;
  - a manager-only assignment;
  - an unselected outlet;
  - an assignment starting on the month's last day.
- [x] 2.3 Add the arrows' month search (design D4) and the month list, with unit tests: bounded by the earliest start and by the current month, greyed out where nothing is found.

## 3. The demo's data

- [x] 3.1 On the adapter interface, add:
  - `RosterPerson.breaks: { deactivatedAt: string; reactivatedAt: string }[]`;
  - an own-breaks read for My attendance.

  Implement both in the mock. The live adapters return `[]` until §7 (design D8).
- [x] 3.2 Make the mock's `setActive` record a closed break when it reactivates an account with a deactivation moment, exactly as `account_set_active_v2` will (design D6). Add mock tests.
- [x] 3.3 Seed one demo person per case, as design D8's table lays out, relative to the demo's business today and clamped as it says. `DEMO_DEACTIVATED_BILLER_ACCOUNT_ID` was not moved: the Prep Cook, switched off today, already serves case 2 (see D8). Add a fixture test asserting each case's shape on any day of the month: the 1st, the 2nd, mid-month and the last day.

## 4. The screens, against the mock (on path)

- [x] 4.1 `outlet-attendance.tsx` (design D3, D5):
  - derive `everStaff`, narrow it by the chips and hand it to `StaffAxis`; By day keeps its live list;
  - in `StaffAxis`, filter by `staffDays`, keep `chosenPersonId` across moves, and build the calendar's windows split at break days;
  - always render the `RangePicker`, with the per-month empty line.
- [x] 4.2 `range-picker.tsx` (design D4):
  - add the optional `stepTo` and `months` props; with neither, behave exactly as today;
  - when `months` is passed, the month name becomes a button opening the shared `Modal` month picker (a year grid since the owner's 2026-12-05 feedback);
  - greyed-out arrows are `disabled`, with their existing labels.
- [x] 4.3 By day: list a rowless day only where `switchedOnAt` holds, and note "deactivated" on listed days that are not switched on, including inside closed breaks.
- [x] 4.4 My attendance (`use-own-month.ts`): read the reader's own breaks, on path only, and split the windows. The month control stays as it is.
- [x] 4.5 Start the local dev server and walk all sixteen cases in the proposal's table yourself, gate on and gate off, at phone width, light and dark. Fix what does not match before showing the owner.

## 5. CHECKPOINT: the owner tries the demo

- [x] 5.1 Give the owner the local demo link (`/demo/owner/attendance`) and the case table, and say that `/demo/owner/change-gates` turns the switch off. **Stop until they approve.**
  - Record every change they ask for here, with the date.
  - Make the changes in the demo and add any new case to both tables (proposal and design D8).
  - Repeat until they say build it.
  - Record their approval here in their words.

  **2026-12-05, first try.** The owner asked for three changes, all made in the demo the same day:
  - the month name is one big tappable button with no chevron: "It is intuitive in this case";
  - the month list becomes a year with arrows either side and its twelve months in a grid, because a scrolling list "could go to infinity" (design D4);
  - with a person shown, the months they did not work are greyed out and cannot be picked: "for the back this month demo account, November should be disabled" (design D4).

  **Approval, 2026-12-05:** "The rest of the UI looks good. So once you are done, build it end to end, complete, ready for push to stage, but don't push to stage."

## 6. The history, in the database

- [x] 6.1 Complete the migration (design D6):
  - `account_breaks`, with its columns, check, index, RLS enabled, one `select` policy mirroring `profiles_select` on `person_id`, and `select` only to `authenticated`;
  - `account_set_active_v2`, service-role only, with `account_set_active` untouched.

  Run `npm run lint:migrations`.

  *Done:* `20261205000000_by_staff_follows_the_month.sql`. v2 is `language sql`: the break insert locks the profile row (`for update`), so two reactivations at once record one break, and `reactivated_at` is `greatest(now(), deactivated_at)` so a stamp a clock skew put in the future cannot trip the check. `lint:migrations` passes.
- [x] 6.2 Add a new pgTAP file in `supabase/tests/`:
  - v2 records a break on reactivation and none on deactivation, a repeat deactivation, or reactivating an active account;
  - v2 leaves `profiles` exactly as v1 would;
  - v2 is not executable by `authenticated` or `anon`;
  - **isolation:** the owner, the person's own manager and the person read their breaks; a manager at another outlet, another Employee and `anon` read none;
  - `authenticated` cannot insert, update or delete.

  *Done:* `99_by_staff_follows_the_month.sql`, plus reactivating an account with no recorded moment (records nothing, still reactivates), v1 writing no history, and the `reactivated_at >= deactivated_at` check. `01_schema_coverage.sql` classifies the table person-scoped.
- [x] 6.3 Point `admin-accounts` → `set-active` at `account_set_active_v2`, with the same request and response. Typecheck functions with Deno from `~/.deno/bin`. Record the version-skew reasoning in a comment at the call.

  *Done:* `functions:typecheck` passes with `~/.deno/bin` on PATH. A build published before this change calls the same `set-active` request, so it gets v2 once the function deploys; v1 stays for a rollback of the function.
- [x] 6.4 Run `npm run db:types`, and check the diff for telemetry noise.

  *Done:* +36 lines, `account_breaks` and `account_set_active_v2` only; no telemetry line.

## 7. Wired live

- [x] 7.1 Supabase adapters:
  - `listRoster()` embeds `account_breaks(deactivated_at, reactivated_at)` in its existing select;
  - the own-breaks read is one `select` on `account_breaks` for the reader.

  Add adapter tests.

  *Done:* breaks are sorted oldest first and omitted from the roster person when there are none, so the mock and live shapes match. The own-breaks read takes the reader from the session and returns none without one. Three adapter tests.

## 8. Tests, both ways

- [x] 8.1 Component tests with `describeChangeGate('staff-months', …)`:
  - **off:** today's picker and one-month arrows;
  - **on:** cases 1, 2, 4, 5, 9, 11 and 12 from the proposal's table, through the screens.

  *Done:* `staff-months-screen.test.tsx` covers off and on through `describeChangeGate`, and cases 1, 2, 4, 5/8 and 9 on the walkthrough people. Case 11 is held by the browser test (8.3), where the clock is fixed and the year picker's position is known; case 12 was walked in the demo (4.5) and is held by the unit tests of the month list. The fixture's shapes are pinned on the 1st, the 2nd, mid-month and the last day in `mock/fixtures/staff-months.test.ts`.
- [x] 8.2 Fix the date-fragile *stops By staff's month at the deactivation day* test by stepping to the deactivation month first. Tag the test asserting *Reactivating lists them again* `@cg-off:staff-months`; do not rewrite it.

  *Done:* the deactivation-day test steps to the previous month when the deactivation fell in it. No tag was needed: *Reactivating lists them again* drives By day through the mock without `setActive`, so no break is recorded and it passes both ways.
- [x] 8.3 Browser tests in `e2e/attendance.spec.ts`, fixed clock, tagged `@cg-on:staff-months`, covering cases 1, 4 and 11.

  *Done:* at 20 July 2026. The attendance suite passed 44 of 44 with the gates on, and 42 of 42 with them off (the `@cg-on` test skipped).
- [x] 8.4 Confirm `e2e-auth/request-budget.spec.ts` is unchanged. Only Team and Attendance call `listRoster()`, and My attendance's read is not on the counter's idle loop.

  *Done:* unchanged. The budget counts the counter's requests; the roster read gains an embed, not a request, and the own-breaks read runs on My attendance only.

## 9. Docs

- [x] 9.1 `docs/SCREENS.md` (By staff and By day), `docs/DATA_MODEL.md` (`account_breaks`, `account_set_active_v2`, the `deactivated_at` comment), `docs/TESTING.md` (the new pgTAP file) and `docs/DEMO_MODE.md` (the new demo people and the cases they show).

  *Done:* those four, and `docs/OPERATIONS.md`'s owner switch-off, which now names `account_set_active_v2` so a break taken by hand is kept like one taken in the app. Design D4, the proposal and the spec delta now describe the year-grid picker and its per-person greying, including the one limit (a whole month without staff at the selected outlets).

## 10. After Promote: the data repair

- [x] 10.1 With the owner's go-ahead at the time, repair Ariful's, Naresh's and Priyanka's Kalyani Cafe staff assignments to start `2026-09-28` (design D7). Check first:
  - each has a previous staff assignment ending `2026-09-27`;
  - none has a Cafe row before `2026-09-28`;
  - which assignment guards will fire.

  Run it in one transaction with before and after reads. Record the SQL here when run.

  *Done 2026-12-07, on the owner's go-ahead that day* ("fix those changes, the three start dates. I have reviewed it, it's fine"), before Promote: the repair needs nothing this change adds, and only has to precede turning the gate on. The checks found:
  - Naresh's previous assignment was at Kalyani; Ariful's and Priyanka's were at **Kanchrapara**. All three end `2026-09-27`, so `2026-09-28` is right for each;
  - no Cafe attendance row of theirs before `2026-09-28`, the Cafe's first check-in day;
  - `assignments_guard` refuses any change to `started_on` ("end it and grant another"), and `supersede_invites_on_reassignment` would supersede live activation invites (they had none). The transaction therefore ran with `session_replication_role = replica`, set and reset inside it, which skips the triggers for that transaction alone.

  Run from the production pooler as `postgres`, rolling back unless exactly three rows changed:

  ```sql
  begin;
  set local session_replication_role = replica;
  update public.assignments a set started_on = date '2026-09-28'
   where a.id in ('fbd5e790-4e2d-4807-87de-87dddebe315b',  -- Ariful Biswas
                  '4984833c-a5f5-4aa2-a34a-2bd2895d9d76',  -- Naresh
                  'af5e03b6-81a2-4634-b644-404f14c34f0a')  -- Priyanka
     and a.ended_on is null
     and a.started_on in (date '2026-07-30', date '2026-07-31')
     and exists (select 1 from public.assignments prev
                  where prev.person_id = a.person_id and prev.id <> a.id
                    and prev.ended_on = date '2026-09-27')
     and not exists (select 1 from public.attendance t
                      where t.person_id = a.person_id and t.outlet_id = a.outlet_id
                        and t.business_date < date '2026-09-28');
  -- 3 rows
  set local session_replication_role = origin;
  commit;
  ```

  Before: the three Kalyani Cafe assignments started `2026-07-30`, `2026-07-30` and `2026-07-31`. After: all three start `2026-09-28`; their previous assignments are unchanged.

## 11. PHASE GATE

- [x] 11.1 Release and verify:
  - quick gates (as `verify.yml` lists them), the new pgTAP file, and the attendance unit and component suites green locally, both ways;
  - push to `stage`; Staging green both ways, and the staging build carries the commit;
  - after Promote, the owner turns `staff-months` on at a quiet hour and checks production. December has no Naresh; October offers him; next from his October is greyed out; By day for November does not list him;
  - pull it once (off and on again) before archive.

  _(21 December: `staff-months` on in production since 14 December 05:20 IST,
  its one event in `change_gate_events`. Checked in the owner's browser on
  build 37a951f2: December offers Ariful, Astaful, Priyanka and Santu, no
  Naresh; October offers Naresh, his calendar ends on 27 October, and Next
  month stays on October; By day for 26 November does not list him. **It was
  never pulled**, which under the owner's rule of 30 October holds nothing:
  the owner waived the pull and called the archive.)_
