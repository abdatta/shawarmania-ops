-- by-staff-follows-the-month: the staff-months gate, off, and the history of
-- deactivation breaks a reactivation closes.
-- change-gate: staff-months
--
-- Everything here is new: the gate's row, off; a table no published build
-- selects; and `account_set_active_v2`, which only the account function this
-- change deploys calls. `account_set_active` is left exactly as it is for the
-- function a published build still reaches (design D6, version skew). No
-- existing row changes. The three Kalyani Cafe start dates are a reviewed data
-- repair after Promote, not part of this file (design D7).

insert into public.change_gates
  (key, code, kind, title, on_means, off_means, change_name, change_number)
values
  ('staff-months', 'SM', 'change', 'Staff by month',
   'By staff offers the people who were staff in the month on screen, its arrows follow the person and skip the months they were away, and days inside a deactivation break never read absent.',
   'By staff offers everybody with a live staff assignment whatever the month, its arrows move a month at a time, and a reactivation turns the break into ordinary days.',
   'by-staff-follows-the-month', null);

-- ---------------------------------------------------------------------------
-- 1. Closed breaks (design D6).
--
-- Only breaks that have ended: the current deactivation stays in
-- `profiles.deactivated_at`, where every reader already looks, so Deactivate,
-- both Remove paths and `account_stamp_deactivated` are untouched and nothing
-- needs a backfill. A break is history, so its key onto profiles does not
-- cascade (`09_outlet_and_staff_setup.sql` names the three that do).

create table public.account_breaks (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles (id),
  deactivated_at timestamptz not null,
  reactivated_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint account_breaks_closed check (reactivated_at >= deactivated_at)
);

create index account_breaks_person_idx on public.account_breaks (person_id);

comment on table public.account_breaks is
  'One row per deactivation that a reactivation ended: when sign-in was switched off and when it was switched on again, by the database clock. Written only by account_set_active_v2. Attendance treats a day whose arrival deadline falls inside one as not the person''s (by-staff-follows-the-month, design D1, D6).';

-- Person-scoped, and read exactly as the profile is: the person, the owner, and
-- whoever may see the person (`profiles_select`'s predicate on `person_id`).
-- No client writes it.
alter table public.account_breaks enable row level security;

revoke all privileges on public.account_breaks from authenticated, anon;
grant select on public.account_breaks to authenticated;
grant all on public.account_breaks to service_role;

create policy account_breaks_select on public.account_breaks
  for select to authenticated
  using (
    public.app_account_active()
    and public.app_device_ok()
    and (
      person_id = auth.uid()
      or (select public.app_is_owner())
      or public.app_may_see_person_v2(person_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 2. The reactivation that keeps the break (design D6).
--
-- `account_set_active` with one statement in front: reactivating an inactive
-- account whose deactivation moment is known first records the break it ends.
-- The row is locked while it is read, so two reactivations at once record one
-- break: the second waits, then finds the account active and records nothing.
-- Everything else is v1's update, word for word.

create function public.account_set_active_v2(p_profile_id uuid, p_is_active boolean)
returns void
language sql
set search_path = ''
as $$
  insert into public.account_breaks (person_id, deactivated_at, reactivated_at)
  select p.id, p.deactivated_at, greatest(now(), p.deactivated_at)
    from public.profiles p
   where p.id = p_profile_id
     and p_is_active
     and not p.is_active
     and p.deactivated_at is not null
     for update;

  update public.profiles p
     set is_active = p_is_active,
         deactivated_at = case
           when p_is_active then null
           when p.is_active then now()
           else p.deactivated_at
         end
   where p.id = p_profile_id
$$;

revoke execute on function public.account_set_active_v2(uuid, boolean) from public, anon, authenticated;
grant execute on function public.account_set_active_v2(uuid, boolean) to service_role;

comment on function public.account_set_active_v2(uuid, boolean) is
  'Service-only: account_set_active, and on reactivating an inactive account with a deactivation moment, first records the break it ends in account_breaks (by-staff-follows-the-month, design D6).';
