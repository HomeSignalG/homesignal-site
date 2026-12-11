-- QF: why is a row null in app_projects? Re-apply the stored clamp (public.app_coord_outlier) to the scope=point development sites
-- of every ZIP that holds a null-lat row, for the 12 sources that have any.
with zs as (select distinct zip from public.app_projects where record_kind='development' and (lat is null or lng is null)),
el as (
 select d.zip, d.home_lat hl, d.home_lng hn, e->>'source_registry_id' rid, (e->>'lat')::float8 lat, (e->>'lng')::float8 lng
 from public.development_reports d join zs on zs.zip=d.zip, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e
 where not (e ? 'registry_id') and e->>'scope'='point'),
c as (select *, public.app_coord_outlier(lat,lng,hl,hn) clamped,
  case when lat is null or lng is null then 'null_in_sites'
       when abs(lat)>1000 or abs(lng)>1000 then 'projected_looking(|v|>1000)'
       when lat not between 17 and 72 or lng not between -180 and -60 then 'out_of_range_degrees'
       when 3959*acos(least(1::float8,greatest(-1::float8,cos(radians(hl))*cos(radians(lat))*cos(radians(lng)-radians(hn))+sin(radians(hl))*sin(radians(lat)))))>100 then 'over_100mi_from_zip_centre'
       else 'in_range_near' end cls from el),
ap as (select registry_id rid, count(*) n from public.app_projects where record_kind='development' and (lat is null or lng is null) group by 1)
select 'CTRL zips with a null row', count(*)::text from zs
union all select 'CTRL clamped sites total (all sources, those zips)', count(*)::text from c where clamped
union all select 'CTRL app_projects null rows total', sum(n)::text from ap
union all select 'S '||ap.rid, concat_ws('|','app_null='||ap.n,'sites_clamped='||count(*) filter (where c.clamped),
  'projected='||count(*) filter (where c.clamped and cls like 'projected%'),'out_of_range_deg='||count(*) filter (where c.clamped and cls='out_of_range_degrees'),
  'over100mi='||count(*) filter (where c.clamped and cls like 'over_100%'),'sites_total_in_zips='||count(*),
  'proj lat '||coalesce(min(lat) filter (where cls like 'projected%')::text,'-')||'..'||coalesce(max(lat) filter (where cls like 'projected%')::text,'-'),
  'proj lng '||coalesce(min(lng) filter (where cls like 'projected%')::text,'-')||'..'||coalesce(max(lng) filter (where cls like 'projected%')::text,'-'))
from ap left join c on c.rid=ap.rid group by ap.rid, ap.n order by 1;
