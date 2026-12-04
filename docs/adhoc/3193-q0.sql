-- Q0 schema pre-flight: column NAMES only, no data. SELECT-only.
select 'app_projects.'||column_name as k, data_type as v from information_schema.columns where table_schema='public' and table_name='app_projects'
union all select 'provenance key', k from (select distinct jsonb_object_keys(provenance) k from (select provenance from public.app_projects where registry_id='jackson-county-or-land-use-permits' and provenance is not null limit 200) s) t
order by 1;