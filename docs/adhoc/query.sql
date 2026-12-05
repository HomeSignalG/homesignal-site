-- scratch, never merge
select 'row' k, zip, jsonb_build_object('counts',counts,'refreshed',refreshed_at,'attempt',last_refresh_attempt_at,'nsites',jsonb_array_length(sites),'home',jsonb_build_array(home_lat,home_lng),'epa',epa_last_outcome)::text v
  from public.development_reports where zip='80547'
union all
select 'community', '80547', (select string_agg(name||'|'||level||'|'||coalesce(county,'')||'|'||coalesce(state,''),' ; ') from public.communities where zip_codes @> array['80547'])
union all
select 'srcmix', '80547', (select string_agg(coalesce(x->>'source_registry_id','(none)')||'='||c, ', ') from (select x->>'source_registry_id' sid, count(*) c from public.development_reports r, jsonb_array_elements(r.sites) x where r.zip='80547' group by 1) t(sid,c) cross join lateral (select null::jsonb x) q)
union all
select 'fail', zip, row_to_json(f)::text from public.app_refresh_failures f where zip='80547' order by 1 limit 6;
