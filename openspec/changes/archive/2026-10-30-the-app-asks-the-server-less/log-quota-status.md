# Supabase Log Quota: Where It Stands

The running record for the decision this change serves: whether the
Shawarmania organisation can stay on Supabase's Free plan once log quotas are
enforced in early 2027. Read this first to pick the work up; append to the
timeline, newest last, whenever something moves.

## The problem

Supabase now meters logs. On the Free plan, from early 2027: **1 GB of log
ingestion a month** and **100 GB of log query** (what anybody reads back). The
production project `iefcidjbfnmsiqithqbj` was at 1.02 GB on day 19 of the cycle
that runs 27 September to 27 October 2026, on course for about 2 GB.

About 96% of the volume is the API gateway's `edge_logs`: one ~2.8 KB line per
request the app makes, about 30,000 a day on 15 October. No Supabase setting
reduces it today, and the Postgres settings Supabase's guide names are already
at their quietest defaults. `docs/OPERATIONS.md` → *Supabase log volume* has
the measurement method and the query-allowance habits.

**Why it matters.** Supabase support confirmed that a Free organisation over
its log ingest falls under the general Fair Use Policy, not a "stop logging at
1 GB" rule. The listed restrictions include pausing projects, a read-only
database and 402 responses, any of which stops the counter.

## The plan (owner, 2026-10-15)

1. Cut our own requests: this change, gate `fewer-requests` (FR), about 30%
   fewer, which is about 1.5 GB a month. Still over 1 GB on its own.
2. Ask Supabase for a way to reduce gateway logs, and keep asking until
   **31 December 2026**.
3. If nothing changes by then, **upgrade the organisation to Pro** ($25 a month:
   20 GB ingest, 2,000 GB query). It is a minute's change on the billing page,
   so it is the backstop, not a project.

## Timeline

- **2026-10-15**: production measured (`design.md` → Context).
- **2026-10-15**: support ticket *Free plan: please let us turn off or filter
  API gateway logs*, from the dashboard's support form. Replies go to the
  account email, iamrohandatta@gmail.com. "Allow support access to your
  project" was turned off before sending. Supabase's AI agent ("Sam") answered
  that no setting exists and that overuse falls under Fair Use, as above.
