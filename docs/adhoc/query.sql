
-- QG digit 9: scope split of development sites in development_reports.sites, zip like '9%' (read by prefix, sequential)
with el as (
 select d.zip, e from public.development_reports d, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e
 where d.zip like '9%'),
dv as (select zip, e->>'scope' sc, e->>'source_registry_id' rid, (e->>'lat') is null or (e->>'lng') is null nopt from el where not (e ? 'registry_id'))
select 'CTRL zips with a report prefix 9' k, count(*)::text v from public.development_reports where zip like '9%'
union all select 'CTRL facility sites', count(*)::text from el where e ? 'registry_id'
union all select 'T scope='||coalesce(sc,'-')||' nopt='||nopt, count(*)::text from dv group by sc, nopt
union all select 'A '||coalesce(rid,'-'), count(*)::text from dv where sc='area' group by rid
order by 1;
