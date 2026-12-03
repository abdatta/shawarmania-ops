-- retire-dish-photos, 3.1: the contract half of `dish-photos`. Every build
-- since `ccb5dca3` (first live in Deploy 46334606485, 30 November, 06:53 IST)
-- shows Menu's Photo field without asking the gate. Every registered device
-- runs a build that contains it: on 3 December, Cafe Laptop, Conti Kitchen and
-- Shawarma Kitchen on `eb822665`, after three services on it (30 November to
-- 2 December). Menu is the owner's and managers' screen, whose phones reload
-- the app before this is promoted.
-- release: contract dish-photos
--
-- Seven readers of the key in the database, in production and on a fresh reset
-- alike on 3 December: the four `menu-photos` bucket policies on
-- storage.objects, `menu_photo_item_for_change` (behind `set_menu_item_photo`
-- and `clear_menu_item_photo`), and the brand-site Worker's two reads,
-- `public_menu_v2` and `public_menu_photo`. Each keeps only its on branch here,
-- before the row is retired, since a retired row reads off. Nothing else only
-- the off path used is left to drop: the photo table, bucket and functions are
-- the on path. The `_v2` name stays, since the Worker calls it by that name.
-- The row is retired last.

-- ---------------------------------------------------------------------------
-- 1. The bucket's four policies: the owner, or the outlet's manager, always.

alter policy menu_photos_select on storage.objects
  using (bucket_id = 'menu-photos' and public.may_reach_menu_photo(name));

alter policy menu_photos_insert on storage.objects
  with check (bucket_id = 'menu-photos' and public.may_reach_menu_photo(name));

alter policy menu_photos_update on storage.objects
  using (bucket_id = 'menu-photos' and public.may_reach_menu_photo(name))
  with check (bucket_id = 'menu-photos' and public.may_reach_menu_photo(name));

alter policy menu_photos_delete on storage.objects
  using (bucket_id = 'menu-photos' and public.may_reach_menu_photo(name));

-- ---------------------------------------------------------------------------
-- 2. Setting and clearing a photo: the same refusals, less the gate's.

create or replace function public.menu_photo_item_for_change(p_item_id uuid)
returns public.menu_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.menu_items;
begin
  if auth.uid() is null or not public.app_account_active() or not public.app_device_ok() then
    raise exception 'only the owner or this outlet''s manager may change a dish''s photo'
      using errcode = '42501';
  end if;
  select * into v_item from public.menu_items i where i.id = p_item_id for update;
  if not found
     or not (public.app_is_owner() or public.app_has_role_at('franchise_admin', v_item.outlet_id)) then
    raise exception 'only the owner or this outlet''s manager may change a dish''s photo'
      using errcode = '42501';
  end if;
  if not v_item.is_active then
    raise exception 'that dish has been removed' using errcode = 'P0002';
  end if;
  return v_item;
end;
$$;

revoke execute on function public.menu_photo_item_for_change(uuid) from public, anon, authenticated;

comment on table public.menu_item_photos is
  'A dish''s photo (a-dish-can-show-its-photo, #84): the large photo and thumbnail key, the kept original''s key, and the framings for Adjust. Apart from menu_items so a photo never changes the counter''s menu. Written only by set_menu_item_photo and clear_menu_item_photo.';
comment on function public.set_menu_item_photo(uuid, text, text, text, text, text, jsonb, jsonb) is
  'Sets a dish''s photo once its three files are uploaded under its outlet (a-dish-can-show-its-photo, D6). Owner or that outlet''s manager; refuses for a removed dish. Returns the previous keys, or null, so the client deletes the files it replaced.';

-- ---------------------------------------------------------------------------
-- 3. The Worker's two reads: a photographed dish always carries its photo.

create or replace function public.public_menu_v2(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with outlet as (
    select o.id,o.name,o.menu_slug,o.review_ask_enabled,o.review_ask_url,o.review_ask_percent,o.review_ask_popup
    from public.outlets o
    where o.menu_slug=lower(btrim(p_slug)) and o.is_active
  ), sections as (
    select c.id,c.name,c.sort_order,1 as section_kind,
      jsonb_agg(jsonb_build_object('name',i.name,'description',i.description,'price_paise',i.price_paise,
        'is_veg',i.is_veg,'is_available',i.is_available,
        'photo',case when p.item_id is not null
          then jsonb_build_object('key',p.photo_key,'format',p.photo_format,'aspect',p.aspect) end)
        order by i.sort_order,i.name,i.id) as items
    from outlet join public.menu_categories c on c.outlet_id=outlet.id and c.is_active
    join public.menu_items i on i.category_id=c.id and i.is_active
    left join public.menu_item_photos p on p.item_id=i.id
    group by c.id,c.name,c.sort_order
    union all
    select h.outlet_id,h.title,0,0,
      jsonb_agg(jsonb_build_object('name',i.name,'description',i.description,'price_paise',i.price_paise,
        'is_veg',i.is_veg,'is_available',i.is_available,
        'photo',case when p.item_id is not null
          then jsonb_build_object('key',p.photo_key,'format',p.photo_format,'aspect',p.aspect) end)
        order by chosen.sort_order)
    from outlet join public.menu_highlight_sections h on h.outlet_id=outlet.id
    join public.menu_highlight_items chosen on chosen.outlet_id=h.outlet_id
    join public.menu_items i on (i.outlet_id,i.id)=(chosen.outlet_id,chosen.item_id) and i.is_active
    join public.menu_categories c on c.id=i.category_id and c.is_active
    left join public.menu_item_photos p on p.item_id=i.id
    group by h.outlet_id,h.title
  )
  select jsonb_build_object('outlet',jsonb_build_object('name',outlet.name,'slug',outlet.menu_slug),
    'sections',(select jsonb_agg(jsonb_build_object('name',s.name,'items',s.items)
      order by s.section_kind,s.sort_order,s.name,s.id) from sections s),
    'review',case when outlet.review_ask_enabled and outlet.review_ask_url is not null
      then jsonb_build_object('url',outlet.review_ask_url,'percent',outlet.review_ask_percent,
        'popup',outlet.review_ask_popup) end)
  from outlet where exists(select 1 from sections);
$$;
revoke all on function public.public_menu_v2(text) from public, anon, authenticated;
grant execute on function public.public_menu_v2(text) to service_role;

create or replace function public.public_menu_photo(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('object', o.id::text || '/' || p.photo_key, 'format', p.photo_format)
    from public.outlets o
    join public.menu_item_photos p on p.outlet_id = o.id
    join public.menu_items i on i.id = p.item_id and i.is_active
    join public.menu_categories c on c.id = i.category_id and c.is_active
   where o.menu_slug = lower(btrim(p_slug)) and o.is_active
     and p.photo_key = p_key
   limit 1;
$$;
revoke all on function public.public_menu_photo(text, text) from public, anon, authenticated;
grant execute on function public.public_menu_photo(text, text) to service_role;

comment on function public.public_menu_v2(text) is
  'public_menu plus each dish''s photo {key, format, aspect}, or null for a dish without one (a-dish-can-show-its-photo, D7). Service role only, for the brand-site Worker.';
comment on function public.public_menu_photo(text, text) is
  'The stored file behind a public photo address, only for the outlet''s current photo of an active dish; null otherwise (a-dish-can-show-its-photo, D7). Service role only.';

-- ---------------------------------------------------------------------------
-- 4. The row, last.

update public.change_gates
   set retired_at = now(), enabled = false
 where key = 'dish-photos';
