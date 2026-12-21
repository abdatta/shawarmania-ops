# Design: By Staff Follows the Month

## What was read before deciding

- `src/features/attendance/outlet-attendance.tsx`:
  - The page loads `listOutlets()` (active outlets only) and `listRoster()` once, then keeps `people` = everybody with a **live** staff assignment at a readable outlet (`isStaffAt`).
  - `selectedPeople` narrows that by the chips and feeds both axes.
  - `StaffAxis` owns the month. It derives `personId` from a remembered `chosenPersonId`, validated against the list. It caps each assignment window at the last business day the person could still check in (`wasActiveOn` and `deactivatedAt`).
  - When the list is empty, it returns the empty state **instead of** the axis, `RangePicker` included.
- `src/features/attendance/range-picker.tsx`: previous and next move one month; next stops at the current month. My attendance uses the same component.
- `src/features/attendance/use-own-month.ts`: My attendance builds its windows from the session's assignments, with no notion of deactivation.
- `src/data-access/adapters.ts`: `isStaffAt` (live), `wasStaffAtOn` (historical) and `wasActiveOn` (the deadline rule against one moment).
- The migration `20261114000000_a_deactivated_person_leaves_in_two_steps.sql`: `account_set_active` stamps `deactivated_at` on deactivation and **clears it on reactivation**. It is service-role only and called by `admin-accounts` → `set-active`. `listRoster()` is called by Team and Attendance only, both owner and manager surfaces.
- `openspec/changes/archive/2026-11-12-a-deactivated-person-leaves-in-two-steps/design.md`:
  - "Reactivating clears the day … Accepted (owner, 2026-10-30)".
  - A history of periods was rejected as machinery for something rare.
  - A trigger stamping the day was refused by the migration rules.
- `app_may_see_person_v2`: a Franchise Admin reads a profile only through a live assignment at their outlet.
- Production, read-only, 4 December 2026:
  - Naresh: Kalyani employee 30 Jul → 27 Sep; Kalyani Cafe employee from **30 Jul**, still open; deactivated 27 Oct 23:00 IST.
  - Arpita: Kalyani only (employee, then biller), ended 27 Sep; deactivated 9 Sep.
  - Kalyani and Kanchrapara are `is_active = false`.
  - Kalyani Cafe staff start dates: Ariful 30 Jul, Naresh 30 Jul, Priyanka 31 Jul, Astaful 27 Sep, Santu 13 Oct. The first Cafe check-in was 28 Sep.
  - No inactive account lacks `deactivated_at`.

## D1. One rule for whose day it is: switched on at the deadline

`switchedOnAt(person, breaks, businessDate, outlet)` is a pure function beside `wasActiveOn`. It takes the outlet's arrival deadline on that business day (the start of the business day where there is none), as `wasActiveOn` already does. It returns **false** when either:

- the account is inactive, its `deactivatedAt` is known, and that moment is at or before the deadline; or
- some recorded break has `deactivatedAt <= deadline < reactivatedAt`.

Otherwise it returns true. An inactive account with no recorded moment reads true, as today.

This is the rule #82 already applies on the deactivation day, used in both directions:
- deactivated at 15:00 → that day is theirs;
- reactivated at 10:00 → that day is theirs;
- reactivated at 15:00 → the next day is their first.

A same-day mistake undone before the deadline (Deactivate, then Undo) changes nothing. `wasActiveOn` stays, untouched, for the off path.

## D2. Who is offered, and what the calendar paints

- `staffDays(person, breaks, outlets, outletIds, range)` returns the business dates in `range` on which some **staff** assignment (`isStaffRole`) at one of `outletIds` covers the date (`startedOn <= d <= endedOn ?? ∞`) and `switchedOnAt` holds for that outlet. It is pure and lives in `attendance-range.ts`.
- A person is **offered** for a month when `staffDays` over the selected outlets is non-empty.
- The **calendar** (on path) splits each assignment window at the days that are not switched on, within the range read. So a break day is outside every window: no row means not painted, exactly like a day before somebody joined. The calendar keeps its own window filter (every assignment with an outlet, not only staff ones). Unifying the two would change the calendar for somebody who also manages, which is not this change.
- **By day** (on path) lists a rowless day only where `switchedOnAt` holds, and notes "deactivated" on any listed day that is not switched on.
- **My attendance** (on path) splits its windows the same way, from the reader's own breaks.

Worked through for production:
- Naresh at the Cafe, after the D7 repair: switched-on days from 28 Sep to 27 Oct. Offered in September and October, not in November or December.
- If he is reactivated at 10:00 on 1 Dec, with the break 27 Oct 23:00 → 1 Dec 10:00 recorded: offered in October and December, and November has no switched-on day.

