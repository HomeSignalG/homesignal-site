
-- QA digit 5: per-source location state + membership verdict, development rows, zip like '5%'
with z as (select distinct zip from public.app_projects where record_kind='development' and zip like '5%'),
b as (select z.zip, geo.zip_membership_boundary(z.zip) g from z),
r as (
 select p.registry_id rid, p.zip, p.lat, p.lng, p.provenance->>'geo_precision' gp, p.provenance->>'url_precision' up, p.source_ref,
  case when p.lat is null or p.lng is null then 'null'
       when p.lat=0 or p.lng=0 then 'zero'
       when p.lat not between 17 and 72 or p.lng not between -180 and -64 then 'nonus'
       when abs(p.lat-d.home_lat)<1e-6 and abs(p.lng-d.home_lng)<1e-6 then 'anchor'
       else 'point' end loc,
  geo.zip_point_membership_in(b.g,p.lat,p.lng) v
 from public.app_projects p join b on b.zip=p.zip left join public.development_reports d on d.zip=p.zip
 where p.record_kind='development' and p.zip like '5%'),
cl as (select rid, round(lat::numeric,5) a, round(lng::numeric,5) o, count(*) n from r where loc='point' group by 1,2,3 having count(*)>=200)
select 'CTRL total rows prefix 5' k, count(*)::text v from r
union all select 'CTRL distinct verdicts', string_agg(distinct coalesce(v,'(null)'), ',') from r
union all select 'CTRL prefix zips with no boundary', count(*)::text from b where g is null
union all select 'S '||rid, concat_ws('|', count(*),
  count(*) filter (where loc='point'), count(*) filter (where loc='null'), count(*) filter (where loc='zero'),
  count(*) filter (where loc='nonus'), count(*) filter (where loc='anchor'),
  count(*) filter (where gp='address'),
  count(*) filter (where v='member'), count(*) filter (where v='outside'), count(*) filter (where v='no_coordinates'), count(*) filter (where v='not_measured'),
  count(*) filter (where up='record'), count(*) filter (where up='dataset'),
  coalesce((select sum(n) from cl where cl.rid=r.rid),0)) from r group by rid
order by 1;
