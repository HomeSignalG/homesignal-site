-- scratch, never merge
select 'fail' k, zip, row_to_json(f)::text v from public.app_refresh_failures f where zip='80547'
union all
select 'tables', null, (select string_agg(table_name,',') from information_schema.tables where table_schema='public' and table_name like 'dev_refresh%')
union all
select 'infl', zip, row_to_json(i)::text from public.dev_refresh_inflight i where zip='80547';
