-- QD: agreement of app_projects with development_reports.sites on sample ZIPs (one ZIP per no-point source + one control)
with pick as (
  (select distinct on (registry_id) registry_id rid, zip from public.app_projects
  where record_kind='development' and lat is null and registry_id in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines')
  order by registry_id, zip)
  union all select 'control-no-null-rows', '97222'),
ap as (select p.zip, count(*) n, count(*) filter (where lat is null or lng is null) nullpt
       from public.app_projects p where record_kind='development' and zip in (select zip from pick) group by zip),
el as (select d.zip, e from public.development_reports d, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e where d.zip in (select zip from pick)),
sd as (select zip, count(*) filter (where not (e ? 'registry_id')) dev_sites,
  count(*) filter (where not (e ? 'registry_id') and (e->>'lat' is null or e->>'lng' is null)) dev_nullpt,
  count(*) filter (where not (e ? 'registry_id') and e->>'scope'='area') dev_area,
  count(*) filter (where not (e ? 'registry_id') and e->>'geo_precision'='jurisdiction') dev_jur,
  count(*) filter (where e ? 'registry_id') fac_sites from el group by zip)
select 'agree '||pick.rid||' zip '||pick.zip k, concat_ws('|','app_projects n='||ap.n,'ap null='||ap.nullpt,'sites dev='||sd.dev_sites,'sites null='||sd.dev_nullpt,'sites area='||sd.dev_area,'sites jur='||sd.dev_jur,'sites fac='||sd.fac_sites) v
from pick left join ap on ap.zip=pick.zip left join sd on sd.zip=pick.zip
union all
select 'sites element keys (sample, control ZIP 97222)', string_agg(k||':'||c, ', ' order by c desc) from (
  select kk k, count(*) c from el, jsonb_object_keys(e) kk where el.zip='97222' group by 1) s
union all
select 'sites scope/geo_precision values (6 ZIPs)', string_agg(concat_ws('/', coalesce(sc,'-'), coalesce(gp,'-'), n), ', ') from (
  select e->>'scope' sc, e->>'geo_precision' gp, count(*) n from el where not (e ? 'registry_id') group by 1,2) s;
