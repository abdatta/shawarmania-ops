# Tasks: the-customer-list-sorts-filters-and-picks

Read `proposal.md` and `design.md` first. The prototype in this worktree is the
starting point; `design.md` → *The prototype, and what is not kept* says what
to remove. **The decisions most often got backwards:** the date range changes
the figures, not who is listed (D2); nothing compares the range with all time
(D8); rank below ninth is a step and the lower half shows nothing (D8); the
name is edited in the row's header and never shown twice (D7); the selection
bar is at the top, Attendance's, with the megaphone (D11); Gold since exists
only with Members: Gold (D3); campaigns are owner only (D4, D11).

## 1. The gate, off

- [x] 1.1 Declare `customer-list-sorts-and-picks` (*CL*) in
  `src/change-gates/gates.ts`: kind `change`, change
  `the-customer-list-sorts-filters-and-picks`, `retireBy` 2027-03-15,
  `roundTrip` `none: the on path persists only through the rename, gold and
  campaign-draft writes the off path already makes and reads`.
- [x] 1.2 Migration: the `change_gates` row, off, with the proposal's On and Off
  sentences, title `Customer list`, `change_number` 86. Run
  `npm run lint:migrations` and `npm run lint:change-gates`.
- [x] 1.3 The toggle point in `CustomersSurface`: `useChangeGate` on renders the
  new list, off renders today's `OutletCustomers` and card untouched. Unit tests
  with `describeChangeGate`: off shows the Regulars and Gold tabs; on shows the
  list's search, Filter button and count line.

## 2. The database reads

- [x] 2.1 Migration `customer_directory_browse(p_outlet, p_query, p_offset)` per
  design D12: query validation, range against business dates, every filter and
  sort of D3–D5, total order, twenty-one rows and `total`, campaign filter and
  `last_sent_at` owner only. Then `customer_directory_browse_ids` (owner only,
  refuses past 5,000) and `customer_directory_opened` (ranks, favourites, bill
  days, given-by, editable). Grants as the existing directory functions. Run
  `npm run lint:migrations`.
- [x] 2.2 pgTAP `supabase/tests/NN_the_customer_list_sorts_filters_and_picks.sql`:
  ranges (last N, all, between; a void counts for nothing); each filter; each
  sort both ways with nulls last; paging total order; search exact before loose;
  ranks (place, steps are the client's) and `rank_of`; favourites from settled
  item lines only; bill days with an all-cancelled day; isolation: a manager is
  refused another outlet, an out-of-reach customer is not found, a manager's
  campaign filter is refused, a billing context and an employee are refused,
  `browse_ids` refused to a manager; nothing written.
- [x] 2.3 `npm run db:reset`, `npm run test:db`, `npm run db:types`, and check the
  types diff holds only the new functions.

## 3. The adapters

- [x] 3.1 `adapters.ts`: the browse contract per D12 (`browse`, `browseIds`,
  `opened`), the row without ranks and favourites, `DirectoryOpened`, and
  `listCustomerBillsOn(outletId, customerId, businessDate)` on the billing
  adapter.
- [x] 3.2 Live adapters: the three RPCs (mapping and errors as the existing
  directory calls), and the day's bills as `listCustomerBills`' select with
  `business_date`. Unit tests for the mapping.
- [x] 3.3 Demo adapter: the prototype's `browseMatching`, reshaped to the split;
  `opened`; `listCustomerBillsOn`; campaign sends for *Sent a campaign*; a
  manager refused the campaign filter. Tests in `customer-directory.test.ts`.

## 4. The page (made real from the prototype)

- [x] 4.1 Remove the prototype scaffolding (design: *not kept*): the variation
  panel, Figures + Open, `CardBody`'s `inline`, `PROTOTYPE` markers, the live
  adapter's `not_built`, `vite.prototype.config.ts`.
- [x] 4.2 The list, sheet and row (D1–D6): the opened row reading `opened` once,
  the status line and rename in the header (D7), figures and rank chip (D8),
  favourites (D9), the bill timeline and list toggle with the day's bills read
  on tap (D10), search highlight as today.
- [x] 4.3 Picking (D11): the pinned bar, Select all from `browseIds`, the
  megaphone **Campaign**, owner only; the composer's `initialAudience`; past
  5,000 the bar says so.
- [x] 4.4 Unit tests: `rankWords`, `whenWords` (business days), the summary line,
  the sort chip flip, Gold since only with Gold, the list and an opened row
  against the demo adapter, rename in the header, gold confirm saying who gave
  it, picking and the hand-off's navigation state.

## 5. Browser tests and both states

- [x] 5.1 A demo spec tagged `@cg-on:customer-list-sorts-and-picks`: filter,
  sort, open a row, tap a timeline dot, rename, pick two and start a campaign
  with them.
- [x] 5.2 Tag existing Customers browser tests the change contradicts
  `@cg-off:customer-list-sorts-and-picks` (the only edit they may receive).

## 6. Docs

- [x] 6.1 `docs/SCREENS.md` Customers section and Campaigns' New campaign,
  `docs/DATA_MODEL.md` directory row, `docs/DEMO_MODE.md` walkthrough.

## 7. Verify and release

- [x] 7.1 `npm run format`, then lint, `format:check`, typecheck,
  `functions:typecheck`, `npm test`, `contrast`, `build`; the database job up to
  the types diff.
- [x] 7.2 Look at it in the demo at phone and tablet width, light and dark.
- [x] 7.3 Commit (git-commit skill), push `HEAD:stage`, watch Staging to green.
- [x] 7.3a Released 2026-11-30 01:53 IST. Live, the row said *Seen yesterday*
  where the timeline said *Today* between midnight and the cutover: *Seen* and a
  first visit's *Since* count business days, as the timeline does, pinned by
  unit tests at 01:30 and 05:00 IST. Behind the same gate; no database change.
- [x] 7.4 **PHASE GATE** (ROADMAP #86): the owner approved the list, its sheet,
  an opened row and picking from the demo before it was wired live; with
  `customer-list-sorts-and-picks` on, the owner sorts and filters an outlet's
  customers with every Campaigns narrowing, reads Points and Spent on each row,
  opens one in place onto its figures, rank, favourite dishes and bill timeline,
  renames and grants gold there, and picks customers into a new campaign; a
  manager's crafted request for another outlet or for campaign history is
  refused by the database; with the gate off the page is today's; and the
  four-role demo walkthrough still walks.

  _(The owner, 30 November: CL on in production since 01:53 IST, pulled off at 13:56 and on at 13:59, the page reverting to Regulars and Gold while off as expected; "we can archive". The database refusals are pinned by the pgTAP and REST suites, green on Staging.)_