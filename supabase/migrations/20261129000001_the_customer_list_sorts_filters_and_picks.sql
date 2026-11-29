-- the-customer-list-sorts-filters-and-picks (#86): the reads behind the
-- Customers list the owner sorts, filters and picks from (design D12).
--
-- Three new functions for the page, and two private helpers under them. None
-- of the six directory functions #57 and #62 added is touched, so a build
-- published before this one, and this one with its gate off, call exactly what
-- they called. Nothing here writes, and nothing is stored on the customer: every
-- figure, order, rank and favourite is derived when it is read.
--
-- Authority and scope are the directory's own: the owner at any outlet, a
-- Franchise Admin at the outlets they manage (`customer_directory_require_outlet`),
-- and only the customers that outlet has served or holds gold for
-- (`customer_directory_reach`). Campaign history is the owner's alone (#85), so a
-- campaign narrowing from anybody else is refused, and `last_sent_at` reads null
-- for them.

-- ── Private helpers ────────────────────────────────────────────────────────

-- The business dates a range covers, both ends included; nulls for all time.
-- `last` counts that many business dates back from the outlet's today, today
-- included, as the card's thirty days always have.
create function public.customer_directory_range(p_outlet uuid, p_range jsonb)
returns table (range_from date, range_to date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_kind text;
  v_days bigint;
  v_from date;
  v_to date;
  v_date_shape constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
begin
  select public.app_business_date(now(), o.business_day_cutover) into v_today
    from public.outlets o where o.id = p_outlet;
  if not found then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  if p_range is null or jsonb_typeof(p_range) <> 'object' then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  v_kind := p_range ->> 'kind';
  if v_kind = 'all' then
    if exists (select 1 from jsonb_object_keys(p_range) as k (key) where k.key <> 'kind') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    return query select null::date, null::date;
  elsif v_kind = 'last' then
    if exists (select 1 from jsonb_object_keys(p_range) as k (key) where k.key not in ('kind', 'days')) then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_days := public.marketing_audience_whole(p_range -> 'days', 3650);
    if v_days < 1 then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    return query select v_today - (v_days::integer - 1), v_today;
  elsif v_kind = 'between' then
    if exists (select 1 from jsonb_object_keys(p_range) as k (key) where k.key not in ('kind', 'from', 'to'))
       or jsonb_typeof(p_range -> 'from') is distinct from 'string'
       or jsonb_typeof(p_range -> 'to') is distinct from 'string'
       or (p_range ->> 'from') !~ v_date_shape
       or (p_range ->> 'to') !~ v_date_shape then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    begin
      v_from := (p_range ->> 'from')::date;
      v_to := (p_range ->> 'to')::date;
    exception when invalid_datetime_format or datetime_field_overflow then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end;
    if v_from > v_to then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    return query select v_from, v_to;
  else
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
end;
$$;

-- Every customer the query matches at this outlet, with the figures a row shows
-- and its place in the chosen order (`seq`, total down to the id). Validates
-- the query key by key, as `marketing_audience` validates an audience, and
-- refuses a campaign narrowing from anybody but the owner. Called only from the
-- functions below, after they have checked the outlet.
create function public.customer_directory_browse_set(p_outlet uuid, p_query jsonb)
returns table (
  id uuid,
  phone text,
  name text,
  is_member boolean,
  member_since timestamptz,
  member_until timestamptz,
  visits_in_range integer,
  spend_in_range_paise bigint,
  visits_30d integer,
  spend_30d_paise bigint,
  visits_all integer,
  spend_all_paise bigint,
  points_balance integer,
  last_seen_at timestamptz,
  first_seen_at timestamptz,
  last_sent_at timestamptz,
  seq bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner boolean := public.app_is_owner();
  v_today date;
  v_points_on boolean;
  v_from date;
  v_to date;
  v_filter jsonb;
  v_kind text;
  v_sort text;
  v_descending boolean;
  v_last text := 'any';
  v_last_days integer;
  v_last_from date;
  v_last_to date;
  v_not_since boolean := false;
  v_spend bigint;
  v_visits text := 'any';
  v_visits_count bigint;
  v_points text := 'any';
  v_gold text := 'any';
  v_campaigns text := 'any';
  v_campaign_days integer;
  v_query text;
  v_digits text;
  v_exact text;
  v_loose text;
  v_needle text;
  v_date_shape constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
begin
  if p_query is null or jsonb_typeof(p_query) <> 'object' then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_query) as k (key)
     where k.key not in ('range', 'sort', 'descending', 'lastVisit', 'spentAtLeastPaise',
                         'visits', 'points', 'gold', 'campaigns', 'search')
  ) then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;

  select public.app_business_date(now(), o.business_day_cutover), o.points_enabled
    into v_today, v_points_on
    from public.outlets o where o.id = p_outlet;
  select r.range_from, r.range_to into v_from, v_to
    from public.customer_directory_range(p_outlet, p_query -> 'range') r;

  v_sort := p_query ->> 'sort';
  if jsonb_typeof(p_query -> 'sort') is distinct from 'string' or v_sort not in
     ('last_visit', 'visits', 'spent', 'points', 'average', 'first_visit', 'gold_since') then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  if jsonb_typeof(p_query -> 'descending') is distinct from 'boolean' then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  v_descending := (p_query ->> 'descending')::boolean;

  -- When they last bought: Campaigns' "Last ordered", with its semantics.
  v_filter := p_query -> 'lastVisit';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    v_kind := case when jsonb_typeof(v_filter) = 'object' then v_filter ->> 'kind' end;
    if v_kind is null or v_kind not in ('any', 'within', 'not_within', 'between') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_last := v_kind;
    if v_kind in ('within', 'not_within') then
      v_last_days := public.marketing_audience_whole(v_filter -> 'days', 3650)::integer;
    elsif v_kind = 'between' then
      if exists (
           select 1 from jsonb_object_keys(v_filter) as k (key)
            where k.key not in ('kind', 'from', 'to', 'notSince'))
         or jsonb_typeof(v_filter -> 'from') is distinct from 'string'
         or jsonb_typeof(v_filter -> 'to') is distinct from 'string'
         or (v_filter ->> 'from') !~ v_date_shape
         or (v_filter ->> 'to') !~ v_date_shape
         or (v_filter ? 'notSince'
             and jsonb_typeof(v_filter -> 'notSince') not in ('boolean', 'null')) then
        raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
      end if;
      begin
        v_last_from := (v_filter ->> 'from')::date;
        v_last_to := (v_filter ->> 'to')::date;
      exception when invalid_datetime_format or datetime_field_overflow then
        raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
      end;
      if v_last_from > v_last_to then
        raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
      end if;
      v_not_since := coalesce((v_filter ->> 'notSince')::boolean, false);
    end if;
  end if;

  v_filter := p_query -> 'spentAtLeastPaise';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    v_spend := public.marketing_audience_whole(v_filter, 100000000000);
  end if;

  v_filter := p_query -> 'visits';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    v_kind := case when jsonb_typeof(v_filter) = 'object' then v_filter ->> 'kind' end;
    if v_kind is null or v_kind not in ('any', 'at_least', 'at_most') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_visits := v_kind;
    if v_kind <> 'any' then
      v_visits_count := public.marketing_audience_whole(v_filter -> 'count', 1000000);
    end if;
  end if;

  v_filter := p_query -> 'points';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    if jsonb_typeof(v_filter) <> 'string' or (v_filter #>> '{}') not in ('any', 'has', 'none') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_points := v_filter #>> '{}';
  end if;

  v_filter := p_query -> 'gold';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    if jsonb_typeof(v_filter) <> 'string' or (v_filter #>> '{}') not in ('any', 'gold', 'not_gold') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_gold := v_filter #>> '{}';
  end if;

  v_filter := p_query -> 'campaigns';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    v_kind := case when jsonb_typeof(v_filter) = 'object' then v_filter ->> 'kind' end;
    if v_kind is null or v_kind not in ('any', 'never', 'not_within') then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_campaigns := v_kind;
    if v_kind = 'not_within' then
      v_campaign_days := public.marketing_audience_whole(v_filter -> 'days', 3650)::integer;
    end if;
  end if;
  -- Campaign history is the owner's (#85): nobody else may narrow by it.
  if v_campaigns <> 'any' and not v_owner then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;

  -- The search, by the directory's own rules: digits anywhere in the number,
  -- or a name fragment anywhere in the name, then the same letters in order
  -- with gaps. Under the minimums it narrows nothing. Typed text reaches LIKE
  -- escaped, so a `%` is a percent sign.
  v_filter := p_query -> 'search';
  if v_filter is not null and jsonb_typeof(v_filter) <> 'null' then
    if jsonb_typeof(v_filter) <> 'string' then
      raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
    end if;
    v_query := btrim(v_filter #>> '{}');
    if v_query ~ '^[+0-9[:space:]-]+$' then
      v_digits := regexp_replace(v_query, '[^0-9]', '', 'g');
      if (v_query like '+%' or length(v_digits) > 10) and v_digits like '91%' then
        v_digits := substr(v_digits, 3);
      end if;
      if length(v_digits) < 3 then
        v_digits := null;
      end if;
    elsif length(v_query) >= 3 then
      v_needle := lower(v_query);
      v_exact := '%' || replace(replace(replace(v_needle, '\', '\\'), '%', '\%'), '_', '\_') || '%';
      select '%' || string_agg(
               replace(replace(replace(s.ch, '\', '\\'), '%', '\%'), '_', '\_'), '%' order by s.n)
             || '%'
        into v_loose
        from regexp_split_to_table(v_needle, '') with ordinality as s (ch, n);
    end if;
  end if;

  return query
  with reach as (
    select r.customer_id as cid from public.customer_directory_reach(p_outlet) r
  ),
  activity as (
    -- One settled bill is one visit; a void counts for nothing.
    select b.customer_id as cid,
           (count(*) filter (
              where (v_from is null or b.business_date >= v_from)
                and (v_to is null or b.business_date <= v_to)))::integer as visits_in_range,
           coalesce(sum(b.total_paise) filter (
              where (v_from is null or b.business_date >= v_from)
                and (v_to is null or b.business_date <= v_to)), 0)::bigint as spend_in_range,
           (count(*) filter (where b.business_date >= v_today - 29))::integer as visits_30d,
           coalesce(sum(b.total_paise) filter (where b.business_date >= v_today - 29), 0)::bigint
             as spend_30d,
           count(*)::integer as visits_all,
           sum(b.total_paise)::bigint as spend_all,
           max(b.paid_at) as last_seen_at,
           min(b.paid_at) as first_seen_at,
           max(b.business_date) as last_date,
           coalesce(bool_or(b.business_date between v_last_from and v_last_to), false) as in_stretch
      from public.bills b
     where b.outlet_id = p_outlet
       and b.customer_id is not null
       and b.status = 'settled'
     group by b.customer_id
  ),
  points as (
    select e.customer_id as cid, sum(e.points)::integer as points
      from public.customer_points_entries e
     where e.outlet_id = p_outlet
     group by e.customer_id
  ),
  spells as (
    -- The gold in force here now; none at an outlet with gold off.
    select m.customer_id as cid, m.granted_at, m.expires_at
      from public.customer_memberships m
      join public.outlets o on o.id = m.outlet_id and o.gold_enabled
     where m.outlet_id = p_outlet
       and m.id = public.customer_gold_spell_at(m.customer_id, p_outlet, now())
  ),
  sent as (
    -- When a campaign last reached them, by anybody's campaign: the owner's only.
    select r.customer_id as cid, max(r.sent_at) as last_sent
      from public.marketing_campaign_recipients r
     where v_owner and r.sent_at is not null
     group by r.customer_id
  ),
  rows as (
    select c.id as cid, c.phone as cphone, c.name as cname,
           s.cid is not null as member, s.granted_at, s.expires_at,
           coalesce(a.visits_in_range, 0) as v_range,
           coalesce(a.spend_in_range, 0)::bigint as s_range,
           coalesce(a.visits_30d, 0) as v_30d,
           coalesce(a.spend_30d, 0)::bigint as s_30d,
           coalesce(a.visits_all, 0) as v_all,
           coalesce(a.spend_all, 0)::bigint as s_all,
           -- A balance an outlet holds is still read after it turns points off.
           case when v_points_on or coalesce(p.points, 0) <> 0 then coalesce(p.points, 0) end as pts,
           a.last_seen_at as seen, a.first_seen_at as first_seen, a.last_date, a.in_stretch,
           h.last_sent,
           case
             when v_digits is not null then
               case when right(c.phone, 10) like '%' || v_digits || '%' then 0 end
             when v_exact is not null then
               case
                 when lower(coalesce(c.name, '')) like v_exact escape '\' then 0
                 when lower(coalesce(c.name, '')) like v_loose escape '\' then 1
               end
             else 0
           end as strength
      from reach
      join public.customers c on c.id = reach.cid
      left join activity a on a.cid = c.id
      left join points p on p.cid = c.id
      left join spells s on s.cid = c.id
      left join sent h on h.cid = c.id
  ),
  matched as (
    select r.*,
           case v_sort
             when 'last_visit' then extract(epoch from r.seen)
             when 'visits' then r.v_range
             when 'spent' then r.s_range
             when 'points' then coalesce(r.pts, 0)
             when 'average' then case when r.v_range > 0 then round(r.s_range::numeric / r.v_range) end
             when 'first_visit' then extract(epoch from r.first_seen)
             when 'gold_since' then extract(epoch from r.granted_at)
           end as sort_key
      from rows r
     where r.strength is not null
       and (case v_last
              when 'any' then true
              when 'between' then r.in_stretch and (not v_not_since or r.last_date <= v_last_to)
              else coalesce(r.last_date >= v_today - v_last_days, false) = (v_last = 'within')
            end)
       and (v_spend is null or r.s_range >= v_spend)
       and (v_visits <> 'at_least' or r.v_range >= v_visits_count)
       and (v_visits <> 'at_most' or r.v_range <= v_visits_count)
       and (v_points = 'any' or (coalesce(r.pts, 0) > 0) = (v_points = 'has'))
       and (v_gold = 'any' or r.member = (v_gold = 'gold'))
       and (v_campaigns <> 'never' or r.last_sent is null)
       and (v_campaigns <> 'not_within'
            or r.last_sent is null
            or r.last_sent < now() - make_interval(days => v_campaign_days))
  )
  -- Total down to the id: exact matches before loose ones, then the chosen
  -- order with no value last either way, then the most recent visit.
  select m.cid, m.cphone, m.cname, m.member, m.granted_at, m.expires_at,
         m.v_range, m.s_range, m.v_30d, m.s_30d, m.v_all, m.s_all, m.pts,
         m.seen, m.first_seen, m.last_sent,
         row_number() over (
           order by m.strength,
                    case when v_descending then m.sort_key end desc nulls last,
                    case when not v_descending then m.sort_key end asc nulls last,
                    m.seen desc nulls last,
                    m.cid)
    from matched m;
end;
$$;

-- ── The page's reads ───────────────────────────────────────────────────────

-- One page of the list: twenty-one rows, one past the page to say there is
-- another, and how many the query matches in all.
create function public.customer_directory_browse(
  p_outlet uuid, p_query jsonb, p_offset integer default 0)
returns table (
  id uuid,
  phone text,
  name text,
  is_member boolean,
  member_since timestamptz,
  member_until timestamptz,
  visits_in_range integer,
  spend_in_range_paise bigint,
  visits_30d integer,
  spend_30d_paise bigint,
  visits_all integer,
  spend_all_paise bigint,
  points_balance integer,
  last_seen_at timestamptz,
  first_seen_at timestamptz,
  last_sent_at timestamptz,
  total integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.customer_directory_require_outlet(p_outlet);
  if p_offset is null or p_offset < 0 then
    raise exception 'list_invalid' using errcode = 'invalid_parameter_value';
  end if;
  return query
    select s.id, s.phone, s.name, s.is_member, s.member_since, s.member_until,
           s.visits_in_range, s.spend_in_range_paise, s.visits_30d, s.spend_30d_paise,
           s.visits_all, s.spend_all_paise, s.points_balance, s.last_seen_at,
           s.first_seen_at, s.last_sent_at, (count(*) over ())::integer
      from public.customer_directory_browse_set(p_outlet, p_query) s
     order by s.seq
    offset p_offset limit 21;
end;
$$;

-- Everybody the query matches, for Select all: the owner's, because picking an
-- audience is. Past what a campaign accepts it refuses rather than cut short.
create function public.customer_directory_browse_ids(p_outlet uuid, p_query jsonb)
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  perform public.customer_directory_require_outlet(p_outlet);
  if not public.app_is_owner() then
    raise exception 'not permitted' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(array_agg(s.id order by s.seq), '{}') into v_ids
    from public.customer_directory_browse_set(p_outlet, p_query) s;
  if cardinality(v_ids) > 5000 then
    raise exception 'too_many' using errcode = 'program_limit_exceeded';
  end if;
  return query select unnest(v_ids);
end;
$$;

-- What a row shows once opened, read once: where they stand among this outlet's
-- customers with a paid bill in the range, the three dishes they order most,
-- every day they were billed here, how their gold was given and whether this
-- reader may rename them.
create function public.customer_directory_opened(p_outlet uuid, p_customer uuid, p_range jsonb)
returns table (
  rank_spent integer,
  rank_visits integer,
  rank_average integer,
  rank_of integer,
  favourites jsonb,
  bill_days jsonb,
  granted_via text,
  granted_by_name text,
  editable boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date;
  v_to date;
begin
  perform public.customer_directory_require_outlet(p_outlet);
  if p_customer is null
     or p_customer not in (select r.customer_id from public.customer_directory_reach(p_outlet) r) then
    raise exception 'no such customer' using errcode = 'no_data_found';
  end if;
  select r.range_from, r.range_to into v_from, v_to
    from public.customer_directory_range(p_outlet, p_range) r;

  return query
  with ranged as (
    select b.customer_id as cid, count(*) as visits, sum(b.total_paise) as spend,
           sum(b.total_paise)::numeric / count(*) as average
      from public.bills b
     where b.outlet_id = p_outlet
       and b.customer_id is not null
       and b.status = 'settled'
       and (v_from is null or b.business_date >= v_from)
       and (v_to is null or b.business_date <= v_to)
     group by b.customer_id
  ),
  me as (select * from ranged where ranged.cid = p_customer),
  standing as (
    select
      (select 1 + count(*) from ranged r, me where r.spend > me.spend)::integer as spent,
      (select 1 + count(*) from ranged r, me where r.visits > me.visits)::integer as visits,
      (select 1 + count(*) from ranged r, me where r.average > me.average)::integer as average,
      (select count(*) from ranged)::integer as total,
      exists (select 1 from me) as ranked
  ),
  dishes as (
    select i.item_name as dish, sum(i.quantity)::integer as times
      from public.bill_items i
      join public.bills b on b.id = i.bill_id
     where b.outlet_id = p_outlet
       and b.customer_id = p_customer
       and b.status = 'settled'
       and i.kind = 'item'
     group by i.item_name
     order by sum(i.quantity) desc, i.item_name
     limit 3
  ),
  days as (
    select b.business_date as day,
           count(*)::integer as bills,
           coalesce(sum(b.total_paise) filter (where b.status = 'settled'), 0)::bigint as paise,
           bool_and(b.status <> 'settled') as all_cancelled
      from public.bills b
     where b.outlet_id = p_outlet and b.customer_id = p_customer
     group by b.business_date
  ),
  spell as (
    select s.granted_via::text as via, p.full_name as by_name
      from public.customer_directory_spell(p_outlet, p_customer) s
      left join public.profiles p on p.id = s.granted_by
     where s.id is not null
  )
  select case when st.ranked then st.spent end,
         case when st.ranked then st.visits end,
         case when st.ranked then st.average end,
         st.total,
         coalesce((select jsonb_agg(jsonb_build_object('name', d.dish, 'count', d.times)
                                    order by d.times desc, d.dish)
                     from dishes d), '[]'::jsonb),
         coalesce((select jsonb_agg(jsonb_build_object(
                             'date', y.day, 'bills', y.bills, 'paise', y.paise,
                             'allCancelled', y.all_cancelled)
                           order by y.day)
                     from days y), '[]'::jsonb),
         (select spell.via from spell),
         (select spell.by_name from spell),
         public.customer_directory_may_edit(p_customer, public.app_customer_directory_outlets())
    from standing st;
end;
$$;

-- ── Grants ─────────────────────────────────────────────────────────────────

revoke execute on function public.customer_directory_range(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.customer_directory_browse_set(uuid, jsonb) from public, anon, authenticated;

revoke execute on function public.customer_directory_browse(uuid, jsonb, integer) from public, anon;
revoke execute on function public.customer_directory_browse_ids(uuid, jsonb) from public, anon;
revoke execute on function public.customer_directory_opened(uuid, uuid, jsonb) from public, anon;

grant execute on function public.customer_directory_browse(uuid, jsonb, integer) to authenticated;
grant execute on function public.customer_directory_browse_ids(uuid, jsonb) to authenticated;
grant execute on function public.customer_directory_opened(uuid, uuid, jsonb) to authenticated;
