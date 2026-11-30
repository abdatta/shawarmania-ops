# Design: the-month-so-far-is-cut-on-its-last-day

## Context

`revenue_compared_windows` (migration `20261025000000`, internal, granted to no role) builds the windows that Overview's month (`overview_month`) and Analytics' Month (`sales_analytics_v2`, `sales_analytics_series_v2` and their `_v3` delivery variants) compare with. Its TypeScript twin, `monthBack` in `src/domain/revenue-figures.ts`, gives Analytics its range labels and the demo its figures. Both decide "whole month" by dates alone: the window starts on the 1st and ends on its month's last date. On that last date the month is still trading, and the rule compares it with the whole previous month, uncut.

## D1. A month is whole only once it is over

A month-aligned window that ends on its month's last date is whole only when that date is not today. While it is today, the window is the same day-of-month span in each earlier month, clamped to a shorter month, with the cut when not clamped, exactly as on every earlier day of the month.

| Today              | Current window | Compared with      | Cut                       |
| ------------------ | -------------- | ------------------ | ------------------------- |
| 30 Nov             | 1–30 Nov       | 1–30 Oct           | 30 Oct, up to now's time  |
| 31 Oct             | 1–31 Oct       | 1–30 Sep (clamped) | none, whole               |
| 31 Jan             | 1–31 Jan       | 1–31 Dec           | 31 Dec, up to now's time  |
| 28 Feb 2027        | 1–28 Feb       | 1–28 Jan           | 28 Jan, up to now's time  |
| 31 Mar             | 1–31 Mar       | 1–28 Feb (clamped) | none, whole               |
| 15 Oct, Sep picked | 1–30 Sep       | 1–31 Aug (whole)   | none                      |

"Today" is the server's business date through the outlet's cutover in the database, and the page's `today` in the TypeScript twin, the same `today` that already decides whether a window is cut. With several periods, each earlier month follows the same rule (on 30 November: 1–30 October, 1–30 September, 1–30 August, each cut).

## D2. Replace the internal function in place, with the owner's agreement

`revenue_compared_windows` is replaced in place under `-- release-lint: allow function-change`. The owner agreed to this on 30 November. It is safe for version skew because:

- no role may execute it, so no published build calls it; only the server reads named above do;
- its name, arguments and result columns are unchanged, so those reads need no new version;
- it writes nothing, so a build on either side of the migration reads only figures.

The month rule moves into a new immutable helper, `revenue_month_window(from, to, back, in_progress)`, also granted to no role, which the replaced function calls. The helper exists so the rule can be tested at any date: the windows function reads today from `now()`, which a test cannot move, while the helper takes "in progress" as an argument.

Between the migration and the publish that follows it, a few minutes in one Deploy, a page on the old build could label a last-day comparison _1–31 Oct_ while the figure is 1–30 October. Only on a month's last day, only on owner pages, until the next load.

### Rejected

- **A change gate** with `_v2` copies of the windows function and of every read that calls it (`overview_month`, `sales_analytics_v2`, `sales_analytics_series_v2`, and the `_v3` delivery reads), plus a client toggle. Off would be today, but it is several times the code and tests for a rule that applies about five days a year on owner pages that a revert can wait out. The owner chose no gate.
- **Fixing the test instead** (the comparison on the last day stays whole and uncut). That is the behaviour the owner rejected: it is the morning-dip skew design D3 of `revenue-reads-the-same-everywhere` exists to remove.
- **Keying "in progress" on `p_cut = 'now'`** in the database. The TypeScript twin has no cut argument, only `today`; keying both on "ends today" keeps them one rule. The client always sends `'now'` when a range ends today, so the two coincide in use.

## Money, RLS, offline

No money arithmetic changes: `revenue_figures` and the cut instant are untouched; only which dates are compared changes. No policy, grant or table changes; the new helper is revoked from `public`, `anon` and `authenticated` like its caller. Nothing offline.
