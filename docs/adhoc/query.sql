select table_schema||'.'||table_name t, string_agg(column_name||':'||data_type, ', ' order by ordinal_position) cols
from information_schema.columns
where (table_schema='public' and table_name in ('app_projects','development_reports'))
   or (table_schema='geo' and table_name in ('zcta_boundary','zip_authoritative_membership'))
group by 1
union all
select 'fn '||n.nspname||'.'||p.proname, pg_get_function_arguments(p.oid)||' -> '||pg_get_function_result(p.oid)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.proname in ('zip_point_membership_in','zip_membership_boundary','app_coord_outlier');
