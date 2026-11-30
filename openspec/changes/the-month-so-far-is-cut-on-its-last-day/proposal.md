# Proposal: the-month-so-far-is-cut-on-its-last-day

> **Model**: Opus · **Kind**: bug fix, not a roadmap change · corrects which earlier month Overview's month and Analytics' Month compare with on the last day of a month · **Gate**: none (see below); `93_revenue_reads_the_same_everywhere.sql` pins the month rule at any date and passes on the last day of a month, and the TypeScript twin's unit tests pin the same cases.

## Why

On the last business day of a month, Overview's month and Analytics' Month compare the month so far with the whole previous month, uncut. On the morning of 30 November that sets nine hours of the 30th against all of 1 to 31 October, so the month reads as a fall that recovers overnight. That is the skew the comparison cut exists to remove. It happens because the windows treat 1 to 30 November as a whole month the moment its last date is today, and a whole month compares with the whole previous month.

Found when `93_revenue_reads_the_same_everywhere.sql` test 12 failed on Staging for the whole business day of 30 November (runs 46320049505 and 46321779796). The owner decided on 30 November: while the month is still in progress, it compares like any other day.

## What Changes

- A month still in progress, its last date being today, compares with the same day-of-month span of the previous month, cut at the time it is now, exactly as every earlier day of the month does. On 30 November that is 1 to 30 October, with 30 October counted up to now's time of day.
- Where the previous month is shorter (31 October against September), the window is clamped and counts whole, uncut, as today.
- A finished month (September 1 to 30 picked in October) still compares with the whole previous month.
- Analytics' range labels (_vs 1–30 Oct, until 9:20 am_) follow the same rule, so the label and the figure agree.

## Change gate

No gate: the change reaches only two owner and manager reads, Overview's month and Analytics' Month, away from the counter and kitchen, and writes nothing. The revert is clean: the database function keeps its name, arguments and result shape, so every published build reads it unchanged before and after, and no row, queue or browser storage changes shape. Putting the old rule back is a revert of the app code plus one migration restoring the old function body, about an hour through `stage` and a Promote, which an owner screen can wait out. The owner agreed on 30 November to replace the internal function in place (design D2).

## Non-goals

- Equal windows (Analytics' 1d, 7d and custom ranges) are unchanged.
- Chart points and table rows for earlier dates stay whole days, as now.
- The delivery rule on the cut date (counted once today's delivery has arrived) is unchanged.
- No change to how a finished whole month, or a clamped window, compares.

## Docs to update before archive

- `docs/DATA_MODEL.md`: the `revenue_compared_windows` sentence under one revenue's reads, and the new `revenue_month_window` helper.
- `docs/TESTING.md`: the `93_revenue_reads_the_same_everywhere.sql` entry.
