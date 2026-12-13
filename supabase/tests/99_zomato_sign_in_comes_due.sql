-- zomato-sign-in-is-renewed-before-it-ends (#88): the moment the last sign-in's
-- code was accepted, and who may read it.
--
-- The surface counts thirty days from it, so the questions are: is it the
-- latest *successful* sign-in and nothing else (not a later failed attempt, not
-- a daily renewal), is it the only thing v3 adds to v2, and is everyone but an
-- active owner still kept out.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.impersonate(p_sub uuid)
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_sub, 'role', 'authenticated')::text,
    true);
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.unimpersonate()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.signed_in_at(p_channel text)
returns timestamptz language sql as $$
  select last_signed_in_at from public.aggregator_credential_health_v3(p_channel)
$$;

\set OWNER '10000000-0000-4000-a000-000000000001'
\set FA_KAL '10000000-0000-4000-a000-000000000002'
\set STAFF_KAL '10000000-0000-4000-a000-000000000006'
\set BILLER_KAL '10000000-0000-4000-a000-00000000000a'

-- ---------------------------------------------------------------------------
-- 1. The shape: v2's columns plus the one date, and v2 left as it was.

select bag_eq(
  $$select returned.name::text
      from pg_proc p, unnest(p.proargnames, p.proargmodes) as returned(name, mode)
     where p.proname = 'aggregator_credential_health_v3' and returned.mode = 't'$$,
  $$values ('has_session'), ('session_expires_at'), ('has_login_identifier'),
           ('awaiting_code_since'), ('awaiting_code_expires_at'), ('awaiting_code_attempts'),
           ('login_stage'), ('login_stage_at'), ('last_signed_in_at')$$,
  'v3 returns v2''s columns plus the last sign-in, and nothing else'
);
select bag_eq(
  $$select returned.name::text
      from pg_proc p, unnest(p.proargnames, p.proargmodes) as returned(name, mode)
     where p.proname = 'aggregator_credential_health_v2' and returned.mode = 't'$$,
  $$values ('has_session'), ('session_expires_at'), ('has_login_identifier'),
           ('awaiting_code_since'), ('awaiting_code_expires_at'), ('awaiting_code_attempts'),
           ('login_stage'), ('login_stage_at')$$,
  'v2 keeps its shape for the builds that call it'
);

-- ---------------------------------------------------------------------------
-- 2. No sign-in yet reads as unknown, not as a failure.

delete from public.aggregator_auth_requests;
select public.save_aggregator_session('zomato', 'session-token-due', now() + interval '24 hours');

select pg_temp.impersonate(:'OWNER'::uuid);
select is(pg_temp.signed_in_at('zomato'), null, 'no sign-in on record reads as unknown');
select is(pg_temp.signed_in_at('swiggy'), null, 'and a channel with no row at all does too');
select pg_temp.unimpersonate();

-- ---------------------------------------------------------------------------
-- 3. The latest accepted code, and nothing after it that failed.

insert into public.aggregator_auth_requests (channel, requested_at, expires_at, closed_at, outcome)
values
  ('zomato', '2026-09-22 18:45:57+00', '2026-09-22 18:50:57+00', '2026-09-22 18:47:28+00', 'signed_in'),
  ('zomato', '2026-11-12 07:26:40+00', '2026-11-12 07:31:40+00', '2026-11-12 07:29:15+00', 'abandoned'),
  ('zomato', '2026-11-12 07:36:47+00', '2026-11-12 07:41:47+00', '2026-11-12 07:37:51+00', 'signed_in'),
  ('zomato', '2026-12-09 10:00:00+00', '2026-12-09 10:05:00+00', '2026-12-09 10:05:00+00', 'expired'),
  ('zomato', '2026-12-10 10:00:00+00', '2026-12-10 10:05:00+00', '2026-12-10 10:02:00+00', 'abandoned'),
  ('swiggy', '2026-12-01 09:00:00+00', '2026-12-01 09:05:00+00', '2026-12-01 09:01:00+00', 'signed_in');

select pg_temp.impersonate(:'OWNER'::uuid);
select is(
  pg_temp.signed_in_at('zomato'),
  '2026-11-12 07:37:51+00'::timestamptz,
  'the latest signed-in close, ignoring later expired and abandoned attempts'
);
select is(
  pg_temp.signed_in_at('swiggy'),
  '2026-12-01 09:01:00+00'::timestamptz,
  'each channel reads its own sign-ins only'
);
select pg_temp.unimpersonate();

-- A daily read renews the session, which rewrites session_saved_at. The date
-- must not move with it.
select public.save_aggregator_session('zomato', 'session-token-renewed', now() + interval '24 hours');

select pg_temp.impersonate(:'OWNER'::uuid);
select is(
  pg_temp.signed_in_at('zomato'),
  '2026-11-12 07:37:51+00'::timestamptz,
  'a renewal does not move the last sign-in'
);
select is(
  (select has_session from public.aggregator_credential_health_v3('zomato')),
  true,
  'v3 still answers everything v2 does'
);
select pg_temp.unimpersonate();

-- An open request (a sign-in under way) is not a sign-in.
insert into public.aggregator_auth_requests (channel, requested_at, expires_at)
values ('zomato', now(), now() + interval '5 minutes');

select pg_temp.impersonate(:'OWNER'::uuid);
select is(
  pg_temp.signed_in_at('zomato'),
  '2026-11-12 07:37:51+00'::timestamptz,
  'a code being waited for does not count as signed in'
);
select ok(
  (select awaiting_code_since from public.aggregator_credential_health_v3('zomato')) is not null,
  'and it is still reported as awaited'
);
select pg_temp.unimpersonate();

-- ---------------------------------------------------------------------------
-- 4. Everybody else is refused.

select pg_temp.impersonate(:'FA_KAL'::uuid);
select throws_ok(
  $$select * from public.aggregator_credential_health_v3('zomato')$$,
  null, null,
  'a franchise admin is refused the sign-in date'
);
select pg_temp.unimpersonate();

select pg_temp.impersonate(:'BILLER_KAL'::uuid);
select throws_ok(
  $$select * from public.aggregator_credential_health_v3('zomato')$$,
  null, null,
  'a biller is refused it'
);
select pg_temp.unimpersonate();

select pg_temp.impersonate(:'STAFF_KAL'::uuid);
select throws_ok(
  $$select * from public.aggregator_credential_health_v3('zomato')$$,
  null, null,
  'an employee is refused it'
);
select pg_temp.unimpersonate();

update public.profiles set is_active = false, deactivated_at = now() where id = :'OWNER';
select pg_temp.impersonate(:'OWNER'::uuid);
select throws_ok(
  $$select * from public.aggregator_credential_health_v3('zomato')$$,
  null, null,
  'a deactivated owner is refused it'
);
select pg_temp.unimpersonate();

select ok(
  not has_function_privilege('anon', 'public.aggregator_credential_health_v3(text)', 'EXECUTE'),
  'anon cannot call it at all'
);
select ok(
  not has_table_privilege('authenticated', 'public.aggregator_auth_requests', 'SELECT'),
  'and the mailbox it reads stays unreadable to every client'
);

select * from finish();
rollback;
