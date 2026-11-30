-- Woodbridge Township NJ ZIP-page government override (founder-approved 2026-11-30, 8 ZIPs; 08861 EXCLUDED, township share 0.070).
-- Applied as one migration (one transaction). Rollback: docs/zip-government-overrides-2026-11-30.rollback.sql.
-- Guards: live zip_government_bodies(text) md5(pg_get_functiondef) 025f79d4cbe17c4a1b0f2918cbf78cc7 and zip_government_city_links
-- md5(pg_get_viewdef) 47032abbaca29d0f3011198fe47171c9 (both re-read 2026-11-30 before applying). Output share stays NULL ("not measured"):
-- there is no share column, and the measured township share (0.997-1.000, simplified boundary +/-0.5%) is recorded in `basis`.
-- Readers: zip_government_bodies (app_refresh_zip, page), zip_government_city_links (homesignal-ingest digest.py, refresh_affected_zips.py).

-- PART A: the table. Explicit (ZIP, community) pairs. No share column: the output share is always NULL ("not measured").
create table if not exists public.zip_government_overrides (
  zcta5        text not null check (zcta5 ~ '^\d{5}$'),
  community_id uuid not null references public.communities(id),
  basis        text not null,                       -- why this community governs part of this ZIP
  source       text not null,                       -- the evidence, dated
  source_class text not null check (source_class in ('primary','secondary')),
  added_on     date not null default current_date,
  primary key (zcta5, community_id)
);
alter table public.zip_government_overrides enable row level security;
revoke all on public.zip_government_overrides from public, anon, authenticated;
grant select on public.zip_government_overrides to service_role;

create or replace function public.zip_government_override_guard() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.canonical_zip_registry r where r.zip = new.zcta5) then
    raise exception 'override ZIP % is not in canonical_zip_registry', new.zcta5;
  end if;
  if not exists (select 1 from public.communities c where c.id = new.community_id and c.level = 'city') then
    raise exception 'override community % is not a city community', new.community_id;
  end if;
  return new;
end $$;
drop trigger if exists zip_government_override_guard_trg on public.zip_government_overrides;
create trigger zip_government_override_guard_trg before insert or update on public.zip_government_overrides
  for each row execute function public.zip_government_override_guard();

do $g$ begin
  if md5(pg_get_viewdef('public.zip_government_city_links'::regclass)) <> '47032abbaca29d0f3011198fe47171c9' then
    raise exception 'zip_government_city_links moved; re-measure'; end if;
end $g$;
-- PART B: the city-links view gains the override pairs (same columns; place_geoid and area_share NULL).
create or replace view public.zip_government_city_links as
select g.zip || ':' || c.id::text as link_id, g.zip, c.id as community_id, c.name, g.place_geoid, round(g.area_share, 4) as area_share
from public.zip_government_places g
join public.communities c on c.census_place_geoid = g.place_geoid and c.level = 'city'
union all
select o.zcta5 || ':' || c.id::text, o.zcta5, c.id, c.name, null::text, null::numeric
from public.zip_government_overrides o
join public.communities c on c.id = o.community_id and c.level = 'city'
where not exists (select 1 from public.zip_government_places g
                   join public.communities c2 on c2.census_place_geoid = g.place_geoid and c2.level = 'city'
                  where g.zip = o.zcta5 and c2.id = o.community_id);
-- (grants on the view are unchanged by CREATE OR REPLACE: anon, authenticated, service_role select.)

-- PART C: zip_government_bodies lists an override as a city body, share NULL, after every other body.
-- Splice into the LIVE body, fail-closed: refuses unless the live definition is the one measured, and the anchor occurs once.
do $splice$
declare def text; anchor text; newdef text;
begin
  def := pg_get_functiondef('public.zip_government_bodies(text)'::regprocedure);
  if md5(def) <> '025f79d4cbe17c4a1b0f2918cbf78cc7' then raise exception 'zip_government_bodies moved; re-measure'; end if;
  anchor := E'    select ''city'', cc.id, cc.name, null, null, 1000\n    from chain_cities cc\n';
  if (length(def) - length(replace(def, anchor, ''))) <> length(anchor) then raise exception 'anchor not found exactly once'; end if;
  newdef := replace(def, anchor, anchor || E'    union all\n    select ''city'', o.community_id, c.name, null, null, 1001\n'
    || E'    from public.zip_government_overrides o\n    join public.communities c on c.id = o.community_id\n'
    || E'    where o.zcta5 = p_zip\n      and o.community_id is distinct from (select id from root)\n'
    || E'      and o.community_id not in (select cid from cities where cid is not null)\n'
    || E'      and o.community_id not in (select id from chain_cities)\n');
  if newdef = def then raise exception 'splice did nothing'; end if;
  execute newdef;
end $splice$;

-- PART D: the rows (primary source: Census TIGERweb county subdivision GEOID 3402382000 intersected with geo.zcta_boundary, recon run 46437335661).
do $ins$ begin
  if (select count(*) from public.communities where slug = 'woodbridge-township-nj' and level = 'city') <> 1 then
    raise exception 'woodbridge-township-nj community not found exactly once'; end if;
  insert into public.zip_government_overrides (zcta5, community_id, basis, source, source_class)
  select v.zip, c.id,
         'Woodbridge Township council governs this ZIP''s land; township share of the ZIP polygon ' || v.share,
         'Census TIGERweb county subdivision 3402382000 (Woodbridge township) intersected with geo.zcta_boundary, 2026-11-30, recon run 46437335661',
         'primary'
  from (values ('07001','0.997'),('07064','1.000'),('07067','0.997'),('07077','1.000'),
               ('07095','0.999'),('08830','0.998'),('08832','1.000'),('08863','1.000')) v(zip, share)
  join public.communities c on c.slug = 'woodbridge-township-nj';
  if (select count(*) from public.zip_government_overrides) <> 8 then raise exception 'expected 8 override rows'; end if;
end $ins$;
-- EXCLUDED: 08861 Perth Amboy (township share 0.070 of the ZIP, not material).
