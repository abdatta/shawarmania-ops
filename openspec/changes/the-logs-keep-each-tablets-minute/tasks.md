# Tasks: the-logs-keep-each-tablets-minute

Read `proposal.md` and `design.md` first. **The decisions most often got
backwards:** the line is raised by a job of its own, never from the tablet's
report or a trigger, because an `ERROR` aborts whatever raises it (D1). It must
be an `ERROR`, because Errors Only drops `WARNING` and `LOG` (D2). The gate is
`ops` and read in the database, with no app toggle point (D4). This job's run
history is kept one hour, not a week (D5). Nothing new is stored.

## 1. The gate, off

- [x] 1.1 Declare `tablet-minute-log` in `src/change-gates/gates.ts`: kind
  `ops`, code `TM`, change `the-logs-keep-each-tablets-minute`, `roundTrip`
  `none: the on path persists nothing; its scheduler records expire within the hour`,
  and a `reason` saying that whether the line is worth its log volume depends
  on Supabase's Free-plan terms, which have no date, so the switch outlives the
  change. Check first that `TM` is unused among live gates on `origin/stage`.
- [x] 1.2 Migration `…_the_logs_keep_each_tablets_minute.sql`, first statement:
  the `change_gates` row, off, kind `ops`, title `Tablet minute in the logs`,
  with the proposal's On and Off sentences, `change_name`
  `the-logs-keep-each-tablets-minute`, `change_number` null.
- [x] 1.3 `npm run lint:migrations` and `npm run lint:change-gates`.

## 2. The database

- [x] 2.1 Same migration: `public.log_tablet_minute()` (D2, D3): plpgsql,
  `security definer`, `set search_path = ''`. It returns at once while
  `app_change_gate('tablet-minute-log')` is false, and returns when no
  tablet still in service reported in fifteen minutes. Otherwise it builds the line and
  raises it with `errcode = 'TM001'`, capped at 2,000 characters. Revoke
  `execute` from `public`, `anon`, `authenticated`. Add a comment on the
  function saying the error is deliberate.
- [x] 2.2 Same migration: `cron.schedule('tablet-minute-log', '* * * * *',
  'select public.log_tablet_minute()')`, and
  `cron.schedule('tablet-minute-log-keeps-an-hour', '7 * * * *', …)` deleting
  this job's `cron.job_run_details` rows older than one hour (D5).
- [x] 2.3 `npm run lint:migrations`.
- [x] 2.4 pgTAP `supabase/tests/99_the_logs_keep_each_tablets_minute.sql`.
  - Gate off: `lives_ok`.
  - Gate on with no report in fifteen minutes: `lives_ok`.
  - Gate on with two fresh reports: `throws_like` with SQLSTATE `TM001` and a
    message beginning `tablet-minute:`, both labels, the build stamp with gate
    codes, and the counts.
  - A report 25 minutes old is named as silent.
  - A removed tablet is not named.
  - A report older than twelve hours is not named.
  - Twenty tablets give a message of at most 2,000 characters.
  - `anon` and `authenticated` are refused `execute`.
  - Both jobs are scheduled with their cron expressions.
- [x] 2.5 `npm run db:types`; check the diff (expect nothing, or only the
  function's signature).

- [x] 2.6 The tests `lint:change-gates` asks of every gate, `ops` included
  (design D4).
  - `describeChangeGate('tablet-minute-log', …)` in
    `src/components/build-version.test.tsx`: `·TM` is in the build code only
    while the gate is on.
  - `e2e-auth/tablet-minute-log.spec.ts`, tagged `@cg-on:tablet-minute-log`: a
    real counter's health report, with every gate on, comes out in the line the
    function raises (run through the service role, so `service_role` may
    execute it).

## 3. Verify

- [x] 3.1 Run the quick gates and the db gates from `verify.yml` locally.
- [x] 3.2 Push to `stage`. Let staging CI run the browser suites.
- [x] 3.3 On staging, turn the gate on with `change_gate_force`. Open a staging
  counter for two minutes. Read `postgres_logs` over a ten-minute window
  (narrow, per `docs/OPERATIONS.md` → *Reading logs within the query
  allowance*):
  - the line is there at `ERROR`, once a minute;
  - how many records each run makes, including whether the `STATEMENT` line is
    a separate record;
  - the bytes a line costs.

  Turn the gate off and see the lines stop. Record what you find in `design.md`
  D2.
- [ ] 3.4 Read `cron.job_run_details` on staging: the job's runs read failed,
  and the hourly cleanup leaves no row of it older than an hour.

## 4. Docs

- [x] 4.1 `docs/OPERATIONS.md` → *Supabase log volume*. Add:
  - what the line is, and that it is deliberate;
  - the queries for the timeline (`like 'tablet-minute:%'`) and for real errors
    (`not like`, or not SQLSTATE `TM001`);
  - its measured cost;
  - the switch.

  Also take the request-timeline bullet's "is gone" back to what is still gone:
  per-request detail.
- [x] 4.2 `docs/OPERATIONS.md`, the `pg_cron` run history paragraph: say that
  `tablet-minute-log` runs read **failed** every minute by design, and that its
  history is kept one hour.
- [x] 4.3 `docs/RELEASES.md`:
  - *Tablet health*: one sentence that the last day of reports is in the logs
    while `tablet-minute-log` is on;
  - the `ops` gate paragraph: name it.

## 5. Release

- [ ] 5.1 After the owner's Promote, the owner turns `tablet-minute-log` on.
  Within ten minutes, read production's `postgres_logs` over that window for
  `tablet-minute:` at `ERROR`.
- [ ] 5.2 After one full trading day, measure that day's ingest on Usage. Add a
  timeline entry to
  `openspec/changes/archive/2026-10-30-the-app-asks-the-server-less/log-quota-status.md`
  with the line's share of it.
- [ ] 5.3 PHASE GATE: no ROADMAP.md checkpoint (operations, no roadmap row). The
  gate here is the owner's word after 5.2: the line is in production's logs, the
  day's ingest is within the proposal's estimate, and the docs say how to read
  it. Archive only then.
