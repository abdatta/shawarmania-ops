-- Global customer identity: one phone is one customer for the whole business,
-- and that is the ONLY thing it is.
--
-- The interesting assertions here are the negative ones. A global table in a
-- multi-tenant schema is a standing invitation to a leak, so this file spends
-- most of its length proving what a Franchise Admin, a Biller and a counter
-- device CANNOT do: list the directory, match a prefix, select the table
-- directly, or turn a customer id they legitimately hold into another outlet's
-- bills.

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

-- The seeded cast, by the names the rest of the suite uses.
--   ...0001 owner (Super Admin)      ...0002 fa_kalyani
--   ...0004 device_kalyani           ...0006 employee_kalyani
--   ...000a biller_kalyani           ...000b biller_kanchrapara

-- ---------------------------------------------------------------------------
-- 1. Normalization. THE SAME TABLE OF CASES as src/lib/phone.test.ts, because
-- the client and the database are two implementations of one rule and a
-- disagreement between them is a customer split in two.

select is(public.normalize_indian_phone('9876543210'), '+919876543210',
  'bare ten digits');
select is(public.normalize_indian_phone('98765 43210'), '+919876543210',
  'the way it is read out loud');
select is(public.normalize_indian_phone('98765-43210'), '+919876543210',
  'hyphenated');
select is(public.normalize_indian_phone('919876543210'), '+919876543210',
  'country code, no plus');
select is(public.normalize_indian_phone('+919876543210'), '+919876543210',
  'already canonical');
select is(public.normalize_indian_phone('+91-98765-43210'), '+919876543210',
  'plus, country code and separators');
select is(public.normalize_indian_phone('+91 (98765) 43210'), '+919876543210',
  'brackets');
select is(public.normalize_indian_phone('  9876543210  '), '+919876543210',
  'surrounding whitespace');
select is(public.normalize_indian_phone('98765.43210'), '+919876543210',
  'dots');
select is(public.normalize_indian_phone('+91' || chr(160) || '9876543210'), '+919876543210',
  'a non-breaking space from a paste');

select is(public.normalize_indian_phone(null), null, 'null');
select is(public.normalize_indian_phone(''), null, 'nothing typed');
select is(public.normalize_indian_phone('98765'), null, 'half a number');
select is(public.normalize_indian_phone('987654321'), null, 'nine digits');
select is(public.normalize_indian_phone('98765432101'), null, 'eleven digits');
select is(public.normalize_indian_phone('1234567890'), null, 'does not start 6-9');
select is(public.normalize_indian_phone('5876543210'), null, 'landline-shaped');
select is(public.normalize_indian_phone('09876543210'), null,
  'a leading zero trunk prefix, deliberately refused');
select is(public.normalize_indian_phone('+449876543210'), null, 'another country');
select is(public.normalize_indian_phone('+91987654321a'), null, 'a letter');
select is(public.normalize_indian_phone('abcdefghij'), null, 'not a number at all');

-- ---------------------------------------------------------------------------
-- 2. The column is the identity, and the database enforces it rather than
-- trusting whoever wrote the insert.

select throws_ok($q$
  insert into public.customers (phone) values ('9876543210')
$q$, '23514', null, 'a non-canonical phone is refused by the check constraint');

select throws_ok($q$
  insert into public.customers (phone) values (null)
$q$, '23502', null, 'a customer without a phone has no identity and is refused');

select throws_ok($q$
  insert into public.customers (phone, name) values ('+919000000009', '   ')
$q$, '23514', null, 'a whitespace-only name is not a name');

select throws_ok($q$
  insert into public.customers (id, phone) values
    (gen_random_uuid(), '+919000000001')
$q$, '23505', null, 'one phone cannot become two customers');

-- The old shape is gone, not merely unused: an outlet column would make this
-- table outlet-scoped again in the eyes of every catalog-driven sweep.
select hasnt_column('public', 'customers', 'outlet_id',
  'customers no longer belongs to an outlet');
select hasnt_column('public', 'customers', 'bill_count',
  'no cached bill count to leak one outlet''s activity to another');
select hasnt_column('public', 'customers', 'total_spend_paise',
  'no cached spend, for the same reason');

-- The merge in this change's migration is the only statement in the schema that
-- has ever had to lift `bills_append_only`, and it puts it straight back. This
-- is the assertion that says so out loud: a migration that disabled it and
-- forgot would otherwise leave settled bills editable, and every other test in
-- this repo would keep passing.
select is(
  (select tgenabled::text from pg_trigger
    where tgrelid = 'public.bills'::regclass and tgname = 'bills_append_only'),
  'O',
  'bills are append-only again after the customer merge lifted the trigger');

