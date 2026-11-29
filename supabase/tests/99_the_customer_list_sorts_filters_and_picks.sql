-- the-customer-list-sorts-filters-and-picks (#86): the Customers list's reads.
--
-- What this file has to prove, and how each claim fails differently:
--
--   * the figures count the chosen business dates, and a void counts for
--     nothing; a range read from a timestamp would move a late-night bill;
--   * every narrowing keeps exactly whom it should, with Campaigns' "Last
--     ordered" semantics for Last visit; a filter on the wrong column passes
--     a test that only counts rows;
--   * every order is total, and a customer with no value comes last either
--     way; `nulls last` on one direction only would pass a descending test;
--   * an opened row's ranks, favourites and days come from settled bills, and
--     its day of only cancelled bills says so;
--   * a manager reads their own outlet and no other, and never campaign
--     history; an employee and a counter device read nothing; a customer the
--     outlet never served is not found.
--
-- The seed holds customers of its own at Kalyani, so assertions below either
-- search `zqx` (every name made here starts with it) or compare two of the
-- customers made here, never a bare count of the whole list.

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

create function pg_temp.as_server()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function pg_temp.owner() returns uuid language sql immutable as
$$ select '10000000-0000-4000-a000-000000000001'::uuid $$;
create function pg_temp.fa_kal() returns uuid language sql immutable as
$$ select '10000000-0000-4000-a000-000000000002'::uuid $$;
create function pg_temp.device_kal() returns uuid language sql immutable as
$$ select '10000000-0000-4000-a000-000000000004'::uuid $$;
create function pg_temp.employee_kal() returns uuid language sql immutable as
$$ select '10000000-0000-4000-a000-000000000006'::uuid $$;
create function pg_temp.kal() returns uuid language sql immutable as
$$ select '00000000-0000-4000-a000-000000000001'::uuid $$;
create function pg_temp.kpa() returns uuid language sql immutable as
$$ select '00000000-0000-4000-a000-000000000002'::uuid $$;
create function pg_temp.c(n integer) returns uuid language sql immutable as
$$ select ('c8600000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid $$;

-- The outlet's business date, read once while privileged.
select set_config(
  'test.today',
  public.app_business_date(
    now(), (select business_day_cutover from public.outlets where id = pg_temp.kal()))::text,
  true);

create function pg_temp.d(p_days_ago integer) returns date language sql stable as
$$ select current_setting('test.today')::date - p_days_ago $$;

-- A bill `p_days_ago` business dates back, paid at noon that day, with
-- `p_dishes` of one named dish on it.
create function pg_temp.bill(
  p_outlet uuid, p_customer uuid, p_days_ago integer, p_total bigint,
  p_void boolean default false, p_dish text default 'Zqx Wrap', p_dishes integer default 1)
returns void language plpgsql as $$
declare
  v_date date := pg_temp.d(p_days_ago);
  v_at timestamptz := (v_date + time '12:00') at time zone 'Asia/Kolkata';
  v_kal boolean := p_outlet = pg_temp.kal();
  v_bill uuid := gen_random_uuid();
begin
  insert into public.bills
    (id, outlet_id, business_date, biller_profile_id, counter_device_id, customer_id,
     subtotal_paise, discount_paise, total_paise, payment_method, status,
     voided_by, voided_at, void_reason, created_at, paid_at)
  values
    (v_bill, p_outlet, v_date,
     (case when v_kal then '10000000-0000-4000-a000-00000000000a'
           else '10000000-0000-4000-a000-00000000000b' end)::uuid,
     (case when v_kal then '10000000-0000-4000-a000-000000000004'
           else '10000000-0000-4000-a000-000000000005' end)::uuid,
     p_customer, p_total, 0, p_total, 'cash',
     (case when p_void then 'void' else 'settled' end)::public.bill_status,
     case when p_void then '10000000-0000-4000-a000-000000000002'::uuid end,
     case when p_void then v_at + interval '5 minutes' end,
     case when p_void then 'test' end,
     v_at, v_at);
  insert into public.bill_items
    (bill_id, item_name, unit_price_paise, quantity, line_total_paise, kind)
  values
    (v_bill, p_dish, p_total / p_dishes, p_dishes, p_total, 'item');
end;
$$;

-- A query with the defaults, and whatever `p_extra` overrides.
create function pg_temp.q(p_extra jsonb default '{}'::jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'range', jsonb_build_object('kind', 'last', 'days', 30),
    'sort', 'last_visit', 'descending', true,
    'lastVisit', jsonb_build_object('kind', 'any'),
    'spentAtLeastPaise', null,
    'visits', jsonb_build_object('kind', 'any'),
    'points', 'any', 'gold', 'any',
    'campaigns', jsonb_build_object('kind', 'any'),
    'search', 'zqx') || p_extra
$$;

-- The names a query lists, in order, at Kalyani.
create function pg_temp.names(p_query jsonb, p_outlet uuid default '00000000-0000-4000-a000-000000000001')
returns text language sql as $$
  select string_agg(coalesce(b.name, '?'), ', ' order by o.n)
    from public.customer_directory_browse(p_outlet, p_query, 0) with ordinality as o (
      id, phone, name, is_member, member_since, member_until, visits_in_range,
      spend_in_range_paise, visits_30d, spend_30d_paise, visits_all, spend_all_paise,
      points_balance, last_seen_at, first_seen_at, last_sent_at, total, n)
    join lateral (select o.name) b on true
$$;

-- ---------------------------------------------------------------------------
-- Fixtures, at Kalyani unless said.

insert into public.customers (id, phone, name, created_at, last_used_at) values
  (pg_temp.c(1), '+919000008601', 'Zqx Asha', now(), now()),
  (pg_temp.c(2), '+919000008602', 'Zqx Bela', now(), now()),
  (pg_temp.c(3), '+919000008603', 'Zqx Chitra', now(), now()),
  (pg_temp.c(4), '+919000008604', 'Zqx Dev', now(), now()),
  (pg_temp.c(5), '+919000008605', 'Zqx Gauri', now(), now()),
  (pg_temp.c(6), '+919000008606', 'Zqx Esha', now(), now());

-- Asha: five visits in the last week, ₹200 each, two wraps a time.
select pg_temp.bill(pg_temp.kal(), pg_temp.c(1), d, 20000, false, 'Zqx Wrap', 2)
  from unnest(array[1, 2, 3, 4, 6]) d;
-- Bela: twice six weeks back, ₹300 each, and once twenty days back, ₹500.
select pg_temp.bill(pg_temp.kal(), pg_temp.c(2), 40, 30000);
select pg_temp.bill(pg_temp.kal(), pg_temp.c(2), 45, 30000);
select pg_temp.bill(pg_temp.kal(), pg_temp.c(2), 20, 50000, false, 'Zqx Roll');
-- Chitra: once thirty-one days back, and a cancelled ₹9,000 bill yesterday.
select pg_temp.bill(pg_temp.kal(), pg_temp.c(3), 31, 50000);
select pg_temp.bill(pg_temp.kal(), pg_temp.c(3), 1, 900000, true, 'Zqx Ghost');
-- Dev: a regular at the other outlet, never served here.
select pg_temp.bill(pg_temp.kpa(), pg_temp.c(4), d, 10000) from unnest(array[1, 2, 3]) d;
-- Gauri: once three days back, and gold here.
select pg_temp.bill(pg_temp.kal(), pg_temp.c(5), 3, 20000);
-- Esha: once ten days back, ₹150.
select pg_temp.bill(pg_temp.kal(), pg_temp.c(6), 10, 15000);

update public.outlets set gold_enabled = true where id = pg_temp.kal();
insert into public.customer_memberships
  (customer_id, outlet_id, granted_by, granted_at, expires_at)
values
  (pg_temp.c(5), pg_temp.kal(), pg_temp.owner(), now() - interval '1 day',
   now() + interval '30 days');

-- ---------------------------------------------------------------------------
-- 1. The list, as the owner reads it.

select pg_temp.impersonate(pg_temp.owner());

select is(pg_temp.names(pg_temp.q()),
  'Zqx Asha, Zqx Gauri, Zqx Esha, Zqx Bela, Zqx Chitra',
  'everybody served here, most recently seen first; a cancelled bill is not a visit');
select is(
  (select total from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0) limit 1),
  5, 'the total is how many match, and the other outlet''s regular is not among them');

select results_eq(
  $$select visits_in_range, spend_in_range_paise, visits_all, spend_all_paise
      from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0)
     where id = pg_temp.c(2)$$,
  $$values (1, 50000::bigint, 3, 110000::bigint)$$,
  'the last thirty days count one of Bela''s visits, all time all three');