## D3. The list is everybody who was ever staff, narrowed per month

The page derives `everStaff` from the same roster: anybody with any staff assignment, live or ended, at a readable outlet. Narrowed by the chips, that goes to `StaffAxis`, which applies D2 for its month. By day keeps its live-only list.

**No new request for the list.** `listRoster()` already returns ended assignments. Its select also embeds `account_breaks(deactivated_at, reactivated_at)` (D6). That is the same request, so Team and Attendance pay a few extra bytes and nothing else.

## D4. The arrows follow the person; the month name opens a month picker

**With a person shown:**
- Previous searches back month by month for the nearest month where `staffDays` is non-empty. It stops at the month of their earliest staff assignment start, and is greyed out if it finds nothing.
- Next searches forward the same way, up to the current month.
- Each probe is at most 31 days times a handful of assignments, and runs on render from data already loaded.

**With nobody shown** (an empty month), each arrow goes to the nearest month either way that offers anybody, and is greyed out where there is none. Stepping one month at a time, as first written, stranded the Kanchrapara chip in February 2025 with both arrows greyed: the demo showed it.

**The month name becomes one button**, the whole width between the arrows, with no chevron or other mark. It opens the shared `Modal` with a date-picker month view: the year between two arrows, and its twelve months in a three-column grid. The owner asked for this on 2026-12-05, after the demo's first version (a chevron beside the name, and a scrolling newest-first list):
> "It should be one big button that we can just click. We don't need to show any indication. It is intuitive in this case."
>
> "I don't like that it is one big scrollable thing, because how, like, it could go to infinity, right?"

- The pickable months run from the month of the earliest staff assignment start among the narrowed `everStaff` through the current month.
- **With a person shown, only their months can be picked**; the others are greyed out, and so is a year arrow past the first or last year holding one. The owner again: for Demo Back This Month, "November should be disabled and you should not be able to click it". With nobody shown, every listed month can be picked.
- Picking one sets the month. The picker then re-derives as in D5.
- A month whose staff have all since been removed is still reachable: pick, from a month that offers them, somebody who overlapped it, and their picker or arrows lead there. Somebody always overlaps while the selected outlets were never a whole calendar month without staff, because a month in which one person leaves and another joins offers both. **The one limit:** across such a gap no person spans it, so with a person shown the months before it are reached by selecting outlet chips that leave nobody offered (every listed month is open then). The business has not had such a gap at any outlet selection; it is accepted, not engineered around, because the owner asked for the per-person greying. Without the month name, no arrow path would lead to a removed staff's month through anybody offered now.

`RangePicker` takes two optional props: `stepTo(direction)` returns the target month or null, and `months` is the pickable months. When neither is passed, it behaves exactly as today. My attendance passes neither.

## D5. The chosen person is remembered, not reset

`chosenPersonId` stays in state across month moves. `personId` is derived: the chosen person if the month offers them, else the first person offered.

The arrows never move to a month that drops the person, because they follow them. Only the month picker (with nobody shown) or the chips can. Returning to a month that offers the person reads them again.

Rejected:
- **Keep a not-offered person selected with an empty calendar.** A `<select>` whose value is outside its options shows one person's month under another's name.
- **Reset the choice on every move.** That loses the reader's place.

## D6. The history: closed breaks only, written by the reactivation

`account_breaks` is a new table:

- `id` uuid primary key;
- `person_id` → `profiles(id)`, not null;
- `deactivated_at` timestamptz, not null;
- `reactivated_at` timestamptz, not null;
- `created_at`;
- `check (reactivated_at >= deactivated_at)`;
- an index on `person_id`.

**Row-level security.**
- RLS is enabled.
- There is one `select` policy for `authenticated`, with the `profiles_select` predicate on `person_id`: `app_account_active() and app_device_ok() and (person_id = auth.uid() or app_is_owner() or app_may_see_person_v2(person_id))`.
- There are no insert, update or delete policies, and `authenticated` gets `select` only. The table is not outlet-scoped: it is person-scoped, and visibility follows the profile's own policy exactly.

**The writer.** `account_set_active_v2(p_profile_id, p_is_active)` is a new service-role-only function. When reactivating an inactive account whose `deactivated_at` is set, it inserts `(person, deactivated_at, now())` into `account_breaks`. Then, in the same transaction, it makes the same update as `account_set_active`. Otherwise it is identical to v1.

`admin-accounts` → `set-active` calls v2. `account_set_active` is left untouched for skew.

