# Design: the-logs-keep-each-tablets-minute

Read `proposal.md` first. Everything here happens inside the database. No
TypeScript changes, apart from declaring the gate.

## D1. A scheduled job, not the tablet's report

`public.log_tablet_minute()` is a new function. A new `pg_cron` job,
`tablet-minute-log`, runs it every minute (`* * * * *`). It reads
`device_health` joined to `counter_devices`, `outlets` and `change_gates`, and
writes nothing.

Why a job and not the tablet's own report (`report_device_health_v2`):

- To reach the log, the line has to be an `ERROR`, and an `ERROR` aborts the
  statement that raises it. Raised inside the report, it would fail the
  tablet's report every minute. The report would be lost, and the counter
  would count the failure in its own health.
- A trigger on `device_health` has the same problem: it aborts the upsert.
- Editing `report_device_health` or `_v2` is not allowed anyway (migrations only
  add).

The job fails on its own, in its own session, and fails nothing else.

## D2. The line is a deliberate `ERROR`

Errors Only drops Postgres lines below `ERROR` before they are counted. On
production on 19 December, a `RAISE WARNING` and a `RAISE LOG` were dropped and
an `ERROR` was kept. So the function ends with:

```sql
raise exception using
  message = left('tablet-minute: ' || v_line, 2000),
  errcode = 'TM001';
```

- **The prefix is the contract.** `tablet-minute:` begins every line. A search
  for the timeline matches it. A search for real errors excludes it.
- **The SQLSTATE `TM001` is the second handle.** It is not a standard class,
  so nothing else raises it, and `parsed.sql_state_code` filters on it exactly.
- **The line is capped at 2,000 characters.** Eight tablets fit in roughly 800.
  The cap stops a crowd of tablets from making the line huge.
- With `log_min_error_statement = error`, Postgres also logs the failing
  statement (`select public.log_tablet_minute()`). **Measured on staging on 20
  December 2026 (tasks 3.3): one `postgres_logs` record a run**, with the
  context and statement inside it, `parsed.sql_state_code` `TM001`, about 1 KB
  with one tablet named (each more adds about 90 bytes). A minute's line every
  minute is then about 1.4 MB a day, 43 MB a month, the top of the proposal's
  estimate. pg_cron's own `cron job N starting` line is `LOG`, and Errors Only
  drops it (staging keeps All, so it showed there).

**When there is nothing to say, the job writes nothing.** If no tablet still in
service has a report newer than fifteen minutes, the function returns normally:
no exception, no line. The fifteen minutes means a tablet that goes silent is
still named in about fifteen lines, as *silent*, before the job goes quiet.

## D3. What one tablet's entry says

Only tablets still in service (`counter_devices.removed_at is null`) are listed. The
Change gates page lists them the same way
(`the-gates-page-hides-removed-tablets`). A tablet is listed if it reported in
the last twelve hours. Entries are ordered by outlet name, then label. They are
separated by ` | `.

```
<outlet name>/<label> <build>[·<codes>] <requests> req <failed> failed slowest <ms> ms <age>
```

- `<codes>` are the two-character codes of the gates the page loaded with on
  (`booted_gates` joined to `change_gates.code`), joined with `-` in the order
  the gates were declared (`created_at`, then key). That is the
  same build stamp the tablet shows on screen (`c1f19c32·TX-SM`). It is left
  out when none are on.
- `<age>` is `14 s ago` under two minutes, then `silent 25 min` or
  `silent 2 h 10 min`. Two minutes is the point where the Change gates page
  shows the tablet as *Silent*.
- **There is no customer data, because there is none to give.** `device_health`
  holds only counts and durations
  (`change-gates` → *Tablets report their health without content*). Labels are
  the owner's names for tablets, such as "Counter". They are not people.

## D4. The switch is an `ops` gate, read in the database

The first thing the function does is
`if not public.app_change_gate('tablet-minute-log') then return; end if;`.
`app_change_gate` is the database's own read, already used by triggers and
policies (`dish-ticks`, `role-includes`, `tax-invoice`). Turning the gate on the
Change gates page takes effect at the next minute. No build is involved.