-- ---------------------------------------------------------------------------
-- 3. The seeded customer really is one identity across two outlets. If this
-- fails, every isolation assertion below is testing nothing.

select is(
  (select count(distinct b.outlet_id) from public.bills b
    where b.customer_id = '80000000-0000-4000-a000-000000000001'),
  2::bigint,
  'one seeded customer has bills at BOTH outlets — the case this change exists for');

-- ---------------------------------------------------------------------------
-- 4. Nobody reads the table. Not the manager, not the biller, not the device,
-- not the employee — and not the owner either, whose access is section 7's
-- separate function rather than a grant.

create function pg_temp.direct_select_refused(p_sub uuid)
returns boolean language plpgsql as $$
declare n bigint;
begin
  perform pg_temp.impersonate(p_sub);
  execute 'select count(*) from public.customers' into n;
  execute 'reset role';
  return false;  -- reaching here at all means the read succeeded
exception when insufficient_privilege then
  execute 'reset role';
  return true;
end;
$$;

select ok(pg_temp.direct_select_refused('10000000-0000-4000-a000-000000000002'),
  'fa_kalyani hand-crafting a direct SELECT is refused the customer table');
select ok(pg_temp.direct_select_refused('10000000-0000-4000-a000-00000000000a'),
  'biller_kalyani is refused the customer table');
select ok(pg_temp.direct_select_refused('10000000-0000-4000-a000-000000000004'),
  'device_kalyani is refused the customer table');
select ok(pg_temp.direct_select_refused('10000000-0000-4000-a000-000000000006'),
  'employee_kalyani is refused the customer table');
select ok(pg_temp.direct_select_refused('10000000-0000-4000-a000-000000000001'),
  'even the owner has no table grant — the directory is a function, not a table');

-- ---------------------------------------------------------------------------
-- 5. The billing path: exact, complete, and three columns wide.

select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);

select is(
  (select count(*) from public.customer_lookup_by_phone('98765 43210')),
  0::bigint,
  'a complete phone nobody has used returns nothing rather than an error');

select is(
  (select c.name from public.customer_lookup_by_phone('9000000001') c),
  'Test Customer (Synthetic)',
  'a returning customer is found from the phone typed without a country code');

select is(
  (select c.id from public.customer_lookup_by_phone('+91-90000-00001') c),
  '80000000-0000-4000-a000-000000000001'::uuid,
  'and from every other way of writing the same number');

