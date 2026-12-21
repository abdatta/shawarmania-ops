# Proposal: by-staff-follows-the-month

> **Model**: Opus · **Kind**: correction to shipped behaviour, not a roadmap change · Attendance's By staff offers the people who were staff in the month on screen, its arrows follow the person, and a reactivation no longer turns the break into absent days · **Gate**: `staff-months` (`SM`)

## Why

On 4 December the owner opened Attendance → By staff for December and found Naresh in the person picker. Naresh was deactivated at 23:00 on 27 October and has not worked since. Nobody pressed **Remove** on Team, so his Kalyani Cafe staff assignment is still open.

The picker asks one question: "does this person have a live staff assignment at a selected outlet today?" It never looks at the month on screen. That gives two wrong answers:

- **Deactivated and not removed**: offered for every month. Naresh shows in December, and his calendar there is empty.
- **Removed**: offered for no month at all. Remove ends every assignment, so the months a removed person really worked can no longer be read on By staff.

A third problem surfaced while working through the cases. **Reactivating someone erases their break.** `profiles.deactivated_at` holds one moment and Reactivate clears it. If Naresh came back on 1 December, the app would think he never left: November would read as 30 absent days on By day, on By staff and on his own My attendance. On 30 October the owner accepted that gap, because a history seemed too much machinery for something rare. On 4 December the owner reversed that: the arrows have to skip the months a person was away, and that needs the breaks remembered.

## What Changes

**The picker follows the month.**
- By staff offers whoever was staff at a selected outlet on at least one day of the month on screen, counting only days their account was switched on.
- December opens without Naresh. October offers him.
- A removed person is offered again for the months they worked. That applies to the owner only, because a manager cannot see removed people (Non-goals).

**The arrows follow the person.**
- With someone picked, previous and next jump to that person's nearest earlier or later month, skipping months they were not staff in.
- An arrow is greyed out where there is no such month. Next still never passes the current month.
- If Naresh is reactivated in December, next from his October goes straight to December.

**The month name opens a month picker.**
- The month's name is one big button. Tapping it shows a year of months in a grid, with arrows to change the year, from the first month anybody at the selected outlets was staff through this month.
- With someone picked, only the months they worked can be tapped; the rest are greyed out.
- Picking one jumps there, and the picker then offers that month's people.
- Without it, a month whose staff have all since left could not be reached at all.

**An empty month is never a dead end.** A month with nobody to offer says *Nobody was on these outlets' staff in {Month YYYY}.*, and the month control stays on screen.

**Reactivating keeps the break.**
- Reactivate records the deactivation and reactivation moments, by the database clock, in a new history.
- One rule decides which days count, on every attendance surface: **a day is a person's only if their account was switched on at that day's arrival deadline.** By day, By staff and My attendance all apply it.
- Days inside a break are time away: never absent, and not listed on By day unless they carry a row.

**One-off data repair.** Ariful, Naresh and Priyanka have Kalyani Cafe staff assignments dated from 30 and 31 July. The Cafe's first check-in was 28 September; until then they worked at Kalyani, whose assignments ended on 27 September. Their Cafe start dates become 28 September, so the Cafe's earlier months stop offering them or painting their days absent. This is a production repair outside any migration, run once after Promote with the owner's go-ahead (design D7).

## Built in two halves: the demo first, the real thing after the owner tries it

The owner wants to try every case in the demo before anything real is built. So the work stops halfway, at a checkpoint.

**First half: the demo.** It covers:
- the switch;
- the day rule and the month search, as tested pure functions;
- the demo's mock data, which remembers breaks, and its Reactivate, which records them;
- seeded demo people, one per case below;
- every screen change, on the demo's switch.

Nothing goes to the database, the account function, `stage` or production. The owner tries it on a local demo (`/demo/owner/attendance`). The demo's Change gates page (`/demo/owner/change-gates`) turns the switch off for a side-by-side comparison.

**Checkpoint.** Work stops until the owner says the demo is right. Their changes are recorded in `tasks.md` and made in the demo before the second half starts.

**Second half: the real thing.**
- the migration, the history's access rules and their isolation tests;
- the new account function and the live data access;
- the component and browser tests both ways, and the docs;
- `stage`, Promote, the Cafe start-date repair, and the release.

### Cases to try in the demo

Each one is a seeded person or a thing to do, with what should happen. Dates are relative to the demo's today, as every demo seed is.