select results_eq(
  $$select visits_in_range, spend_in_range_paise
      from public.customer_directory_browse(
        pg_temp.kal(), pg_temp.q('{"range": {"kind": "all"}}'), 0)
     where id = pg_temp.c(2)$$,
  $$values (3, 110000::bigint)$$,
  'all time counts every settled bill');
select results_eq(
  format($$select visits_in_range, spend_in_range_paise
      from public.customer_directory_browse(
        pg_temp.kal(), pg_temp.q(jsonb_build_object('range', jsonb_build_object(
          'kind', 'between', 'from', %L, 'to', %L))), 0)
     where id = pg_temp.c(2)$$, pg_temp.d(46), pg_temp.d(39)),
  $$values (2, 60000::bigint)$$,
  'between two dates counts the bills on and between them');
select results_eq(
  $$select visits_in_range, spend_in_range_paise
      from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0)
     where id = pg_temp.c(3)$$,
  $$values (0, 0::bigint)$$,
  'a cancelled bill in the range is neither a visit nor spend');

-- Narrowings, with Campaigns' "Last ordered" semantics.
select is(pg_temp.names(pg_temp.q('{"lastVisit": {"kind": "within", "days": 7}}')),
  'Zqx Asha, Zqx Gauri', 'within seven days');
select is(pg_temp.names(pg_temp.q('{"lastVisit": {"kind": "not_within", "days": 30}}')),
  'Zqx Chitra', 'not within thirty days: the cancelled bill does not count as a visit');