It is kind `ops`, with a `reason`, no `retireBy`, and no toggle point in the
app. It does not count toward the limit of five `change` gates. The tests that
prove both states of the line are pgTAP (tasks 2.4), because the line is made
in the database. `lint:change-gates` asks every gate, `ops` included, for a
`describeChangeGate` unit test and an `@cg-on` browser test. So there are both,
and both test something real (tasks 2.6):

- the unit test pins the one thing the gate changes on a tablet, `·TM` in its
  build code;
- the browser test follows a real counter's health report, with every gate on,
  into the line the function raises, through the service role. That is why
  `service_role` may execute the function. It is the server's own key, never in
  a browser, and the function only raises.

A gate turn makes every tablet reload at its next free moment, and the tablets'
build stamps gain `·TM`. That is harmless, and it is the same for every gate.
Nothing on a tablet reads it.

## D5. Run history is kept one hour

`pg_cron` writes a `cron.job_run_details` row for every run. Every run of this
job ends **failed**, and its `return_message` holds the line, about 1 KB.
Under the existing `cron-run-history-keeps-a-week` (20261011), that adds up to
about 10 MB that never shrinks. A second new job,
`tablet-minute-log-keeps-an-hour`, runs at minute 7 of each hour and deletes
this job's run rows older than one hour. That keeps the cost at about 60 rows,
roughly 60 KB. The weekly job is left alone. The delete is a scheduled job's
runtime work on `pg_cron`'s own table, the same as the weekly job. The migration
itself updates and deletes no rows.

The hour of run history is also a second, short copy of the timeline that the
read-only SQL endpoint can reach with no log query at all:
`select start_time, return_message from cron.job_run_details where jobid = …`.

## Version skew

- **`log_tablet_minute()`**: new. No build calls it. Only `pg_cron` runs it, as
  `postgres`. `execute` is revoked from `public`, `anon` and `authenticated`,
  and granted to `service_role` for the browser test.
- **The two `cron.schedule` calls**: new job names. Neither replaces an
  existing schedule.
- **`change_gates` row `tablet-minute-log`**: inserted off, like every gate.
  Builds published before this change do not know the key. A page snapshot
  ignores keys a build does not declare, and nothing reads it in the app.
- **`device_health`, `counter_devices`, `outlets`, `change_gates`**: read only.
  No column, constraint, policy or trigger is added to them.

**Gate off** writes no line and persists nothing. Run rows from while it was on
expire within the hour. Nothing can be stranded, so `roundTrip` does not apply
to an `ops` gate. The pgTAP test (tasks 2.4) proves off means no exception.

**No RLS, money or offline semantics.** The function is `security definer`
under the job's own role, reads rows across outlets for a log only operators
read, and returns nothing to any client. No table is outlet-scoped by this
change, so there is no new isolation test. The function's revoked `execute` is
tested instead.

## Rejected alternatives

- **A history table of tablet minutes** (one row per tablet per minute). About
  90 MB over six months, or about 250 MB with a per-resource breakdown. The owner
  refused new database data on 19 December 2026: 500 MB must hold six months
  and more, and the goal was to keep what the logs gave, not to add a store.
- **The tablet sends a richer digest to an Edge Function, which logs it.** That
  would give per-resource counts and offline time. But it adds one request per
  tablet per minute, changes the counter's runtime, and raises the request
  budget (`e2e-auth/request-budget.spec.ts`). That is more than the look-back
  needs.
- **`RAISE WARNING` or `RAISE LOG`.** Errors Only drops both. This was proved on
  production on 19 December.
- **Raising from `report_device_health_v2`, or from a trigger on
  `device_health`.** Either would fail the tablet's report every minute (D1).
- **One line per tablet.** It carries the same information in more lines, and
  costs more per byte of content, because each log record carries its own
  metadata.
- **Switching production back to All.** That is the 1.3 GB a month this whole
  effort removed.
- **A `change` gate with a retirement date.** Retiring it would leave the line on with no way to stop it short of a migration.
  The reason to stop it, Supabase's Free-plan terms, has no date.
- **No gate, relying on a revert.** A revert removes code, not a scheduled job:
  migrations only add, so the job would keep running. The job is also work on
  the database every minute, which the counter shares. The way out has to be a
  switch that acts in seconds.
- **Relying on the weekly run-history cleanup.** About 10 MB held permanently,
  against an owner who is counting database megabytes (D5).
