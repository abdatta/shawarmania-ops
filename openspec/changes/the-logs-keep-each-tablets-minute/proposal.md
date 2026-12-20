# Proposal: the-logs-keep-each-tablets-minute

> **Model**: Opus · **Kind**: operations, not a roadmap change · **Gate**:
> `tablet-minute-log` (*TM*), an `ops` gate: with it on, the database writes
> one log line a minute naming every tablet's last report; off, it writes
> nothing, as today

## Why

On 19 December 2026 production's *Log volume control* was set to **Errors
Only** (`docs/OPERATIONS.md` → *Supabase log volume*), to keep log ingestion far
under the Free plan's 1 GB a month before Supabase starts billing it in early
2027. Errors Only drops every API gateway line for a successful request and
every Postgres line below `ERROR`. That was about 96% of what we logged, and it
is what took ingestion from about 1.3 GB a month to a small fraction of it.

It also took away the one thing those lines were good for: **looking back over
the last 24 hours at what each tablet was doing.** On 12 October (#74) the
gateway lines showed, minute by minute, that one tablet was flooding the server.
Tablet health on the Change gates page shows only the current minute, because
`device_health` keeps one row per tablet and each report overwrites it. Errors
are still kept, so a failure still leaves a trace. A tablet that is quietly
asking too much, or went silent for twenty minutes this morning, now leaves none.

The owner wants that look-back kept, **through the logs only**: no new rows in
the database, because 500 MB must hold six months and more of the business, and
a history table of tablet minutes would take 90 to 250 MB of that over six
months. Free logs are kept for one day, so a day is the look-back we had, and a
day is what this restores.

## What changes

**Once a minute, the database writes one log line about the tablets.** It names
every registered tablet that has reported in the last twelve hours, by outlet
and label, with what its latest report said: its build and the codes of the
gates it loaded with on, its requests, failures and slowest request in that
minute, and how long ago it reported. A tablet that stopped reporting is still
named, with its age, so a silence reads as one. Example:

```
tablet-minute: Cafe/Counter c1f19c32·TX 42 req 0 failed slowest 812 ms 14 s ago | Cafe/Kitchen c1f19c32·TX 18 req 0 failed slowest 301 ms 40 s ago
```

**The line is logged as an error on purpose**, because Errors Only keeps
Postgres lines of severity `ERROR` and above and nothing else. Every line starts
`tablet-minute:`, so a search for real errors leaves it out by adding
`not like 'tablet-minute:%'`, and a search for the timeline asks for exactly it.

**When no tablet has reported for fifteen minutes**, the shop is shut and the
tablets are off: no line is written, which saves the overnight hours.

**What it costs**:

- Log ingestion: at most 1,440 lines a day, about 30 to 50 MB a month, under 5%
  of the 1 GB. Less on days the tablets are off overnight.
- Database: nothing new is stored. The scheduler records each run, as it does for
  every job; this job's records are kept one hour, about 50 KB at most.
- Requests: none. Tablets already send their report once a minute; the line is
  built from what they sent. The counter and kitchen do not change.
- Database work: reading at most a few dozen small rows once a minute.

**The switch.** A new gate on the Change gates page, *Tablet minute in the logs*,
off when deployed. The owner turns it on after the Promote. It is a permanent
`ops` switch rather than a change gate, because the reason to turn it off may
come at any time and for good: if Supabase starts billing ingestion, takes
Errors Only away from Free, or the line ever costs more than it saves.

## Change gate

`tablet-minute-log`, code **TM**, kind `ops`.

- **On**: Once a minute the database writes one log line, kept by Errors Only,
  naming each tablet's last report: build, requests, failures, slowest request
  and age.
- **Off**: The database writes no tablet line, and tablet health is seen only
  live on the Change gates page, as today.

It is an `ops` gate (permanent) because whether this line is worth its log
volume depends on Supabase's Free-plan decisions, which have no date. Turning
it on or off reloads tablets at their next free moment, as every gate turn does;
nothing on a tablet reads it.

## Non-goals

- **No history in the database.** No table, no column, no extra row kept beyond
  an hour of the scheduler's own run records. The owner refused a history table
  on 19 December 2026 for its size over six months.
- **No change to the tablets' report.** No new fields, no per-resource breakdown,
  no second request. A richer report from the tablet was considered and refused
  (see `design.md`).
- **No screen.** The line is read in Supabase's log explorer or through the
  Management API, by the owner or an agent. Nothing in the app shows it.
- **No per-request detail.** Paths, IPs and response sizes stay in the gateway
  lines Errors Only drops. For those, switch the project to **All** for the
  incident, as `docs/OPERATIONS.md` already says.
- **No change to Errors Only or to `log_min_messages`.**
- **Not a roadmap row.** This is operations tooling.

## Docs updated before archive

- `docs/OPERATIONS.md` → *Supabase log volume*: the line, its prefix, how to read
  the timeline and how to leave it out of an error search; what it costs; the
  switch.
- `docs/OPERATIONS.md` → the `pg_cron` run history paragraph: this job's runs
  read **failed** every minute by design, and its history is kept one hour.
- `docs/RELEASES.md` → *Tablet health*: one sentence that the last day of
  reports is in the logs while `tablet-minute-log` is on; and the `ops` gate
  paragraph names it as the first `ops` gate.
- `openspec/changes/archive/2026-10-30-the-app-asks-the-server-less/log-quota-status.md`:
  a timeline entry when it is turned on, with the measured daily volume.