select is(pg_temp.names(pg_temp.q(jsonb_build_object('lastVisit', jsonb_build_object(
    'kind', 'between', 'from', pg_temp.d(46), 'to', pg_temp.d(39), 'notSince', false)))),
  'Zqx Bela', 'bought between two dates');
select is(pg_temp.names(pg_temp.q(jsonb_build_object('lastVisit', jsonb_build_object(
    'kind', 'between', 'from', pg_temp.d(46), 'to', pg_temp.d(39), 'notSince', true)))),
  null, 'and not back since: Bela came back, so nobody');
select is(pg_temp.names(pg_temp.q('{"spentAtLeastPaise": 60000}')),
  'Zqx Asha', 'spent at least ₹600 over the range');
select is(pg_temp.names(pg_temp.q('{"visits": {"kind": "at_least", "count": 5}}')),
  'Zqx Asha', 'five visits or more over the range');
select is(pg_temp.names(pg_temp.q('{"visits": {"kind": "at_most", "count": 1}}')),
  'Zqx Gauri, Zqx Esha, Zqx Bela, Zqx Chitra', 'one visit or none over the range');
select is(pg_temp.names(pg_temp.q('{"gold": "gold"}')), 'Zqx Gauri', 'gold here');
select is(pg_temp.names(pg_temp.q('{"gold": "not_gold"}')),
  'Zqx Asha, Zqx Esha, Zqx Bela, Zqx Chitra', 'not gold here');
select is(pg_temp.names(pg_temp.q('{"search": "chitra"}')), 'Zqx Chitra',
  'a name fragment narrows the list');
select is(pg_temp.names(pg_temp.q('{"search": "8606"}')), 'Zqx Esha',
  'digits anywhere in the number narrow it');

-- Orders: total, and no value last either way.
select is(pg_temp.names(pg_temp.q('{"sort": "spent", "descending": true}')),
  'Zqx Asha, Zqx Bela, Zqx Gauri, Zqx Esha, Zqx Chitra', 'spent, highest first');
select is(pg_temp.names(pg_temp.q('{"sort": "spent", "descending": false}')),
  'Zqx Chitra, Zqx Esha, Zqx Gauri, Zqx Bela, Zqx Asha', 'spent, lowest first; nought is a value');
select is(pg_temp.names(pg_temp.q('{"sort": "average", "descending": false}')),
  'Zqx Esha, Zqx Asha, Zqx Gauri, Zqx Bela, Zqx Chitra',
  'average, lowest first, with Chitra (no bill in the range) last');
select is(pg_temp.names(pg_temp.q('{"sort": "average", "descending": true}')),
  'Zqx Bela, Zqx Asha, Zqx Gauri, Zqx Esha, Zqx Chitra',
  'average, highest first, with Chitra last again; ties by the most recent visit');
select is(pg_temp.names(pg_temp.q('{"sort": "gold_since", "descending": true, "gold": "gold"}')),
  'Zqx Gauri', 'gold since, among members');

select is(
  (select array_agg(i order by i) from public.customer_directory_browse_ids(pg_temp.kal(), pg_temp.q()) i),
  (select array_agg(i order by i) from unnest(array[
     pg_temp.c(1), pg_temp.c(2), pg_temp.c(3), pg_temp.c(5), pg_temp.c(6)]) i),
  'Select all reads everybody the query matches');