- **2026-10-15**: feature request opened as abdatta:
  [supabase discussions #51817](https://github.com/orgs/supabase/discussions/51817),
  *Logs: let us filter, sample or turn off API gateway (edge_logs) ingest*.
- **2026-10-15**: comment on Supabase's pricing announcement,
  [#50925](https://github.com/supabase/supabase/discussions/50925#discussioncomment-18960277),
  linking #51817.
- **2026-10-15**: we replied to the ticket asking for a person, with two
  questions: which enforcement action applies to a Free organisation over log
  ingest, and from what date; and whether gateway-log filtering or sampling is
  on the roadmap. Sam handed the ticket to a teammate a minute later. No person
  has written as of 2026-10-16.
- **2026-10-15**: this change reached `stage` (`aef1206d`); Staging run
  38795129252 passed. `fewer-requests` is in staging, not yet in production.
- **2026-10-15**: Supabase's pricing and offering manager, `leizerbeam`,
  [replied on #50925](https://github.com/supabase/supabase/discussions/50925#discussioncomment-18953313).
  Log drains do not reduce ingest. They are proposing internally a per-service
  log *verbosity* control, like Postgres's `log_min_messages`, for the API
  gateway, Realtime and Edge Functions, so gateway logs could be set to errors
  only. He asked whether that would solve it.
  [diarmidmackenzie](https://github.com/supabase/supabase/discussions/50925#discussioncomment-18953618)
  (Free plan) answered yes, on three conditions: it is available on Free, it
  ships before enforcement, and Free organisations face no Fair Use restriction
  for log ingest meanwhile. `riglar` asked for drop rules by endpoint, and
  `Fab-Ver` added a +1.
- **2026-10-16**: the owner turned `fewer-requests` on in staging.
- **2026-10-16**: promoted to `main` as `8951e81a` (Promote 07:06 UTC, Deploy
  of `f0b4c7c6` green) and turned on in production at 07:11 UTC (12:41 IST).
  Both production tablets, *Shawarma Kitchen* and *Kalyani Counter 2*, ran
  build `f0b4c7c` with the gate on through that day's service: about 2
  requests a minute idle, no failures.
- **2026-10-16**: we replied to leizerbeam on #50925, approved by the owner,
  [in his sub-thread](https://github.com/supabase/supabase/discussions/50925#discussioncomment-18990245):
  the verbosity control would solve it for us on diarmidmackenzie's three
  conditions, with our numbers (96% `edge_logs`, ~1.5 GB a month after our
  ~30% cut, preflights ~9%) and a link to #51817.
- **2026-10-16 to 22**: more Free and paid users joined #50925 with the same
  numbers (90–98% `edge_logs`), asking for errors-only, sampling, and route or
  method exclusion including preflights. No new word from leizerbeam.
- **2026-10-22**: `kemaldotearth` (Kemal, who works on Supabase Studio and
  its logs screens) replied on
  [#51817](https://github.com/supabase/supabase/discussions/51817#discussioncomment-19117446)
  with a video mock of a per-project log-ingest setting, *off / min / max*,
  where switching off or to *min* keeps no history. He asked us four questions:
  whether "raise the level when needed, no history" is enough during an
  incident; whether off/min/max is enough or we need per-source filters;
  whether stopping ingest on Free while the project runs as usual would work;
  and what the mock misses.
- **2026-10-22**: we answered Kemal, approved by the owner,
  [under his comment](https://github.com/supabase/supabase/discussions/51817#discussioncomment-19120777):
  no history is fine if _min_ keeps errors (4xx/5xx, plus a slow-request
  threshold); off/min/max is enough if preflights drop below _max_, per-source
  levels nice but not essential; yes to stopping ingest on Free while the
  project runs, provided going over never pauses it, makes it read-only or
  returns 402s; and asked for per-source daily ingest on the usage page and the
  setting on Free before enforcement.
- **2026-10-22**: the support ticket is unchanged since Sam's hand-off on
  15 October; no person has written.
- **2026-10-22**: production measured again, the 24 hours to 10:30 UTC, gate on:
  28,911 gateway requests (92 MB of logs) against 30,162 (~88 MB) on 15
  October, while orders rose from 54 to 79, so requests per order fell from
  about 560 to about 370 (−35%). Daily volume is flat because trading grew: at
  this pace, about 2.7 GB a month. The kitchen no longer reads its categories
  or the gates; the counter still reads the gates about 545 times a day, in
  step with its menu and shift re-reads, which points to the counter re-reading
  everything each time it returns to the foreground (40 to 140 times an hour),
  something `fewer-requests` does not touch. Two Windows counters share its
  address.
- **2026-10-30**: the owner called the change done on the per-order figure:
  −35% requests per order is its success test, so it archived without waiting
  for the 27 October to 27 November cycle or a pull of the gate. This record
  moved with it, to
  `openspec/changes/archive/2026-10-30-the-app-asks-the-server-less/`, and the
  gate's retirement (`retire-fewer-requests`) keeps the on path for good. The
  cycle's ingestion is still worth reading on the Usage page after 27 November,
  for the Free-or-Pro decision rather than for the change.
- **2026-10-23**: leizerbeam pointed every other #50925 commenter to #51817
  and Kemal's mock, which he called a proposed "Debug mode".
- **2026-10-26**: a person on the support ticket (SU-509082, David
  Whittington) answered both questions. No enforcement date yet; the grace
  period runs through the start of 2027; a Free organisation over quota gets a
  notice to the billing email and a grace period under the Fair Use Policy,
  "rather than an immediate cutoff"; usage during the soft launch has no
  effect once it ends. No gateway filter yet, but more log controls are
  planned during the grace period. Supabase closed the ticket on 27 October.
- **2026-11-03**: Kemal summarised our and Fab-Ver's answers on #51817 (min
  keeps 4xx/5xx and slow requests; preflights below max; on Free, stopping
  ingest must never pause, go read-only or return 402s; per-day ingest on the
  usage page; the control before enforcement). No timeline.
- **2026-11-04 to 05**: leizerbeam on #50925: Log Query has known
  over-reporting and its enforcement moves later than ingest's; nothing
  recorded in the soft launch is charged or enforced.
- **2026-11-06**: `smeubank` (Supabase) on #51817: the enforcement date is
  still being discussed, and the grace period will be long enough to react.
- **27 Oct to 27 Nov cycle**: about 1.32 GB ingested (average 43 MB a day,
  peak 66.5 MB on 4 November). Over the 1 GB line, by about a third.
- **2026-12-15**: Supabase merged the Studio side of a per-project **Log
  volume control** (supabase/supabase #53002 and #53869): *All* or *Errors
  Only*, saved through a new log-settings endpoint. Kemal's draft docs,
  supabase/supabase #54960, say *Errors Only* keeps Postgres errors and API
  gateway 4xx/5xx only (slow successful requests are not kept), that dropped
  events are not counted toward Logs Ingest, and that it arrives as a beta
  feature preview. The docs PR stays a draft until the backend filtering ships;
  that work has no public PR yet. Not offered in our dashboard's feature
  previews on 18 December. Nothing says yet whether it reaches the Free plan.
- **2026-12-18**: current cycle (27 Nov to 27 Dec) at about 746 MB after 22
  days, about 34 MB a day, so about 1.0 GB for the cycle: on the line. The
  usage page still says ingest billing starts "after the grace period ends in
  early 2027" and Log Query enforcement "will be announced at a future date".
  The Monday `supabase-logs-followup` task no longer exists on this PC.
- **2026-12-18, evening (UTC)**: **Log Volume Control is live as a feature
  preview, and it shows on our Free project.** Supabase merged the docs
  (#54960) at 20:11 UTC and the preview toggle (#55434) on 17 December. At
  21:15 to 21:20 UTC leizerbeam replied across #50925, the first reply
  [tagging us](https://github.com/supabase/supabase/discussions/50925#discussioncomment-20527336):
  the preview opened today, it starts with *Errors Only*, which removes most
  API gateway ingest, and finer controls come later. He also edited the
  announcement itself to list it. Nothing we posted prompted it: our last post
  was 22 October; this was their launch. The preview says it applies to the
  Postgres and Cloudflare (gateway) sources first. Still unanswered: whether
  it stays on Free after the preview and once enforcement starts.
- **2026-12-19, about 18:05 UTC**: on the owner's word, production switched to
  **Errors Only** (feature preview enabled, Project Settings → Logs, saved, and
  still selected after a reload). The 24 hours before: 22,572 gateway lines
  (22,522 of them under 400; only one 4xx) and 3,772 Postgres lines (3,758
  `LOG`, nearly all `pg_cron`; 14 `ERROR`, all *canceling statement due to
  user request*). Everything else together was about 650 lines. Checked within
  minutes: the per-minute `pg_cron` lines stopped; tagged probes showed a
  `RAISE WARNING` and a `RAISE LOG` dropped and an `ERROR` kept. Expected
  ingest: a few MB a day instead of about 30. `docs/OPERATIONS.md` → *Supabase
  log volume* now describes the setting and what it gives up.
- **Next**: a one-time task, `supabase-errors-only-reply` (21 December, the
  owner's PC), reads 20 December's ingest, drafts a short reply to
  leizerbeam with the percentage drop and the Free-plan question, and posts
  only after the owner says yes.

## Open items

- **Kemal's response on #51817** to our answers: the most direct line into the
  team building the setting. Watch for whether it reaches the Free plan, and
  when.
- **leizerbeam's answer on #50925**: whether the verbosity control reaches the
  Free plan, and before enforcement. If three weeks pass with nothing, a short,
  friendly follow-up in the same sub-thread, approved by the owner first.
- **Log volume control on Free.** On in production since 19 December. Still
  unknown: whether Free keeps it after the preview. The reply asking is due
  after 20 December's figure.
- ~~A person on the support ticket~~: answered 26 October, closed.
- **Read the 27 October to 27 November cycle** on the Usage page once it
  closes: the first full cycle with `fewer-requests` on. Per order it works
  (−35% on 22 October), but busier trading keeps the day at about 90 MB, so this
  is the number the 31 December decision turns on. The change itself no longer
  waits for it.
- **The counter's foreground re-reads.** Find out why the counter returns to the
  foreground so often and whether each return needs the full menu, shift and
  gates again. Investigate before changing anything: it is counter runtime, so
  any change is a gated change.
- **`cron.log_statement` off**: about 2% more. Production configuration and the
  owner's call, outside trading hours; the command is in `docs/OPERATIONS.md`.
- **Decide by 31 December 2026**: stay on Free if Supabase ships a gateway
  verbosity control on Free in time, or commits in writing to one; otherwise
  upgrade to Pro.

## How it is being followed

- A scheduled task, `supabase-logs-followup`, runs each Monday on the owner's
  PC, in the Claude desktop app, until 31 December 2026. It reads the ticket
  thread and both GitHub threads, including the replies nested under each
  comment (where leizerbeam's answer and ours are), reports what changed, and drafts a nudge when
  one is due. It never sends or posts; every message goes out only after the
  owner approves it. It lives outside this repository, so another machine or
  account does not have it; anyone resuming elsewhere checks the threads by hand.
- Posts go out as GitHub user `abdatta` and from iamrohandatta@gmail.com. Every
  post and email so far was approved by the owner before it went out.
