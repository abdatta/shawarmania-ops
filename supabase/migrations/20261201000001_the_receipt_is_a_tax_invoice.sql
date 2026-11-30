-- the-receipt-is-a-tax-invoice (#87): an outlet's GST registration, the split of
-- the GST a bill's total includes, and the readers the receipt and the manager's
-- bill detail ask. See the change folder's design.md, D1-D8.
--
-- Nothing here is called by a published build: the live Worker calls
-- bill_public_receipt, which is untouched, and the readers below answer null
-- while the tax-invoice gate is off.

-- ---------------------------------------------------------------------------
-- 1. The registration (D2). Effective-dated, per outlet, never edited: a new
-- rate, address or GSTIN is a new row from a new date, so a receipt opened a
-- year from now still states the terms it was issued under.

create table public.outlet_gst_registrations (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id),
  gstin text not null
    constraint outlet_gst_registrations_gstin_shape check (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  legal_name text not null
    constraint outlet_gst_registrations_legal_name_present check (length(btrim(legal_name)) between 1 and 120),
  address text not null
    constraint outlet_gst_registrations_address_present check (length(btrim(address)) between 1 and 200),
  state_name text not null
    constraint outlet_gst_registrations_state_present check (length(btrim(state_name)) between 1 and 60),
  sac text not null
    constraint outlet_gst_registrations_sac_shape check (sac ~ '^[0-9]{6}$'),
  -- Basis points, and even, so the CGST and SGST rates are whole basis points.
  rate_bp integer not null
    constraint outlet_gst_registrations_rate_range check (rate_bp > 0 and rate_bp <= 2800 and rate_bp % 2 = 0),
  -- A business date, compared with bills.business_date, never a timestamp.
  effective_from date not null,
  created_at timestamptz not null default now(),
  constraint outlet_gst_registrations_one_per_day unique (outlet_id, effective_from)
);

comment on table public.outlet_gst_registrations is
  'An outlet''s GST registration from a business date (#87). Append-only: a change '
  'is a new row from a new date. Written by the service role only.';

create trigger outlet_gst_registrations_append_only
  before update or delete on public.outlet_gst_registrations
  for each row execute function public.reject_mutation();

alter table public.outlet_gst_registrations enable row level security;

-- Read by exactly whom bills_select admits for an outlet's history: the owner
-- and the outlet's franchise admin. No write policy at all.
create policy outlet_gst_registrations_select on public.outlet_gst_registrations
  for select to authenticated
  using (
    public.app_device_ok()
    and public.app_account_active()
    and ((select public.app_is_owner())
         or outlet_id in (select public.app_outlets_for('franchise_admin'))));

revoke all on public.outlet_gst_registrations from public, anon, authenticated;
grant select on public.outlet_gst_registrations to authenticated;
grant all on public.outlet_gst_registrations to service_role;

-- ---------------------------------------------------------------------------
-- 2. The split (D1). Integer paise in and out; one division, in numeric,
-- rounded once (half away from zero). The three parts add back to the total by
-- construction, and the odd paisa is SGST's.

create function public.gst_included_split(p_total_paise bigint, p_rate_bp integer)
returns table (taxable_paise bigint, cgst_paise bigint, sgst_paise bigint, tax_paise bigint)
language sql
immutable
strict
set search_path = ''
as $$
  with t as (
    select round(p_total_paise::numeric * 10000 / (10000 + p_rate_bp))::bigint as taxable
  )
  select t.taxable,
         (p_total_paise - t.taxable) / 2,
         (p_total_paise - t.taxable) - (p_total_paise - t.taxable) / 2,
         p_total_paise - t.taxable
    from t
$$;

comment on function public.gst_included_split(bigint, integer) is
  'The GST a GST-inclusive total carries, at a rate in basis points (#87 D1): '
  'taxable = round(total x 10000 / (10000 + rate)), CGST = floor(tax / 2), SGST the rest.';

revoke execute on function public.gst_included_split(bigint, integer) from public, anon;
grant execute on function public.gst_included_split(bigint, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. One bill's tax invoice (D3), for the receipt and the bill detail alike.
-- Invoker on purpose: from the app, the bill and the registration are read
-- through their own policies, so another outlet's bill id answers null; from
-- inside bill_public_receipt_v2, a definer, it reads the token's bill.

create function public.bill_tax_invoice(p_bill_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_bill record;
  v_reg record;
  v_split record;
begin
  if not public.app_change_gate('tax-invoice') then
    return null;
  end if;

  select b.outlet_id, b.business_date, b.status, b.total_paise
    into v_bill
    from public.bills b
   where b.id = p_bill_id;
  if not found then
    return null;
  end if;

  select r.gstin, r.legal_name, r.address, r.state_name, r.sac, r.rate_bp
    into v_reg
    from public.outlet_gst_registrations r
   where r.outlet_id = v_bill.outlet_id
     and r.effective_from <= v_bill.business_date
   order by r.effective_from desc
   limit 1;
  if not found then
    return null;
  end if;

  select s.taxable_paise, s.cgst_paise, s.sgst_paise, s.tax_paise
    into v_split
    from public.gst_included_split(v_bill.total_paise, v_reg.rate_bp) s;

  return jsonb_build_object(
    'gstin', v_reg.gstin,
    'legal_name', v_reg.legal_name,
    'address', v_reg.address,
    'state_name', v_reg.state_name,
    -- The GSTIN's own first two digits, so the two can never disagree.
    'state_code', left(v_reg.gstin, 2),
    'sac', v_reg.sac,
    'rate_bp', v_reg.rate_bp,
    'cgst_rate_bp', v_reg.rate_bp / 2,
    'sgst_rate_bp', v_reg.rate_bp / 2,
    -- A cancelled bill charged nothing, and so no tax (D5).
    'split', case
      when v_bill.status = 'void' then null
      else jsonb_build_object(
        'taxable_paise', v_split.taxable_paise,
        'cgst_paise', v_split.cgst_paise,
        'sgst_paise', v_split.sgst_paise,
        'tax_paise', v_split.tax_paise)
    end);
end;
$$;

comment on function public.bill_tax_invoice(uuid) is
  'The tax invoice one bill carries, or null while tax-invoice is off, for a bill '
  'the caller cannot read, or with no GST registration in force on its business '
  'date (#87 D3). split is null for a cancelled bill.';

revoke execute on function public.bill_tax_invoice(uuid) from public, anon;
grant execute on function public.bill_tax_invoice(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. The receipt with its tax invoice (D4). bill_public_receipt is called by
-- the live Worker and is not replaced: v2 calls it, so the refusals, the view
-- log and every existing field stay in one place, and adds tax_invoice.

create function public.bill_public_receipt_v2(
  p_token text,
  p_client_address text default null,
  p_user_agent text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt jsonb;
  v_bill_id uuid;
begin
  v_receipt := public.bill_public_receipt(p_token, p_client_address, p_user_agent);
  if v_receipt is null then
    return null;
  end if;

  select l.bill_id into v_bill_id
    from public.bill_public_links l
   where l.token = p_token
     and l.revoked_at is null;

  return v_receipt || jsonb_build_object('tax_invoice', public.bill_tax_invoice(v_bill_id));
end;
$$;

comment on function public.bill_public_receipt_v2(text, text, text) is
  'bill_public_receipt''s payload plus tax_invoice (#87 D4), or null for every '
  'refusal alike. service_role only.';

revoke all on function public.bill_public_receipt_v2(text, text, text) from public, anon, authenticated;
grant execute on function public.bill_public_receipt_v2(text, text, text) to service_role;
