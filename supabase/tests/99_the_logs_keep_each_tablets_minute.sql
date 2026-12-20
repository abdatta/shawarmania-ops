-- the-logs-keep-each-tablets-minute: the line log_tablet_minute raises for the
-- logs, and when it raises nothing.
--
-- The questions: off says nothing; a shut shop says nothing; on, it raises one
-- TM001 error beginning `tablet-minute:` that names each tablet's last report,
-- marks a silent one, leaves out a removed or day-old one, and stays within
-- 2,000 characters; no signed-in or anonymous caller can run it; and both jobs
-- are scheduled.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

-- Runs the function and gives back what it raised: '<sqlstate> <message>', or
-- 'quiet' when it returned without raising.
create function pg_temp.minute_line()
returns text language plpgsql as $$
begin
  perform public.log_tablet_minute();
  return 'quiet';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;

-- Each test starts from a known set of reports: none.
delete from public.device_health;

-- A minute ago, the Kalyani counter; 40 seconds ago, the Kanchrapara counter
-- with two gates booted on.
insert into public.device_health
  (device_id, outlet_id, build, booted_gates, window_seconds, requests, failed, slowest_ms, reported_at)
values
  ('10000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001',
   'c1f19c32', '{}', 60, 42, 0, 812, now() - interval '60 seconds'),
  ('10000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000002',
   'c1f19c32', '{probe,tablet-minute-log}', 60, 18, 1, 301, now() - interval '40 seconds');

-- ---------------------------------------------------------------------------
-- Off.

select is(pg_temp.minute_line(), 'quiet', 'off, nothing is raised');

select public.change_gate_force('tablet-minute-log', true, 'pgTAP');

-- ---------------------------------------------------------------------------
-- On, trading.

select matches(pg_temp.minute_line(), '^TM001 tablet-minute: ',
  'on, one TM001 error beginning tablet-minute:');

select matches(pg_temp.minute_line(),
  '/Kalyani counter tablet c1f19c32 42 req 0 failed slowest 812 ms 60 s ago',
  'it names a tablet with no gates on by its build alone, with its counts and age');

select matches(pg_temp.minute_line(),
  '/Kanchrapara counter tablet c1f19c32·PB-TM 18 req 1 failed slowest 301 ms 40 s ago',
  'it names the gates a tablet booted with by their codes, as its build code does');

select matches(pg_temp.minute_line(), ' \| ',
  'tablets are separated by a bar');

-- A report 25 minutes old reads silent.
update public.device_health
   set reported_at = now() - interval '25 minutes'
 where device_id = '10000000-0000-4000-a000-000000000004';

select matches(pg_temp.minute_line(),
  '/Kalyani counter tablet c1f19c32 42 req 0 failed slowest 812 ms silent 25 min',
  'a tablet that stopped reporting is named as silent');

update public.device_health
   set reported_at = now() - interval '2 hours 10 minutes'
 where device_id = '10000000-0000-4000-a000-000000000004';

select matches(pg_temp.minute_line(), 'silent 2 h 10 min',
  'a long silence reads in hours and minutes');

-- Older than twelve hours: not named.
update public.device_health
   set reported_at = now() - interval '13 hours'
 where device_id = '10000000-0000-4000-a000-000000000004';

select unalike(pg_temp.minute_line(), '%Kalyani counter tablet%',
  'a report older than twelve hours is left out');

-- A removed tablet with a fresh report: not named.
insert into public.device_health
  (device_id, outlet_id, build, booted_gates, window_seconds, requests, failed, slowest_ms, reported_at)
values
  ('10000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000001',
   'c1f19c32', '{}', 60, 5, 0, 100, now() - interval '10 seconds');

select unalike(pg_temp.minute_line(), '%Kalyani old tablet%',
  'a removed tablet is left out, however fresh its report');

-- ---------------------------------------------------------------------------
-- The shop shut: nothing fresh among the tablets still in service.

update public.device_health
   set reported_at = now() - interval '16 minutes'
 where device_id = '10000000-0000-4000-a000-000000000005';

select is(pg_temp.minute_line(), 'quiet',
  'no tablet in service reported in fifteen minutes, so nothing is raised');

-- ---------------------------------------------------------------------------
-- The cap: outlet names long enough to make the line run past 2,000
-- characters, and it is cut at exactly 2,000. (Labels stop at 120.)

update public.device_health
   set reported_at = now() - interval '5 seconds'
 where device_id in ('10000000-0000-4000-a000-000000000004',
                     '10000000-0000-4000-a000-000000000005');
update public.outlets
   set name = repeat('Long outlet name ', 80) || code
 where id in ('00000000-0000-4000-a000-000000000001',
              '00000000-0000-4000-a000-000000000002');

select is(length(pg_temp.minute_line()), 2000 + length('TM001 '),
  'a line that would run longer is cut at 2,000 characters');

-- ---------------------------------------------------------------------------
-- Who may run it, and the jobs.

select ok(not has_function_privilege('anon', 'public.log_tablet_minute()', 'execute'),
  'anon cannot run it');
select ok(not has_function_privilege('authenticated', 'public.log_tablet_minute()', 'execute'),
  'a signed-in caller cannot run it');

select is(
  (select schedule from cron.job where jobname = 'tablet-minute-log'),
  '* * * * *', 'the line job runs every minute');
select is(
  (select command from cron.job where jobname = 'tablet-minute-log'),
  'select public.log_tablet_minute()', 'the line job runs the function');
select is(
  (select schedule from cron.job where jobname = 'tablet-minute-log-keeps-an-hour'),
  '7 * * * *', 'its history is trimmed hourly');
select matches(
  (select command from cron.job where jobname = 'tablet-minute-log-keeps-an-hour'),
  'interval ''1 hour''', 'to one hour');

select * from finish();
rollback;
