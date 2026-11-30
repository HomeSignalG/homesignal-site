-- DRAFT, NOT APPLIED (2026-11-30). Founder approved the NARROW township override; this file is the SQL for review.
-- Nothing here has run. Do not loosen funcstat. See docs/zip-government-township-options-2026-11-30.md and QUEUE.md item 7.
-- Live objects this would change (measured 2026-11-30): zip_government_bodies(text) md5(pg_get_functiondef) 025f79d4cbe17c4a1b0f2918cbf78cc7;
-- view zip_government_city_links md5(pg_get_viewdef) 47032abbaca29d0f3011198fe47171c9. canonical_zip_registry key column: zip (text).
-- Readers: zip_government_bodies is read by app_refresh_zip and the page; zip_government_city_links (link_id, zip, community_id) is read by
-- homesignal-ingest digest.py::_government_communities and scripts/refresh_affected_zips.py. Both must see an override, or the page and the email disagree.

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

-- PART D: the rows. EVIDENCE as of 2026-11-30 (QUEUE.md item 7). source_class 'secondary' = Wikipedia only (cross-check, not a source of record).
-- NONE is yet primary-verified: the township's own site names only Avenel (an arts centre and a school), no ZIPs, and TIGERweb layers were
-- listed but not queried. HOLD all rows until the proposed probe (county-subdivision polygon vs our ZCTA polygons) reports township share per ZIP.
-- insert into public.zip_government_overrides (zcta5, community_id, basis, source, source_class) select v.zip, c.id, v.basis, v.src, 'secondary'
-- from (values
--   ('07001','Avenel CDP 0.91 + Port Reading CDP 0.09 of the ZIP (geo.zcta_place_overlap); Wikipedia infobox "07001 - Avenel"'),
--   ('07095','Woodbridge CDP 1.00 of the ZIP; Wikipedia infobox "07095 - Woodbridge"'),
--   ('07064','Port Reading CDP 1.00; Wikipedia footnote (ZIP lookup for Port Reading)'),
--   ('07067','Colonia CDP 1.00; Wikipedia footnote (ZIP lookup for Colonia)'),
--   ('07077','Sewaren CDP 0.79 + Port Reading CDP 0.21; Wikipedia footnote (ZIP lookup for Sewaren)')
-- ) v(zip, src) join public.communities c on c.slug = 'woodbridge-township-nj' cross join lateral (select 'Woodbridge Township council governs this ZIP''s land (no incorporated place)' basis) b;
-- UNVERIFIED, no source seen in the 2026-11-30 probe, so NOT listed above: 08830 Iselin (Iselin CDP 1.00), 08832 Keasbey (Keasbey CDP 0.67; 0.33 of the ZIP is in no Census place), 08863 Fords (Fords CDP 1.00).
-- EXCLUDED: 08861 Perth Amboy (Perth Amboy city, an incorporated government, covers 0.91; Hopelawn CDP 0.09).
