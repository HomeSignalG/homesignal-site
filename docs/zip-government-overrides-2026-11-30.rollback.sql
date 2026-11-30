-- Rollback for docs/zip-government-overrides-2026-11-30.sql. One transaction; each step asserts the pre-override fingerprint.
begin;
create or replace view public.zip_government_city_links as
 SELECT ((g.zip || ':'::text) || (c.id)::text) AS link_id,
    g.zip,
    c.id AS community_id,
    c.name,
    g.place_geoid,
    round(g.area_share, 4) AS area_share
   FROM (zip_government_places g
     JOIN communities c ON (((c.census_place_geoid = g.place_geoid) AND (c.level = 'city'::text))));
do $r$
declare def text; ins text; newdef text;
begin
  if md5(pg_get_viewdef('public.zip_government_city_links'::regclass)) <> '47032abbaca29d0f3011198fe47171c9' then
    raise exception 'view did not return to the original definition'; end if;
  def := pg_get_functiondef('public.zip_government_bodies(text)'::regprocedure);
  ins := E'    union all\n    select ''city'', o.community_id, c.name, null, null, 1001\n'
    || E'    from public.zip_government_overrides o\n    join public.communities c on c.id = o.community_id\n'
    || E'    where o.zcta5 = p_zip\n      and o.community_id is distinct from (select id from root)\n'
    || E'      and o.community_id not in (select cid from cities where cid is not null)\n'
    || E'      and o.community_id not in (select id from chain_cities)\n';
  if (length(def) - length(replace(def, ins, ''))) <> length(ins) then raise exception 'inserted block not found exactly once'; end if;
  execute replace(def, ins, '');
  if md5(pg_get_functiondef('public.zip_government_bodies(text)'::regprocedure)) <> '025f79d4cbe17c4a1b0f2918cbf78cc7' then
    raise exception 'function did not return to the original definition'; end if;
end $r$;
drop table public.zip_government_overrides;
drop function public.zip_government_override_guard();
commit;