-- The whole disclosure is the return type. No outlet, no bill, no spend, no
-- visit count, no timestamp — checked against the catalog so that adding a
-- column to the function fails here rather than in a code review nobody ran.
select is(
  (select string_agg(p.proargnames[i], ',' order by i)
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace,
          generate_subscripts(p.proargnames, 1) i
    where n.nspname = 'public' and p.proname = 'customer_lookup_by_phone'
      and p.proargmodes[i] = 't'),
  'id,phone,name,is_member,points_balance,gold_eligible',
  -- Widened by exactly one column in a-gold-member-is-a-label (#57), with its
  -- cost stated in the spec: gold-or-not, and never when, by whom, or why.
  -- Then by two in a-regular-earns-points-and-gold (#62), each for the
  -- caller's own outlet only: the points balance there, and a yes or no for
  -- gold eligibility there — never the spend behind it.
  'the lookup returns exactly id, phone, name, gold-or-not, the balance here and eligible-or-not');

select throws_ok($q$
  select * from public.customer_lookup_by_phone('98765')
$q$, '22023', null, 'an incomplete number is refused rather than matched loosely');

select throws_ok($q$
  select * from public.customer_lookup_by_phone('9876%')
$q$, '22023', null, 'a wildcard is not a phone number');

select throws_ok($q$
  select * from public.customer_lookup_by_phone('')
$q$, '22023', null, 'and neither is nothing at all');

-- There is no listing function to call. The strongest form of "cannot
-- enumerate" is that the verb does not exist.
--
-- **The management path was added on 2026-09-26, and it earns its place the
-- same way** (`a-gold-member-is-a-label`, #57). Its search and lists ARE a
-- browse path — deliberately, and only for the owner and for a Franchise Admin
-- over the customers their own outlets have served. Every one of them takes its
-- scope from `app_customer_directory_outlets()`, which derives it from the
-- caller's assignments and refuses anybody else: no counter, device or Biller
-- reaches any of them, which section 8 below and 59_a_gold_member_is_a_label
-- prove by hand-crafted call. The internal pieces that take a scope as an
-- argument are revoked from every client role. The owner's old unpaged
-- `customer_directory()` is gone.
--
-- **Two verbs were added to this list on 2026-09-20 and each had to earn it**
-- (`the-server-links-the-sale-to-the-customer`). Adding a third without the
-- same argument is how a directory becomes browsable one reasonable-looking
-- commit at a time.
--
--   `customer_resolve_for_sale` is not a search: it takes one complete phone
--   already written on the sale being recorded, and it is revoked from every
--   client role, so nothing a session can call reaches it.
--
--   `customer_suggest_at_outlet` IS a prefix match, which this file otherwise
--   forbids outright — admitted only because it cannot reach the directory.
--   It is scoped to the customers the CALLER'S OWN OUTLET has served, derived
--   from their live shift and never from an argument, and it returns one row
--   or none. The objection to a prefix search was never the tablet behind the
--   counter; it was that `customers` is business-wide, so a prefix over the
--   table reads one franchise's customers from another's till. An outlet scope
--   removes exactly that and leaves people this counter already served.
select is(
  (select count(*) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname ~ 'customer'
      and p.proname not in ('customer_lookup_by_phone', 'customer_create_or_get',
                            'customer_lookup_exceeded',
                            'record_customer_lookup', 'app_may_look_up_customer',
                            'customer_resolve_for_sale', 'customer_suggest_at_outlet',
                            -- a-gold-member-is-a-label (#57): membership and the
                            -- scoped management path, argued above.
                            'customer_tier_at', 'customer_is_member',
                            'customer_memberships_guard',
                            'orders_snapshot_customer_tier', 'bills_snapshot_customer_tier',
                            'app_customer_directory_outlets', 'customer_directory_reach',
                            'customer_directory_activity', 'customer_directory_may_edit',
                            'customer_directory_require_editable',
                            'customer_directory_card', 'customer_rename',
                            'customer_membership_grant', 'customer_membership_revoke',
                            -- a-regular-earns-points-and-gold (#62): the points
                            -- ledger and its readers, gold per outlet, and the
                            -- counter's grant — each one customer at one outlet,
                            -- none a list. The management path's scope is now
                            -- one outlet, authorised by
                            -- `customer_directory_require_outlet`.
                            'customer_points_write', 'customer_points_balance',
                            'customer_points_for_till', 'customer_gold_spell_at',
                            'customer_gold_eligible', 'customer_gold_grant_at_counter',
                            'customer_directory_require_outlet', 'customer_directory_spell',
                            'customer_directory_require_reach',
                            -- the-customer-list-sorts-filters-and-picks (#86): the
                            -- same management path as one list the owner sorts and
                            -- filters, an opened row's ranks, dishes and days, and
                            -- Select all. One outlet, authorised by
                            -- `customer_directory_require_outlet` and reached
                            -- through `customer_directory_reach`, never from a
                            -- billing context; campaign history and Select all
                            -- are the owner's. The two helpers under them are
                            -- revoked from every client role.
                            'customer_directory_range', 'customer_directory_browse_set',
                            'customer_directory_browse', 'customer_directory_browse_ids',
                            'customer_directory_opened')),
  0::bigint,
  'no customer search, list, count or prefix function exists beyond those argued for');

-- And the one prefix verb that does exist refuses anybody who is not standing
-- at a counter. A Franchise Admin has every outlet-scoped read this product
-- gives them and still cannot ask it, because it is keyed on a live counter
-- shift rather than on a role.
select pg_temp.impersonate('10000000-0000-4000-a000-000000000002');
select throws_ok($q$
  select * from public.customer_suggest_at_outlet('9000')
$q$, '42501', null, 'the outlet-scoped prefix refuses a caller with no live counter shift');

reset role;

-- ---------------------------------------------------------------------------
-- 6. Create-or-get: creates once, and never rewrites what it finds.

select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);

select is(
  (select c.phone from public.customer_create_or_get('98765 43210', 'Brand New') c),
  '+919876543210',
  'a phone nobody has used creates one global customer');

select is(
  (select count(*) from public.customer_lookup_by_phone('9876543210')),
  1::bigint,
  'and exactly one');

-- The same phone reached from the other outlet's counter. One row, one id:
-- this is the whole point of the change, asserted rather than assumed.
select pg_temp.impersonate('10000000-0000-4000-a000-00000000000b'::uuid);

select is(
  (select c.id from public.customer_create_or_get('+91 98765 43210', 'Someone Else') c),
  (select c.id from public.customer_lookup_by_phone('9876543210') c),
  'the other outlet''s biller reaches the SAME customer, not a second one');

select is(
  (select c.name from public.customer_lookup_by_phone('9876543210') c),
  'Brand New',
  'and a differing form name does NOT overwrite the saved profile');

-- Second use of an existing phone is still one row.
select is(
  (select count(*) from public.customer_create_or_get('9876543210')),
  1::bigint,
  'reusing a phone returns the existing customer rather than creating another');

select throws_ok($q$
  select * from public.customer_create_or_get('98765', 'Half A Number')
$q$, '22023', null, 'an incomplete phone creates nothing');

reset role;

select is(
  (select count(*) from public.customers where phone = '+919876543210'),
  1::bigint,
  'after all of that, the database owner still sees exactly one such row');

-- ---------------------------------------------------------------------------
-- 7. Who may ask at all.

select pg_temp.impersonate('10000000-0000-4000-a000-000000000002'::uuid);
select throws_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, '42501', null, 'a Franchise Admin has no billing lookup');

select pg_temp.impersonate('10000000-0000-4000-a000-000000000006'::uuid);
select throws_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, '42501', null, 'nor does an Employee');

select throws_ok($q$
  select * from public.customer_create_or_get('9000000003', 'Invented')
$q$, '42501', null, 'and an Employee cannot create a customer either');

-- A removed tablet keeps a valid session until its token expires. Removal is
-- what makes that immediate, and the lookup must honour it.
select pg_temp.impersonate('10000000-0000-4000-a000-000000000009'::uuid);
select throws_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, '42501', null, 'a removed tablet is refused the moment it is removed');

reset role;

-- ---------------------------------------------------------------------------
-- 7a. The shift, not the job title.
--
-- **Tightened by counter-devices-and-offline.** This function was written before
-- shifts existed, so it admitted an active tablet or anybody holding a live
-- `biller` assignment — which was exactly the set that could ring a bill at the
-- time. An assignment is a standing fact: true at 3am, true on a day off, true
-- from a phone at home. A live shift is the fact the directory actually exists
-- to serve, and it ends by itself at the cutover.
--
-- The seed opens one shift on each tablet, held by that outlet's Biller, so both
-- principals below start eligible and are watched losing it.

select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);
select lives_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, 'the Biller holding the counter looks a customer up from their own device');