select throws_ok(
  $$select * from public.customer_directory_browse(pg_temp.kal(), pg_temp.q('{"colour": "red"}'), 0)$$,
  '22023', null, 'an unknown key is refused');
select throws_ok(
  format($$select * from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(jsonb_build_object(
      'range', jsonb_build_object('kind', 'between', 'from', %L, 'to', %L))), 0)$$,
    pg_temp.d(1), pg_temp.d(5)),
  '22023', null, 'a range that ends before it begins is refused');

-- ---------------------------------------------------------------------------
-- 2. An opened row.

select ok(
  (select rank_spent from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(1), '{"kind": "last", "days": 30}'))
  < (select rank_spent from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(6), '{"kind": "last", "days": 30}')),
  'who spent more ranks higher');
select is(
  (select rank_spent from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(3), '{"kind": "last", "days": 30}')),
  null, 'nobody is ranked without a settled bill in the range');
select ok(
  (select rank_of from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(1), '{"kind": "last", "days": 30}')) >= 4,
  'ranks are among every customer here with a bill in the range');
select is(
  (select favourites from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(1), '{"kind": "all"}')),
  '[{"name": "Zqx Wrap", "count": 10}]'::jsonb,
  'favourites count quantities over every settled bill');
select is(
  (select favourites from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(3), '{"kind": "all"}')),
  '[{"name": "Zqx Wrap", "count": 1}]'::jsonb,
  'a cancelled bill''s dishes are no favourite');
select is(
  (select bill_days from public.customer_directory_opened(
     pg_temp.kal(), pg_temp.c(3), '{"kind": "all"}')),
  jsonb_build_array(
    jsonb_build_object('date', pg_temp.d(31), 'bills', 1, 'paise', 50000, 'allCancelled', false),
    jsonb_build_object('date', pg_temp.d(1), 'bills', 1, 'paise', 0, 'allCancelled', true)),
  'every billed day, oldest first, the cancelled one marked and paying nothing');
select results_eq(
  $$select granted_via, editable from public.customer_directory_opened(
      pg_temp.kal(), pg_temp.c(5), '{"kind": "all"}')$$,
  $$values ('management'::text, true)$$,
  'how gold was given, and the owner may rename');
select throws_ok(
  $$select * from public.customer_directory_opened(pg_temp.kal(), pg_temp.c(4), '{"kind": "all"}')$$,
  'P0002', null, 'a customer this outlet never served is not found');

-- ---------------------------------------------------------------------------
-- 3. Who may read.

select pg_temp.impersonate(pg_temp.fa_kal());
select is(pg_temp.names(pg_temp.q()),
  'Zqx Asha, Zqx Gauri, Zqx Esha, Zqx Bela, Zqx Chitra', 'a manager reads their own outlet');
select is(
  (select count(*)::integer from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0)
    where last_sent_at is not null),
  0, 'and no campaign history');
select throws_ok(
  $$select * from public.customer_directory_browse(
      pg_temp.kal(), pg_temp.q('{"campaigns": {"kind": "never"}}'), 0)$$,
  '42501', null, 'a manager may not narrow by campaign history');
select throws_ok(
  $$select * from public.customer_directory_browse_ids(pg_temp.kal(), pg_temp.q())$$,
  '42501', null, 'nor pick an audience');
select throws_ok(
  $$select * from public.customer_directory_browse(pg_temp.kpa(), pg_temp.q(), 0)$$,
  '42501', null, 'nor read an outlet they do not manage');

select pg_temp.impersonate(pg_temp.employee_kal());
select throws_ok(
  $$select * from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0)$$,
  '42501', null, 'an employee reads nothing');

select pg_temp.impersonate(pg_temp.device_kal());
select throws_ok(
  $$select * from public.customer_directory_browse(pg_temp.kal(), pg_temp.q(), 0)$$,
  '42501', null, 'a counter device reads nothing');
select throws_ok(
  $$select * from public.customer_directory_opened(pg_temp.kal(), pg_temp.c(1), '{"kind": "all"}')$$,
  '42501', null, 'nor any customer''s opened row');

select pg_temp.as_server();
select is(
  (select count(*)::integer from information_schema.routine_privileges
    where routine_schema = 'public'
      and routine_name in ('customer_directory_browse_set', 'customer_directory_range')
      and grantee in ('anon', 'authenticated', 'PUBLIC')),
  0, 'the helpers under the reads are no client''s');

select * from finish();
rollback;
