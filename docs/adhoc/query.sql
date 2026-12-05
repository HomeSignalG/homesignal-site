-- scratch, never merge
select 'registry' k, z zip, (select row_to_json(c)::text from public.canonical_zip_registry c where c.zip=z limit 1) v from unnest(array['80020','80021','80033','80465','80026','80027','80310']) z
union all
select 'communities', z, (select string_agg(name||'|'||level||'|'||coalesce(county,''),' ; ') from public.communities where zip_codes @> array[z]) from unnest(array['80020','80021','80033','80465']) z
union all
select 'devreport', z, (select count(*)::text||' rows' from public.development_reports where zip=z) from unnest(array['80020','80021','80033','80465']) z
union all
select 'meta', z, (select row_to_json(m)::text from public.app_community_meta m where m.zip=z limit 1) from unnest(array['80020','80021']) z
union all
select 'targets', z, (select row_to_json(t)::text from public.dev_refresh_targets t where t.zip=z limit 1) from unnest(array['80020','80021']) z
union all
select 'registry_cols', null, string_agg(column_name,',') from information_schema.columns where table_schema='public' and table_name='canonical_zip_registry'
union all
select 'boundary', z, (select count(*)::text from geo.zcta_boundary b where b.zcta5=z) from unnest(array['80020','80021','80033','80465']) z;
