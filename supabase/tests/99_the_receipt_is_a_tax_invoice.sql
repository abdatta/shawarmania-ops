-- the-receipt-is-a-tax-invoice (#87): the GST registration, the split and the
-- two readers.
--
-- What this file has to prove, and how each claim fails differently:
--
--   * the split adds back to the total for every total, with the odd paisa on
--     SGST; a float, or rounding twice, fails the ₹1 and ₹570 cases;
--   * the registration in force is chosen by the bill's business date, not by
--     when the row was written; a timestamp comparison passes a single-row test;
--   * a registration is never edited, by anyone;
--   * v2 is v1's payload exactly, plus tax_invoice, and v1 is untouched;
--   * the gate off answers null everywhere; a cancelled bill has no split;
--   * a franchise admin reads their own outlet's registration and split and
--     not another's; an employee and a counter device read none.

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

-- A bill on a given business date, paid at noon that day, for one total.
create function pg_temp.bill(
  p_outlet uuid, p_date date, p_total bigint, p_void boolean default false)
returns uuid language plpgsql as $$
declare
  v_at timestamptz := (p_date + time '12:00') at time zone 'Asia/Kolkata';
  v_kal boolean := p_outlet = pg_temp.kal();
  v_bill uuid := gen_random_uuid();
begin
  insert into public.bills
    (id, outlet_id, business_date, biller_profile_id, counter_device_id,
     subtotal_paise, discount_paise, total_paise, payment_method, status,
     voided_by, voided_at, void_reason, created_at, paid_at)
  values
    (v_bill, p_outlet, p_date,
     (case when v_kal then '10000000-0000-4000-a000-00000000000a'
           else '10000000-0000-4000-a000-00000000000b' end)::uuid,
     (case when v_kal then '10000000-0000-4000-a000-000000000004'
           else '10000000-0000-4000-a000-000000000005' end)::uuid,
     p_total, 0, p_total, 'cash',
     (case when p_void then 'void' else 'settled' end)::public.bill_status,
     case when p_void then '10000000-0000-4000-a000-000000000002'::uuid end,
     case when p_void then v_at + interval '5 minutes' end,
     case when p_void then 'test' end,
     v_at, v_at);
  insert into public.bill_items
    (bill_id, item_name, unit_price_paise, quantity, line_total_paise, kind)
  values
    (v_bill, 'Zqx Wrap', p_total, 1, p_total, 'item');
  return v_bill;
end;
$$;

create function pg_temp.token_of(p_bill uuid) returns text language sql as
  $$ select token from public.bill_public_links where bill_id = p_bill $$;

-- ---------------------------------------------------------------------------
-- 1. The split (D1), against the cases src/domain/gst-split-cases.json holds.

select results_eq(
  $$ select taxable_paise, cgst_paise, sgst_paise, tax_paise
       from gst_included_split(57000, 500) $$,
  $$ values (54286::bigint, 1357::bigint, 1357::bigint, 2714::bigint) $$,
  '₹570 at 5% is ₹542.86 + ₹13.57 + ₹13.57');

select results_eq(
  $$ select taxable_paise, cgst_paise, sgst_paise, tax_paise
       from gst_included_split(13900, 500) $$,
  $$ values (13238::bigint, 331::bigint, 331::bigint, 662::bigint) $$,
  '₹139 at 5% is ₹132.38 + ₹3.31 + ₹3.31');

select results_eq(
  $$ select taxable_paise, cgst_paise, sgst_paise, tax_paise
       from gst_included_split(100, 500) $$,
  $$ values (95::bigint, 2::bigint, 3::bigint, 5::bigint) $$,
  'a ₹1 giveaway at 5% is ₹0.95 + ₹0.02 + ₹0.03: the odd paisa is SGST''s');

select results_eq(
  $$ select taxable_paise, cgst_paise, sgst_paise, tax_paise
       from gst_included_split(0, 500) $$,
  $$ values (0::bigint, 0::bigint, 0::bigint, 0::bigint) $$,
  'nothing carries no tax');

select results_eq(
  $$ select taxable_paise, cgst_paise, sgst_paise, tax_paise
       from gst_included_split(105, 500) $$,
  $$ values (100::bigint, 2::bigint, 3::bigint, 5::bigint) $$,
  '₹1.05 at 5% is exactly ₹1 + 5 paise');

select is(
  (select count(*)::int
     from generate_series(0, 200000, 7) t(total),
          lateral gst_included_split(t.total, 500) s
    where s.taxable_paise + s.cgst_paise + s.sgst_paise <> t.total
       or s.sgst_paise - s.cgst_paise not in (0, 1)
       or s.cgst_paise < 0),
  0,
  'for every total up to ₹2,000 the parts add back exactly, and SGST is CGST or one paisa more');

-- ---------------------------------------------------------------------------
-- 2. The registration (D2).

insert into public.outlet_gst_registrations
  (outlet_id, gstin, legal_name, address, state_name, sac, rate_bp, effective_from)
values
  (pg_temp.kal(), '19ABAFD3896L1ZV', 'De & Datta LLP',
   'A-10/399, Kalyani, Nadia, West Bengal 741235', 'West Bengal', '996331', 500,
   date '2026-12-01'),
  (pg_temp.kal(), '19ABAFD3896L1ZV', 'De & Datta LLP',
   'A-10/399, Kalyani, Nadia, West Bengal 741235', 'West Bengal', '996331', 1200,
   date '2027-04-01');

select throws_ok(
  $$ update public.outlet_gst_registrations set rate_bp = 1800 $$,
  'P0001', null,
  'a registration is never edited, even by the service role');

select throws_ok(
  $$ delete from public.outlet_gst_registrations $$,
  'P0001', null,
  'a registration is never deleted, even by the service role');

select throws_ok(
  $$ insert into public.outlet_gst_registrations
       (outlet_id, gstin, legal_name, address, state_name, sac, rate_bp, effective_from)
     values (pg_temp.kal(), 'not-a-gstin', 'X', 'Y', 'Z', '996331', 500, date '2027-06-01') $$,
  '23514', null,
  'a malformed GSTIN is refused');

select throws_ok(
  $$ insert into public.outlet_gst_registrations
       (outlet_id, gstin, legal_name, address, state_name, sac, rate_bp, effective_from)
     values (pg_temp.kal(), '19ABAFD3896L1ZV', 'X', 'Y', 'Z', '996331', 501, date '2027-06-01') $$,
  '23514', null,
  'an odd rate is refused: CGST and SGST must be whole basis points');

-- ---------------------------------------------------------------------------
-- 3. One bill's tax invoice, and the gate (D3, D6).

create temp table t as
select pg_temp.bill(pg_temp.kal(), date '2026-12-05', 57000) as december,
       pg_temp.bill(pg_temp.kal(), date '2026-11-30', 57000) as before_registration,
       pg_temp.bill(pg_temp.kal(), date '2027-04-01', 57000) as april,
       pg_temp.bill(pg_temp.kal(), date '2026-12-05', 57000, true) as cancelled,
       pg_temp.bill(pg_temp.kpa(), date '2026-12-05', 57000) as unregistered;
grant select on t to authenticated;

update public.change_gates set enabled = false where key = 'tax-invoice';

select is(bill_tax_invoice((select december from t)), null,
  'with the gate off, a registered bill has no tax invoice');

update public.change_gates set enabled = true where key = 'tax-invoice';

select is(
  bill_tax_invoice((select december from t)),
  jsonb_build_object(
    'gstin', '19ABAFD3896L1ZV',
    'legal_name', 'De & Datta LLP',
    'address', 'A-10/399, Kalyani, Nadia, West Bengal 741235',
    'state_name', 'West Bengal',
    'state_code', '19',
    'sac', '996331',
    'rate_bp', 500,
    'cgst_rate_bp', 250,
    'sgst_rate_bp', 250,
    'split', jsonb_build_object(
      'taxable_paise', 54286, 'cgst_paise', 1357, 'sgst_paise', 1357, 'tax_paise', 2714)),
  'with the gate on, a December bill states the December registration and its split');

select is(bill_tax_invoice((select before_registration from t)), null,
  'a bill dated before the registration has no tax invoice');

select is(
  (bill_tax_invoice((select april from t)) ->> 'rate_bp')::int, 1200,
  'a bill dated on the later registration''s first day takes its rate');

select is(
  (bill_tax_invoice((select april from t)) -> 'split' ->> 'tax_paise')::int, 57000 - 50893,
  'and its split at that rate');

select is(bill_tax_invoice((select unregistered from t)), null,
  'an outlet with no registration has no tax invoice');

select is(bill_tax_invoice((select cancelled from t)) -> 'split', 'null'::jsonb,
  'a cancelled bill keeps its registration and has no split');

select is(bill_tax_invoice((select cancelled from t)) ->> 'gstin', '19ABAFD3896L1ZV',
  'a cancelled bill still names the GSTIN');

select is(bill_tax_invoice(gen_random_uuid()), null, 'an unknown bill has none');

-- ---------------------------------------------------------------------------
-- 4. The receipt (D4): v1 untouched, v2 = v1 + tax_invoice.

select is(
  bill_public_receipt_v2(pg_temp.token_of((select december from t))) - 'tax_invoice',
  bill_public_receipt(pg_temp.token_of((select december from t))),
  'v2 is v1''s payload exactly, apart from tax_invoice');

select ok(
  not (bill_public_receipt(pg_temp.token_of((select december from t))) ? 'tax_invoice'),
  'v1 still carries no tax_invoice');

select is(
  bill_public_receipt_v2(pg_temp.token_of((select december from t))) -> 'tax_invoice' -> 'split' ->> 'taxable_paise',
  '54286',
  'v2 carries the December bill''s split');

select is(
  bill_public_receipt_v2(pg_temp.token_of((select unregistered from t))) -> 'tax_invoice',
  'null'::jsonb,
  'v2 carries a null tax_invoice for an unregistered outlet''s bill');

select is(bill_public_receipt_v2('no-such-token'), null, 'an unknown token is refused, as v1 refuses it');

update public.change_gates set enabled = false where key = 'tax-invoice';

select is(
  bill_public_receipt_v2(pg_temp.token_of((select december from t))) -> 'tax_invoice',
  'null'::jsonb,
  'with the gate off, v2 carries no tax invoice');

update public.change_gates set enabled = true where key = 'tax-invoice';

select ok(
  not has_function_privilege('authenticated', 'bill_public_receipt_v2(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'bill_public_receipt_v2(text, text, text)', 'execute'),
  'v2 is the service role''s alone, like v1');

select ok(
  not has_table_privilege('authenticated', 'public.outlet_gst_registrations', 'INSERT')
  and not has_table_privilege('authenticated', 'public.outlet_gst_registrations', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.outlet_gst_registrations', 'DELETE')
  and not has_table_privilege('anon', 'public.outlet_gst_registrations', 'SELECT'),
  'no client can write a registration, and anon cannot read one');

-- ---------------------------------------------------------------------------
-- 5. Isolation: a franchise admin reads their own outlet only.

insert into public.outlet_gst_registrations
  (outlet_id, gstin, legal_name, address, state_name, sac, rate_bp, effective_from)
values
  (pg_temp.kpa(), '19ZZZZZ0000Z1ZZ', 'Kanchrapara Franchise LLP', 'Kanchrapara',
   'West Bengal', '996331', 500, date '2027-01-01');

select pg_temp.impersonate(pg_temp.fa_kal());

select is(
  (select count(*)::int from public.outlet_gst_registrations where outlet_id = pg_temp.kal()), 2,
  'a franchise admin reads their own outlet''s registrations');

select is(
  (select count(*)::int from public.outlet_gst_registrations where outlet_id = pg_temp.kpa()), 0,
  'and not another outlet''s, by hand-crafted request');

select is(
  bill_tax_invoice((select december from t)) -> 'split' ->> 'tax_paise', '2714',
  'a franchise admin reads their own bill''s split');

select is(
  bill_tax_invoice((select unregistered from t)), null,
  'and nothing for another outlet''s bill, even once that outlet is registered');

select throws_ok(
  $$ insert into public.outlet_gst_registrations
       (outlet_id, gstin, legal_name, address, state_name, sac, rate_bp, effective_from)
     values (pg_temp.kal(), '19ABAFD3896L1ZV', 'X', 'Y', 'Z', '996331', 500, date '2027-08-01') $$,
  '42501', null,
  'a franchise admin cannot write a registration');

select pg_temp.impersonate(pg_temp.employee_kal());

select is(
  (select count(*)::int from public.outlet_gst_registrations), 0,
  'an employee reads no registration');

select is(bill_tax_invoice((select december from t)), null,
  'and no bill''s tax invoice');

select pg_temp.impersonate(pg_temp.device_kal());

select is(
  (select count(*)::int from public.outlet_gst_registrations), 0,
  'a counter device reads no registration');

select pg_temp.as_server();

select * from finish();
rollback;