reset role;
select is(
  public.end_counter_shift(
    '10000000-0000-4000-a000-00000000000a',
    '90000000-0000-4000-a000-000000000001'),
  'ok',
  'they hand the counter over');

-- The assignment is untouched. Only the shift ended.
select is(
  (select count(*) from public.assignments
    where person_id = '10000000-0000-4000-a000-00000000000a'
      and role = 'biller' and ended_on is null),
  1::bigint,
  'and still hold the Biller assignment they were hired under');

select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);
select throws_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, '42501', null,
  'but the lookup is gone with the shift, because the job title was never the reason');

select pg_temp.impersonate('10000000-0000-4000-a000-000000000004'::uuid);
select throws_ok($q$
  select * from public.customer_lookup_by_phone('9000000001')
$q$, '42501', null, 'and the tablet is a screen in an empty shop until somebody opens it again');

select throws_ok($q$
  select * from public.customer_create_or_get('9000000004', 'Invented')
$q$, '42501', null, 'the create-or-get path closes with it, through the same check');

reset role;

-- ---------------------------------------------------------------------------
-- 8. The management path is a separate door with a separate lock.
--
-- The owner reads anybody. A Franchise Admin reads only a customer their own
-- outlets have served — the rest of the directory answers as nobody. A counter
-- role has no key at all. (59_a_gold_member_is_a_label goes much further.)

select pg_temp.impersonate('10000000-0000-4000-a000-000000000001'::uuid);

-- Since a-regular-earns-points-and-gold (#62) every read names one outlet, and
-- the owner too reads only the customers that outlet has served.
select is(
  (select count(*) from public.customer_directory_card(
     '00000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-000000000001')),
  1::bigint,
  'the owner reads a customer the outlet has served');

reset role;

select pg_temp.impersonate('10000000-0000-4000-a000-000000000002'::uuid);
select is(
  (select count(*) from public.customer_directory_card(
     '00000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-000000000002')),
  0::bigint,
  'a Franchise Admin cannot read a customer their outlet has never served');

select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);
select throws_ok($q$ select * from public.customer_directory_browse(
    '00000000-0000-4000-a000-000000000001', '{"range":{"kind":"all"},"sort":"last_visit","descending":true,"lastVisit":{"kind":"any"},"spentAtLeastPaise":null,"visits":{"kind":"any"},"points":"any","gold":"any","campaigns":{"kind":"any"},"search":""}'::jsonb, 0) $q$,
  '42501', null, 'a Biller calling the management path is refused');

