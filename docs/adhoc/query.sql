-- scratch, never merge
select 'cols' k, null zip, (select string_agg(column_name,',') from information_schema.columns where table_schema='public' and table_name='dev_refresh_source_failures') v
union all
select 'srcfail', null, (select string_agg(row_to_json(f)::text, ' || ') from (select * from public.dev_refresh_source_failures where zip='80547' order by 1 desc limit 6) f);
