select 'cols '||table_name q, string_agg(column_name||':'||data_type, ', ' order by ordinal_position) v
from information_schema.columns where table_schema='public' and table_name in ('canonical_zip_registry','app_changes') group by table_name
union all
select 'sample nopoint (source_ref,source_key,registry_id,geo_precision)', string_agg(x, ' | ') from (
  select concat_ws(',', source_ref, source_key, registry_id, provenance->>'geo_precision', provenance->>'url_precision', provenance->>'source_class') x
  from public.app_projects where record_kind='development' and lat is null limit 6) s
union all
select 'sample point (source_ref,source_key,registry_id,geo_precision)', string_agg(x, ' | ') from (
  select concat_ws(',', source_ref, source_key, registry_id, provenance->>'geo_precision', provenance->>'url_precision', provenance->>'source_class') x
  from public.app_projects where record_kind='development' and lat is not null limit 4) s
union all
select 'geo_precision x lat null', concat_ws(' ', coalesce(provenance->>'geo_precision','(null)'), lat is null, count(*)) from public.app_projects where record_kind='development' group by provenance->>'geo_precision', lat is null
union all
select 'source_class', concat_ws(' ', coalesce(provenance->>'source_class','(null)'), count(*)) from public.app_projects where record_kind='development' group by provenance->>'source_class'
union all
select 'rows with no provenance object', count(*)::text from public.app_projects where record_kind='development' and (provenance is null or jsonb_typeof(provenance)<>'object')
union all
select 'pos control: pg_size of app_projects', pg_size_pretty(pg_total_relation_size('public.app_projects'));