select pg_temp.impersonate('10000000-0000-4000-a000-000000000004'::uuid);
select throws_ok($q$ select * from public.customer_directory_browse(
    '00000000-0000-4000-a000-000000000001', '{"range":{"kind":"all"},"sort":"last_visit","descending":true,"lastVisit":{"kind":"any"},"spentAtLeastPaise":null,"visits":{"kind":"any"},"points":"any","gold":"any","campaigns":{"kind":"any"},"search":""}'::jsonb || '{"search":"9000"}'::jsonb, 0) $q$,
  '42501', null, 'a counter device calling the management path is refused');

reset role;

-- ---------------------------------------------------------------------------
-- 9. THE ONE THAT MATTERS. Holding a global customer id must widen nothing.
--
-- The Kalyani manager can legitimately learn this customer's id — it is on a
-- bill they are entitled to read. The question is what else that id opens, and
-- the answer has to be nothing.

select pg_temp.impersonate('10000000-0000-4000-a000-000000000002'::uuid);

select is(
  (select count(*) from public.bills
    where customer_id = '80000000-0000-4000-a000-000000000001'),
  1::bigint,
  'fa_kalyani reads only the Kalyani bill of a customer who has two');

select is(
  (select count(*) from public.bills
    where customer_id = '80000000-0000-4000-a000-000000000001'
      and outlet_id = '00000000-0000-4000-a000-000000000002'),
  0::bigint,
  'naming the other outlet explicitly returns nothing, not even a count');

select is(
  (select count(*) from public.bill_items bi
     join public.bills b on b.id = bi.bill_id
    where b.customer_id = '80000000-0000-4000-a000-000000000001'
      and b.outlet_id = '00000000-0000-4000-a000-000000000002'),
  0::bigint,
  'and the line items of that bill are just as unreachable');

reset role;

-- The device at Kanchrapara, same question from the other side.
select pg_temp.impersonate('10000000-0000-4000-a000-000000000005'::uuid);

select is(
  (select count(*) from public.bills
    where customer_id = '80000000-0000-4000-a000-000000000001'
      and outlet_id = '00000000-0000-4000-a000-000000000001'),
  0::bigint,
  'the Kanchrapara device cannot read the Kalyani bill of the customer it shares');

reset role;

-- ---------------------------------------------------------------------------
-- 10. The rate bound exists and is spent by asking, not by matching.

-- The counter itself is internal: a caller that could ask "am I near the
-- limit?" could also measure the limit, and a caller that could WRITE to it
-- could exhaust somebody else's budget. Both are refused outright.
select pg_temp.impersonate('10000000-0000-4000-a000-00000000000a'::uuid);

select throws_ok($q$
  select public.customer_lookup_exceeded('10000000-0000-4000-a000-00000000000a')
$q$, '42501', null, 'a billing session cannot interrogate the rate counter');

select throws_ok($q$
  select public.record_customer_lookup('10000000-0000-4000-a000-000000000004')
$q$, '42501', null, 'nor spend another caller''s budget for them');

reset role;

-- Asked as the database owner, which is the only principal that may.
select ok(
  not public.customer_lookup_exceeded('10000000-0000-4000-a000-00000000000a'),
  'a counter that has asked a handful of times is nowhere near the bound');

-- Simulated pressure rather than 120 real calls: the question is whether the
-- guard reads the window, and a loop of real lookups would test the loop.
select ok(
  public.customer_lookup_exceeded('10000000-0000-4000-a000-00000000000a',
                                  interval '15 minutes', 1, 2000),
  'a caller past its per-caller allowance is refused');

select ok(
  public.customer_lookup_exceeded('10000000-0000-4000-a000-00000000000a',
                                  interval '15 minutes', 120, 1),
  'and the endpoint has a global ceiling of its own');

-- An attempt was recorded for every lookup above, and it says who asked and
-- when — never what was asked.
select ok(
  (select count(*) from public.customer_lookup_attempts
    where caller_id = '10000000-0000-4000-a000-00000000000a') >= 1,
  'lookups are counted against the caller who made them');

select * from finish();
rollback;
