-- the-logs-keep-each-tablets-minute: one log line a minute naming each
-- tablet's last health report, behind the ops gate tablet-minute-log, off.
-- change-gate: tablet-minute-log
--
-- Production keeps Errors Only logs since 19 December 2026, which drops every
-- successful gateway line and every Postgres line below ERROR. Those lines were
-- the only look-back over what each tablet did; device_health keeps one row per
-- tablet, overwritten each minute. This puts a day's look-back back in the
-- logs, and nothing in the database (design D1-D5):
--
--   * a job of its own raises the line, because an ERROR aborts whatever raises
--     it: from the tablet's report or a trigger it would fail the report (D1);
--   * the line is an ERROR, SQLSTATE TM001, beginning `tablet-minute:`, because
--     Errors Only drops WARNING and LOG (D2);
--   * the gate is read here, by app_change_gate, and nothing in the app reads
--     it (D4);
--   * this job's run history is kept one hour, not the week every other job
--     keeps, since each failed run's record carries the line (D5).
--
-- Adds only: a gate row, a function no build calls, two new job names.

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('tablet-minute-log', 'TM', 'ops', 'Tablet minute in the logs',
   'Once a minute the database writes one log line, kept by Errors Only, naming each tablet''s last report: build, requests, failures, slowest request and age.',
   'The database writes no tablet line, and tablet health is seen only live on the Change gates page, as today.',
   'the-logs-keep-each-tablets-minute', null);

-- ---------------------------------------------------------------------------
-- The line (D2, D3). Ends in an exception on purpose whenever it has something
-- to say; returns quietly while the gate is off or the tablets are.

create function public.log_tablet_minute()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line text;
begin
  if not public.app_change_gate('tablet-minute-log') then
    return;
  end if;

  -- The shop is shut and the tablets are off: say nothing.
  if not exists (
    select 1
      from public.device_health h
      join public.counter_devices d on d.id = h.device_id
     where d.removed_at is null
       and h.reported_at > now() - interval '15 minutes'
  ) then
    return;
  end if;

  select string_agg(t.entry, ' | ' order by t.outlet_name, t.label)
    into v_line
    from (
      select
        o.name as outlet_name,
        d.label,
        o.name || '/' || d.label || ' ' || h.build
          || coalesce(
               '·' || (select string_agg(g.code, '-' order by g.created_at, g.key)
                         from public.change_gates g
                        where g.key = any (h.booted_gates)),
               '')
          || ' ' || h.requests || ' req ' || h.failed || ' failed slowest '
          || h.slowest_ms || ' ms '
          || case
               when a.s < 120 then a.s || ' s ago'
               when a.s < 3600 then 'silent ' || (a.s / 60) || ' min'
               else 'silent ' || (a.s / 3600) || ' h ' || (a.s % 3600 / 60) || ' min'
             end as entry
        from public.device_health h
        join public.counter_devices d on d.id = h.device_id
        join public.outlets o on o.id = h.outlet_id
        cross join lateral (
          select greatest(0, floor(extract(epoch from now() - h.reported_at)))::bigint as s
        ) a
       where d.removed_at is null
         and h.reported_at > now() - interval '12 hours'
    ) t;

  raise exception using
    message = left('tablet-minute: ' || v_line, 2000),
    errcode = 'TM001';
end;
$$;

comment on function public.log_tablet_minute() is
  'Raises one deliberate ERROR (SQLSTATE TM001, message beginning tablet-minute:) naming each tablet''s last health report, so Errors Only logs keep it. Run each minute by pg_cron job tablet-minute-log while the ops gate tablet-minute-log is on. Not a fault. the-logs-keep-each-tablets-minute.';

revoke execute on function public.log_tablet_minute() from public, anon, authenticated;
-- The server's own key only, so the authenticated browser suite can run what
-- the job runs; it raises and returns nothing either way.
grant execute on function public.log_tablet_minute() to service_role;

-- ---------------------------------------------------------------------------
-- The jobs. Each run of the first ends failed, by design.

select cron.schedule(
  'tablet-minute-log',
  '* * * * *',
  'select public.log_tablet_minute()');

-- Minute 7 of every hour: this job's run records older than an hour go (D5).
select cron.schedule(
  'tablet-minute-log-keeps-an-hour',
  '7 * * * *',
  $$delete from cron.job_run_details
     where jobid in (select jobid from cron.job where jobname = 'tablet-minute-log')
       and end_time < now() - interval '1 hour'$$);