**Why only closed breaks.** The current deactivation stays where every reader already looks, `profiles.deactivated_at`. So:
- there is one writer, Reactivate;
- Deactivate, both Remove paths and `account_stamp_deactivated` are untouched;
- nothing needs a backfill: Naresh's and Arpita's current deactivations are already in `profiles`.

The cost is that a reader combines two sources. D1 already does that.

**Undo after Deactivate** writes a break lasting seconds. D1 makes it harmless. It is kept rather than special-cased, because the history should say what happened.

**My attendance** reads its own breaks with one `select` on `account_breaks` where `person_id` is the reader, on the on path only, when the tab opens. That is not the counter's idle loop, so the request budget is untouched. Confirm against `e2e-auth/request-budget.spec.ts`.

## D7. Repair the Cafe start dates, once, outside migrations

Ariful's, Naresh's and Priyanka's Kalyani Cafe staff assignments start on 30 and 31 July, two months before the Cafe's first check-in (28 Sep). Their previous assignments (Naresh's at Kalyani, Ariful's and Priyanka's at Kanchrapara) end on 27 Sep. Left alone:
- the Cafe's July to September would offer all three;
- the Cafe's days that carry no Kalyani row would read absent at the Cafe.

**The repair** sets each of those three `started_on` to `2026-09-28`, the day after their Kalyani assignment ended. Before running it:
- check each has a previous staff assignment ending `2026-09-27`;
- check no Cafe attendance row of theirs is dated before `2026-09-28`;
- read every assignment guard that the update would fire.

It runs in one transaction with before and after reads.

Migrations never change existing rows (`AGENTS.md`), so this is a production repair run by the agent after Promote, at the owner's go-ahead at the time, the way earlier attendance repairs were. The SQL is recorded in the task when it is run.

Rejected: **clamping windows to the outlet's creation day** in code. The Cafe row was created on 10 Sep, so it would still offer September. It would also bake in a rule ("nobody works at a shop before its row exists") that a new outlet's set-up could break.

## D8. The demo comes first

The owner asked to try every case in the demo before the real thing is built (4 December). The demo half is everything the screens need, against the mock:

- the gate;
- the pure functions (D1, D2, D4);
- `RosterPerson.breaks` and the own-breaks read on the adapter interface, implemented in the mock only;
- the mock's `setActive`, which records a closed break on reactivation, as `account_set_active_v2` will;
- the seeded people;
- every on-path screen change.

The live adapters still compile against the widened interface. Until §6 of `tasks.md` they return no breaks. Nothing real reads that, because the gate stays off outside the demo, and nothing is pushed before the checkpoint.

**No migration body before the checkpoint.** Only the gate's row, which `lint:change-gates` needs locally, is written. The table, its policy and the account function wait until the owner has approved the screens, so the schema stays free to change with whatever the demo teaches. The migration file is local until then. Nothing goes to `stage`.

**Seeds, one person per case** in the proposal's table. They are all relative to the demo's business today, through the outlet's cutover (as #82's demo fix requires):

| Case | Demo person | Seed |
|---|---|---|
| 1 | Demo Gone Last Month | Deactivated on the 20th of last month at 23:00, after the deadline, so the 20th is still theirs; staff assignment open |
| 2 | Demo Prep Cook | The existing fixture, switched off at 12:30 today, before the deadline: this month's earlier days are theirs, today is not. Demo Weekend Biller (ten business days back at 15:00) shows the same across a month boundary early in a month. Neither fixture was moved |
| 3 | Demo Former Staff | `DEMO_FORMER_ACCOUNT_ID`, Kalyani to 2026-06-30. Unchanged |
| 4 | Demo Back This Month | One closed break from 15:00 on the 2nd of two months back to 10:00 on the 1st of this month |
| 5 | Demo Week Off | One closed break from 15:00 on the 10th to 10:00 on the 17th of last month |
| 6 | Demo Late Return | One closed break from 15:00 on the 5th to 15:00 on the 12th of last month, so the 12th is not theirs |
| 7 | Demo Quick Undo | One closed break from 09:00 to 09:05 on the 8th of last month; the 8th has no row, so it reads absent |
| 8 | Demo Week Off | A manual arrival on the 13th of last month, inside the break |
| 9 | Demo New Joiner | Starts on this month's 2nd, or today if that is earlier |
| 10 | Demo Returner, Demo Both Outlets | Unchanged |
| 11 | Demo Former Staff | Their early months at Kalyani, before anybody else there |
| 12 | Kanchrapara chip alone | Its earliest start is October 2025; the month picker's February 2025 shows the empty line |
| 13 | Demo Staff (the Staff persona) | One closed break from 15:00 sixteen days back to 10:00 fourteen days back, so My attendance has one blank day |