| # | Case | Try | Expect |
|---|---|---|---|
| 1 | Deactivated last month, never removed (Naresh) | Open By staff on this month, then step back | Not in this month's picker; offered last month, whose calendar stops on the deactivation day; next greyed out |
| 2 | Deactivated earlier this month, never removed | Open this month | Offered; days after the deactivation are blank, not absent |
| 3 | Removed (all assignments ended) | Month picker → a month they worked | Offered there; not in any later month |
| 4 | Away a whole month, reactivated this month | Pick them two months back, press next | Jumps straight to this month; the month away is never shown for them; By day lists them on none of its days |
| 5 | A week's break inside one month | Open that month | The break's days are blank, not absent; the days either side read as usual |
| 6 | Reactivated after the 1 pm deadline | Open that day on By day | Not listed that day; listed from the next |
| 7 | Deactivated and reactivated before 1 pm the same day | Open that day | Listed as usual; absent if no check-in |
| 8 | A manual check-in inside a break | Open that day on By day | Listed with the row, noted *deactivated* |
| 9 | Joined in the middle of this month | Open this month and last | Offered this month only; previous greyed out |
| 10 | Moved from one shop to another | Switch the outlet chips | Each shop offers them for its own months; their month still shows both shops' days |
| 11 | A month nobody offered today worked in | Month picker → the oldest month | Reachable; offers that month's staff |
| 12 | A month with nobody at the selected shop | Month picker or arrows to before anyone joined | *Nobody was on these outlets' staff in …*, with the month control still there |
| 13 | Their own calendar | Switch to that person's My attendance (cases 4 and 5) | The same blank days as the manager sees; month arrows step one month as today |
| 14 | Do it live | Team → Deactivate someone → Reactivate → Attendance | A break of seconds: nothing changes, because the 1 pm rule is unaffected |
| 15 | Do it live, then Remove | Team → Deactivate → Remove → Attendance | Still offered this month and in every earlier month they worked, because Remove ends their assignments today and erases nothing |
| 16 | Switch off | Change gates → turn off *staff-months* | Everything reads as today: live-assignment picker, one-month arrows, breaks read as absent |

## Change gate

**`staff-months` (`SM`)**, depends on nothing.

- **On:** By staff offers the people who were staff in the month on screen, its arrows follow the person and skip the months they were away, and days inside a deactivation break never read absent.
- **Off:** By staff offers everybody with a live staff assignment whatever the month, its arrows move a month at a time, and a reactivation turns the break into ordinary days.

**Recording the history is not gated.** From the release onward, Reactivate always writes the break. With the gate off, nothing reads the history, so nobody sees any change. Recording starts at Promote rather than at the gate's turn, so a break closed in between is not lost. Turning the gate off strands nothing: the history is a new table only the on path reads, so `roundTrip` is `none:`. The off path never reads the history and loses nothing it had.

## Non-goals

- **A Franchise Admin still cannot see removed people.** `profiles_select` admits a manager only through a live assignment at their outlet. On the two-step departure (#82) the owner decided that Remove is the moment a person leaves the manager's list. This change widens no policy.
- **Closed outlets get no chip.** Kalyani's July to September staff, Arpita among them, stay off By staff's picker. Their days still show inside the month of anyone who later moved to an open outlet. If that is ever needed, offering closed outlets as chips for the owner is a change of its own.
- **Breaks before this ships are not recovered.** The app never kept them. Today only Naresh and Arpita are switched off, and their current deactivations are kept as they are.
- **Team is unchanged.** Deactivate, Reactivate, Remove, and the *Deactivated · 27 Oct* label stay as they are. Team does not show the history.
- **My attendance's month control** still moves a month at a time. Only its days learn about breaks.
- The by-staff read (`listPersonRange`) and the calendar's marks are unchanged, and so is sign-in.

## Docs to update before archive

- `docs/SCREENS.md`: the By staff paragraph (the picker follows the month, the arrows follow the person, the month picker, removed people for the owner only) and the By day paragraph on deactivated people (breaks are remembered).
- `docs/DATA_MODEL.md`: the new `account_breaks` table and `account_set_active_v2`, and the `profiles.deactivated_at` comment (cleared on reactivation, now with the break kept).
- `docs/TESTING.md`: the new pgTAP file.
- `docs/DEMO_MODE.md`: the new demo people and the cases they show.
