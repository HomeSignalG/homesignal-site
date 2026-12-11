-- PARKED, NOT APPLIED (2026-12-11). Carries the engine's "approximate, from parcel" label from the cached report site
-- into app_projects.provenance, so a record pinned from its own tax lot is labelled in the database, not only in the
-- engine's response. A SPLICE of the live body (never retyped), fail-closed on its md5 and on the needle count.
--
-- WHAT IT CHANGES: the DEVELOPMENT insert's provenance object gains two keys, after 'geo_precision':
--     'location_basis'  = el->>'location_basis'            (e.g. parcel_interior_point, parcel_centroid, parcel_portion_in_zip)
--     'location_approx' = true only when el.location_approx is the JSON boolean true
-- jsonb_strip_nulls drops a key whose value is null, so a record that carries neither gets a provenance that is
-- BYTE-IDENTICAL to today's. The write-only-changed anti-join (docs/app-refresh-zip-write-only-changed.sql) therefore
-- skips every such row: no rewrite, no WAL. Only a record that carries the label is written, once.
-- NOT CHANGED: the facility insert, every column, every other provenance key, the reaper, the grants, the signature.
-- ADDITIVE AND NON-DESTRUCTIVE: no column added, no row deleted, no existing key altered. provenance is read by
-- named key everywhere; a consumer that does not name the new keys cannot see them.
--
-- MEASURED 2026-12-11 over development_reports.sites (read-only): 16,368 cached sites carry location_approx=true
--   nj-dca-construction-permits 15,886 parcel_centroid + 222 parcel_portion_in_zip (387 ZIPs)
--   deschutes-county-cdd-permits 259 parcel_interior_point (5 ZIPs)
--   tillamook-county-land-use-cases 1 parcel_portion_in_zip (1 ZIP)
--   0 sites carry location_basis without location_approx. So applying this labels those ~16,400 rows as each ZIP is
--   next refreshed (about every 53 hours), NOT only Deschutes. No page reads the label yet.
-- Live body at authoring: md5(pg_get_functiondef) f699b4abfc42fba7716ceb37fe19d0ee; the needle occurs exactly once.
-- ARCHIVED FIRST: public.app_refresh_zip_def_archive, tag 'pre-location-approx-20261211'.
-- ROLLBACK: docs/app-refresh-zip-location-approx.rollback.sql (a reverse splice, so it never undoes other sessions' work).

do $splice$
declare
  v_expected_md5 constant text := 'f699b4abfc42fba7716ceb37fe19d0ee';
  d text; d0 text; n int;
  needle constant text := $n$        'geo_precision',  nullif(el->>'geo_precision',''),
        'canonical_addr', nullif(el->>'canonical_addr',''),
$n$;
  repl constant text := $n$        'geo_precision',  nullif(el->>'geo_precision',''),
        -- APPROXIMATE-FROM-PARCEL LABEL (2026-12-11): present only on a record the engine pinned from its own parcel.
        'location_basis',  nullif(el->>'location_basis',''),
        'location_approx', case when el->'location_approx' = 'true'::jsonb then true end,
        'canonical_addr', nullif(el->>'canonical_addr',''),
$n$;
begin
  d := pg_get_functiondef('public.app_refresh_zip(text)'::regprocedure);
  d0 := d;
  if md5(d) <> v_expected_md5 then
    raise exception 'live app_refresh_zip md5 is % (authored against %): re-read the live body and re-run', md5(d), v_expected_md5;
  end if;
  if position('APPROXIMATE-FROM-PARCEL LABEL' in d) > 0 then
    raise exception 'app_refresh_zip already carries the parcel label; nothing to do';
  end if;
  n := (length(d) - length(replace(d, needle, ''))) / length(needle);
  if n <> 1 then
    raise exception 'splice refused: needle found % time(s), expected 1', n;
  end if;
  d := replace(d, needle, repl);
  if position('APPROXIMATE-FROM-PARCEL LABEL' in d) = 0 then raise exception 'splice did not take'; end if;
  -- post-conditions: the facility insert is untouched (its geo_precision line is followed by refreshed_at, not canonical_addr)
  if (length(d) - length(replace(d, '''location_approx''', ''))) / length('''location_approx''') <> 1 then
    raise exception 'expected the label exactly once';
  end if;
  insert into public.app_refresh_zip_def_archive (tag, md5, def) values ('pre-location-approx-20261211', md5(d0), d0);
  execute d;
end
$splice$;
