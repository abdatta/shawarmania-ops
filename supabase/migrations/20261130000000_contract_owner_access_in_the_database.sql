-- retire-owner-access-in-the-database, 3.1: the contract half of
-- `owner-access-in-the-database`. Every build since `7d60c505` (first live in
-- Deploy 43997193183, 17 November, 07:12 IST) never offers owner access in Add
-- person or Edit, and its `admin-accounts` function refuses every owner change
-- without asking the gate. Every registered device runs a build that contains
-- it: on 30 November, Cafe Laptop, Conti Kitchen and Shawarma Kitchen on
-- `1a1dd572`, after thirteen services on it (17 to 29 November). Team is the
-- owner's and managers' screen, whose phones reload the app before this is
-- promoted.
-- release: contract owner-access-in-the-database
--
-- One reader of the key in the database, in production and on a fresh reset
-- alike on 30 November: `mark_account_as_left_v2`, which refused to mark an
-- owner as left only while the gate was on. It keeps that branch for good, so
-- an owner is never left from the app, and is rewritten here before the row is
-- retired, since a retired row reads off. Its `deactivate-then-leave` guard is
-- left to that gate's own contract, the next migration. Nothing else only the
-- off path used is left to drop. The row is retired.

create or replace function public.mark_account_as_left_v2(
  p_actor_id uuid,
  p_profile_id uuid,
  p_expected_fingerprint text
)
returns table (
  profile_id uuid,
  state_fingerprint text,
  left_on date
)
language plpgsql
set search_path = ''
set timezone = 'Asia/Kolkata'
as $$
declare
  v_current_fingerprint text;
  v_is_active boolean;
  v_deactivated_at timestamptz;
  v_left_on date;
begin
  if not public.app_change_gate('deactivate-then-leave') then
    raise exception 'deactivate-then-leave is off' using errcode = 'P0001';
  end if;

  select p.is_active, p.deactivated_at
    into v_is_active, v_deactivated_at
    from public.profiles p
   where p.id = p_profile_id
     for update;
  if not found then
    raise exception 'no such profile: %', p_profile_id using errcode = 'no_data_found';
  end if;
  perform 1 from public.assignments a
   where a.person_id = p_profile_id and a.ended_on is null
   order by a.id for update;

  v_current_fingerprint := public.account_state_fingerprint(p_profile_id);
  if v_current_fingerprint is distinct from p_expected_fingerprint then
    raise exception 'stale account state' using errcode = 'P0001';
  end if;

  if not public.account_actor_may_replace_set(p_actor_id, p_profile_id, '[]'::jsonb) then
    raise exception 'forbidden departure' using errcode = 'insufficient_privilege';
  end if;

  -- The order is a rule of the database, not of the page.
  if v_is_active then
    raise exception 'deactivate first' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.assignments a
     where a.person_id = p_profile_id
       and a.ended_on is null
       and a.role = 'super_admin'
  ) then
    raise exception 'owner access is changed in the database' using errcode = 'insufficient_privilege';
  end if;

  -- Dated by the deactivation's Kolkata day, not by the clean-up; Kolkata today
  -- only where it was never recorded (timezone is Asia/Kolkata here).
  v_left_on := coalesce(v_deactivated_at::date, current_date);

  update public.assignments a
     set ended_on = greatest(v_left_on, a.started_on)
   where a.person_id = p_profile_id and a.ended_on is null;
  update public.profiles p
     set phone = null,
         deactivated_at = coalesce(p.deactivated_at, now())
   where p.id = p_profile_id;

  return query
  select p_profile_id,
         public.account_state_fingerprint(p_profile_id),
         v_left_on;
end;
$$;

revoke execute on function public.mark_account_as_left_v2(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.mark_account_as_left_v2(uuid, uuid, text)
  to service_role;

comment on function public.mark_account_as_left_v2(uuid, uuid, text) is
  'Service-only departure of a deactivated account while deactivate-then-leave is on: ends every live assignment on the Kolkata day of the recorded deactivation (never before its own start) and clears the phone, atomically. Refuses an active account, and always an owner.';

update public.change_gates
   set retired_at = now(), enabled = false
 where key = 'owner-access-in-the-database';