Every walkthrough person starts as a Kalyani employee on the 1st of two months back. Each present seed skips the 9th, 18th and 27th, so a month always shows some absent days to tell apart from blank ones. A moment after now is pulled back to now, a day past a month's end to its last day, and a break that would not have begun yet is dropped; `src/data-access/mock/fixtures/staff-months.test.ts` holds those shapes on the 1st, the 2nd, mid-month and the last day.

Only the demo root adds these people (`createDemoData({ staffMonthsWalkthrough: true })`). Every other test keeps the people and counts it always had, such as the Team page's *Deactivated · 2*.

The cases the owner adds at the checkpoint go into this table, and into the proposal's, before §6 starts.

## Change gate and version skew

- **`account_breaks`** is a new table. No published build reads it. The off path never reads it.
- **`account_set_active_v2`** is a new function. `account_set_active` is unchanged and still callable.
- **`admin-accounts`** `set-active` now calls v2. A build published before this change sends the same request and gets the same `profiles` result, plus a history row it never reads. That is not a behaviour change on any surface, so the function needs no gate read. This paragraph records that reasoning against the Edge Function rule. Republish restores builds, not functions: the function keeps recording, which every build tolerates.
- **The roster select** gains an embedded `account_breaks(...)`. That ships in the new build only, after the migration (migrations publish first).
- **Gate off:** every reader takes today's path (`isStaffAt`, one-month arrows, `wasActiveOn`, windows without breaks). Breaks keep being recorded and are simply unread. Turning the gate on later reads every break recorded since Promote.
- **`roundTrip`:** `none: the on path persists nothing; breaks are written by Reactivate whatever the gate, and the off path never reads them`.

## RLS, money, offline

- **RLS:** one new person-scoped table, with a select policy mirroring `profiles_select` and no write policy. Its isolation test is in `tasks.md`. No existing policy changes.
- **Money:** none.
- **Offline:** none. Reactivate goes through the account function, which is online-only as today, and the outbox is untouched.

## Rejected alternatives

- **Remove, then rehire, for anyone gone a month or more.** The owner refused this on 4 December. It turns a pause into a departure: it frees the username and phone, and it adds a new assignment to Team for a person who never left.
- **Record open breaks at deactivation and close them at reactivation.** That means four writers (`set-active`, both Remove paths, the stamp) and a backfill, against one writer for closed breaks (D6).
- **A trigger on `profiles`** that copies the moment on reactivation. The migration rules refuse an ungated trigger on an existing table, and #82 refused one for the same moment.
- **Gate the writer as well.** Breaks closed between Promote and the gate's turn would be lost, and a gate turned off and on would have holes in its history.
- **Arrows that always move one month, plus a person-aware picker** (the first draft of this proposal). The owner wants the arrows to follow the person.
- **Arrows that follow the person with no month picker.** Months whose staff have all left become unreachable.
- **Hide inactive people from the picker.** That loses their earlier months, contradicting #82.
- **Offer anybody with a recorded row in the month.** That contradicts "By staff offers staff". It would also need every visible person's rows before the list could be drawn.
- **Group out-of-month people under a heading, or show them disabled.** That is a second list in a control read at a glance, against the owner's UI conventions.
- **Widen `profiles_select` so a manager sees removed people for months they worked.** That reverses #82's decision. Revisit trigger: a Franchise Admin needs a removed person's last month for pay.

## Tests that read today's behaviour

- `deactivate-then-leave.test.tsx`, *stops By staff's month at the deactivation day*: the Biller is deactivated two business days before `today` and picked on the current month. On the 1st or 2nd of a month, with the gate on, that month does not offer them. Step to the deactivation day's month first. (Clock cases are reasoned, not rerun.)
- The roll-call scenario *Reactivating lists them again from the day it happens* is contradicted with the gate on. Tag the test that asserts it `@cg-off:staff-months`; do not rewrite it.
- The outlet-narrowing tests in `outlet-attendance.test.tsx` (around lines 1780 to 1850) and `e2e/attendance.spec.ts` use people with live assignments in the current month. They should hold both ways.
- Demo cases to use:
  - `DEMO_FORMER_ACCOUNT_ID`: Kalyani employee to 2026-06-30, the removed case.
  - `DEMO_DEACTIVATED_BILLER_ACCOUNT_ID`: deactivated ten days back, assignment open, the Naresh case.

  A mock break is added to one demo person so the on path has a closed break to show. That is a demo fixture, not production data.
