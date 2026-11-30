-- the-month-so-far-is-cut-on-its-last-day: a month is whole only once it is
-- over. On its last date, while that date is today, a month-aligned window
-- compares like any other day of the month: the same day-of-month span in each
-- earlier month, clamped to a shorter month, cut at the time it is now when not
-- clamped. On 30 November that is 1-30 October with the 30th cut, not the whole
-- of October uncut. A finished month (September picked in October) still
-- compares with the whole previous month, and a clamped window still counts
-- whole (design D1).

-- ── The month rule, at any date ────────────────────────────────────────────
--
-- The window `p_back` months before [p_from, p_to], and whether its last date
-- was clamped to that month's length (it is then a different day of the month,
-- and is not cut). A window from the 1st to its month's last date is a whole
-- month, compared with whole months, unless it is still in progress. Takes "in
-- progress" as an argument rather than reading the clock, so a test can pin it.
-- The twin of `monthBack` in src/domain/revenue-figures.ts. Granted to no role.
create function public.revenue_month_window(
  p_from date,
  p_to date,
  p_back integer,
  p_in_progress boolean
)
returns table (first_date date, last_date date, clamped boolean)
language sql
immutable
set search_path = ''
as $$
  with m as (
    select (date_trunc('month', p_from::timestamp) - make_interval(months => p_back))::date as month_first
  ), w as (
    select month_first,
           (month_first + interval '1 month - 1 day')::date as month_last,
           extract(day from p_from) = 1
             and p_to = (date_trunc('month', p_to::timestamp) + interval '1 month - 1 day')::date
             and not p_in_progress as whole
      from m
  )
  select case when whole then month_first
              else least(month_first + (extract(day from p_from)::integer - 1), month_last) end,
         case when whole then month_last
              else least(month_first + (extract(day from p_to)::integer - 1), month_last) end,
         case when whole then extract(day from month_last) <> extract(day from p_to)
              else month_first + (extract(day from p_to)::integer - 1) > month_last end
    from w
$$;

revoke all on function public.revenue_month_window(date, date, integer, boolean)
  from public, anon, authenticated;

-- ── The windows, reading the rule ──────────────────────────────────────────
--
-- Name, arguments and result unchanged; only the month branch moves to the
-- helper, told the window is in progress when it ends on the outlet's today.

-- release-lint: allow function-change — internal and granted to no role, so no published build calls it; name, arguments and result shape are unchanged and it writes nothing; the owner agreed on 2026-11-30 (the-month-so-far-is-cut-on-its-last-day, D2)
create or replace function public.revenue_compared_windows(
  p_outlet_id uuid,
  p_from date,
  p_to date,
  p_periods integer,
  p_align text,
  p_cut text
)
returns table (period integer, w_first date, w_last date, cut_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cutover time;
  v_today date;
  v_span integer := p_to - p_from + 1;
  v_clamped boolean;
  k integer;
begin
  select o.business_day_cutover into v_cutover from public.outlets o where o.id = p_outlet_id;
  v_today := public.app_business_date(now(), v_cutover);
  for k in 0 .. p_periods - 1 loop
    period := k;
    if k = 0 then
      w_first := p_from;
      w_last := p_to;
      v_clamped := false;
    elsif p_align = 'month' then
      select m.first_date, m.last_date, m.clamped
        into w_first, w_last, v_clamped
        from public.revenue_month_window(p_from, p_to, k, p_to = v_today) m;
    else
      w_first := p_from - k * v_span;
      w_last := p_to - k * v_span;
      v_clamped := false;
    end if;
    cut_at := case
      when k > 0 and p_cut = 'now' and p_to = v_today and not v_clamped then
        public.app_business_day_end(w_last - 1, v_cutover)
          + (now() - public.app_business_day_end(v_today - 1, v_cutover))
    end;
    return next;
  end loop;
end $$;
