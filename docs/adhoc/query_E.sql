select 'app_coord_outlier body' k, pg_get_functiondef('public.app_coord_outlier(double precision,double precision,double precision,double precision)'::regprocedure) v
union all
select 'sites coords '||rid||' zip '||zip, concat_ws('|','n='||count(*),'distinct pairs='||count(distinct (lat,lng)),
  'lat '||min(lat)||'..'||max(lat),'lng '||min(lng)||'..'||max(lng),'at 0/0='||count(*) filter (where lat=0 and lng=0),
  'equal anchor='||count(*) filter (where abs(lat-hl)<1e-6 and abs(lng-hn)<1e-6),
  'geo_precision='||string_agg(distinct coalesce(gp,'-'),','),'scope='||string_agg(distinct coalesce(sc,'-'),','))
from (
 select d.zip, e->>'source_registry_id' rid, (e->>'lat')::float8 lat, (e->>'lng')::float8 lng, d.home_lat hl, d.home_lng hn, e->>'geo_precision' gp, e->>'scope' sc
 from public.development_reports d, jsonb_array_elements(d.sites) e
 where d.zip in ('72002','59714','78666','91910','22025') and e->>'source_registry_id' in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines')) s
group by rid, zip
union all
select 'app_projects zip '||zip||' '||registry_id, concat_ws('|','n='||count(*),'null='||count(*) filter (where lat is null),'home '||max(d.home_lat)||','||max(d.home_lng))
from public.app_projects p join public.development_reports d using (zip)
where zip in ('72002','59714','78666','91910','22025') and registry_id in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines') group by zip, registry_id;
