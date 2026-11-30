## 1. The rule, in the database

- [x] 1.1 Migration: `revenue_month_window(from, to, back, in_progress)`, immutable, revoked from every role; `revenue_compared_windows` replaced in place (`release-lint: allow function-change`, the owner's agreement) to call it with `p_to = today`
- [x] 1.2 `npm run lint:migrations` green
- [x] 1.3 `93_revenue_reads_the_same_everywhere.sql`: the helper pinned at the dates in design D1, in progress and finished; the helper is not executable; test 12 passes on 30 November

## 2. The rule, in the app

- [x] 2.1 `monthBack` in `src/domain/revenue-figures.ts` takes whether the window is in progress; `windowsFor` and `comparisonWindow` pass `to === today`
- [x] 2.2 `revenue-figures.test.ts`: the same dates as the pgTAP cases, through `windowsFor` and `comparisonWindow`

## 3. Docs

- [x] 3.1 `docs/DATA_MODEL.md` and `docs/TESTING.md`

## 4. PHASE GATE

- [x] 4.1 Quick gates, `93` and the unit tests locally; pushed to `stage`, Staging green, and the staging build carries the commit


  _(Staging green on `2842dd1b`, promoted to production on 30 November; the owner read November cut on its last day and called the archive.)_