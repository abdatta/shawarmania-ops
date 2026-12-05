-- By staff follows the month (by-staff-follows-the-month). Its gate,
-- `staff-months`, is new and off.
--
-- Held here: `account_set_active_v2` records the break a reactivation ends and
-- no other; it leaves `profiles` exactly as `account_set_active` would; no
-- browser may call it; `account_breaks` is read exactly as the profile is (the
-- person, the owner, the person's own manager) and by nobody else; and no
-- client writes it.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

\set OWNER '10000000-0000-4000-a000-000000000001'
\set FA_KAL '10000000-0000-4000-a000-000000000002'
\set FA_KPA '10000000-0000-4000-a000-000000000003'
\set STAFF_KAL '10000000-0000-4000-a000-000000000006'
\set STAFF_KPA '10000000-0000-4000-a000-000000000007'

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

create function pg_temp.as_service()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.breaks(p_person uuid) returns bigint
language sql as $$ select count(*) from public.account_breaks where person_id = p_person $$;

-- ---------------------------------------------------------------------------
-- The gate, new and off.

select is(
  (select code || ':' || enabled::text || ':' || (retired_at is null)::text
     from public.change_gates where key = 'staff-months'),
  'SM:false:true',
  'the staff-months gate exists, off and live'
);

-- ---------------------------------------------------------------------------
-- Only a reactivation of an account switched off at a known moment records a
-- break.

select pg_temp.as_service();

select public.account_set_active_v2(:'STAFF_KAL', true);
select is(pg_temp.breaks(:'STAFF_KAL'), 0::bigint,
  'reactivating an active account records nothing');

select public.account_set_active_v2(:'STAFF_KAL', false);
select is(pg_temp.breaks(:'STAFF_KAL'), 0::bigint, 'deactivating records nothing');
select ok(
  (select not is_active and deactivated_at is not null from public.profiles where id = :'STAFF_KAL'),
  'deactivating stamps the moment, as v1 does'
);

-- A repeat deactivation keeps the first moment, as v1 does.
update public.profiles set deactivated_at = now() - interval '3 days' where id = :'STAFF_KAL';
select public.account_set_active_v2(:'STAFF_KAL', false);
select is(pg_temp.breaks(:'STAFF_KAL'), 0::bigint, 'a repeat deactivation records nothing');
select is(
  (select deactivated_at from public.profiles where id = :'STAFF_KAL'),
  now() - interval '3 days',
  'and keeps the moment it was first switched off'
);

select public.account_set_active_v2(:'STAFF_KAL', true);
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'reactivating records the break it ends');
select is(
  (select deactivated_at || '|' || reactivated_at
     from public.account_breaks where person_id = :'STAFF_KAL'),
  ((now() - interval '3 days') || '|' || now()),
  'from the moment it was switched off to the moment it was switched on'
);
select ok(
  (select is_active and deactivated_at is null from public.profiles where id = :'STAFF_KAL'),
  'and clears the moment from the profile, as v1 does'
);

select public.account_set_active_v2(:'STAFF_KAL', true);
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'reactivating again records no second break');

-- An account switched off before moments were recorded has no break to keep.
update public.profiles set is_active = false, deactivated_at = null where id = :'STAFF_KPA';
select public.account_set_active_v2(:'STAFF_KPA', true);
select is(pg_temp.breaks(:'STAFF_KPA'), 0::bigint,
  'reactivating an account with no deactivation moment records nothing');
select ok((select is_active from public.profiles where id = :'STAFF_KPA'), 'but still reactivates it');

-- ---------------------------------------------------------------------------
-- v1 is untouched and still writes no history, for the function a published
-- build reaches.

select public.account_set_active(:'STAFF_KAL', false);
select public.account_set_active(:'STAFF_KAL', true);
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'account_set_active records no break');

-- ---------------------------------------------------------------------------
-- No browser may call it.

select ok(
  not has_function_privilege('authenticated', 'public.account_set_active_v2(uuid,boolean)', 'execute'),
  'a signed-in browser cannot call account_set_active_v2'
);
select ok(
  not has_function_privilege('anon', 'public.account_set_active_v2(uuid,boolean)', 'execute'),
  'nor can an anonymous one'
);

-- ---------------------------------------------------------------------------
-- Isolation: read as the profile is read.

select pg_temp.impersonate(:'STAFF_KAL');
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'the person reads their own breaks');

select pg_temp.impersonate(:'OWNER');
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'the owner reads them');

select pg_temp.impersonate(:'FA_KAL');
select is(pg_temp.breaks(:'STAFF_KAL'), 1::bigint, 'the person''s own manager reads them');

select pg_temp.impersonate(:'FA_KPA');
select is(pg_temp.breaks(:'STAFF_KAL'), 0::bigint, 'a manager at another outlet reads none');

select pg_temp.impersonate(:'STAFF_KPA');
select is(pg_temp.breaks(:'STAFF_KAL'), 0::bigint, 'another employee reads none');

select pg_temp.as_service();
set local role anon;
select throws_ok(
  'select count(*) from public.account_breaks',
  '42501', null,
  'an anonymous caller is refused the table'
);

-- ---------------------------------------------------------------------------
-- No client writes it, not even the owner.

select pg_temp.impersonate(:'OWNER');
select throws_ok(
  format('insert into public.account_breaks (person_id, deactivated_at, reactivated_at) values (%L, now(), now())', :'STAFF_KPA'),
  '42501', null,
  'the owner cannot insert a break'
);
select throws_ok(
  'update public.account_breaks set reactivated_at = now()',
  '42501', null,
  'nor change one'
);
select throws_ok(
  'delete from public.account_breaks',
  '42501', null,
  'nor delete one'
);

select pg_temp.as_service();
select throws_ok(
  format('insert into public.account_breaks (person_id, deactivated_at, reactivated_at) values (%L, now(), now() - interval ''1 hour'')', :'STAFF_KPA'),
  '23514', null,
  'a break cannot end before it began'
);

select * from finish();
rollback;
