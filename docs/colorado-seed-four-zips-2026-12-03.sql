-- ============================================================================
-- COLORADO: seed development_reports for 80021, 80026, 80027, 80310
-- PREPARED 2026-12-03, NOT APPLIED. Do not run until a founder says so.
-- Apply AFTER `deploy-edge-functions` has shipped the new CO registry entries,
-- or the first read of these ZIPs will not include them (it only costs a later refresh).
--
-- WHY: the Colorado chip-coverage audit found these four ZIPs with a ZIP page but no
-- development_reports row, so no development record could ever reach them.
-- CENTROIDS: pinned to the zipcodes PyPI v3.0.0 offline USPS dataset (CLAUDE.md 7.1,
-- "never guess a ZIP centroid"), read 2026-12-03 from that package:
--   80021 Broomfield (Jefferson)  39.8854, -105.1139  STANDARD
--   80026 Lafayette  (Boulder)    39.9980, -105.0963  STANDARD
--   80027 Louisville (Boulder)    39.9789, -105.1456  STANDARD
--   80310 Boulder    (Boulder)    40.0150, -105.2705  UNIQUE (University of Colorado)
-- 80310 is a UNIQUE (single-institution) ZIP; the Census ZCTA exists, so Map 1 can still
-- draw it by polygon. Census ZCTA internal points differ by under 0.5 km and are NOT used.
--
-- GUARDS: refuses (changes nothing) unless every ZIP is in canonical_zip_registry and none
-- already has a row. Idempotent: the upsert never replaces a row that has content with an
-- empty response. Write path is the existing one (pg_net -> get-address-report -> upsert),
-- the same shape as docs/colorado-development-reports-seed.sql.
-- ============================================================================

-- 0) Guard --------------------------------------------------------------------
do $$
declare n int; m int;
begin
  select count(*) into n from public.canonical_zip_registry
   where zip in ('80021','80026','80027','80310');
  if n <> 4 then raise exception 'expected all 4 ZIPs in canonical_zip_registry, found %', n; end if;
  select count(*) into m from public.development_reports
   where zip in ('80021','80026','80027','80310');
  if m <> 0 then raise exception '% of the 4 ZIPs already have a development_reports row; nothing to seed', m; end if;
end $$;

-- 1) FIRE the engine for the four ZIPs (wait ~3 minutes before step 2) ------------
select count(net.http_post(
  'https://qwnnmljucajnexpxdgxr.supabase.co/functions/v1/get-address-report',
  jsonb_build_object('zip', v.zip, 'lat', v.lat, 'lng', v.lng),
  '{}'::jsonb, '{"Content-Type":"application/json"}'::jsonb, 120000)) as fired
from (values ('80021',39.8854,-105.1139),('80026',39.9980,-105.0963),
             ('80027',39.9789,-105.1456),('80310',40.0150,-105.2705)) as v(zip,lat,lng);

-- 2) COLLECT the 200s (transient-safe upsert) -----------------------------------------
insert into public.development_reports (zip, home_lat, home_lng, counts, sites, paywall, source_vintage, refreshed_at)
select (j->>'zip'), (j->'home'->>'lat')::float8, (j->'home'->>'lng')::float8, j->'counts', j->'sites',
       coalesce((j->>'paywall')::bool,false),
       'zipcodes PyPI v3.0.0 centroid; get-address-report ZIP mode; Colorado four-ZIP seed 2026-12-03',
       now()
from (
  select distinct on ((content::jsonb->>'zip')) content::jsonb j
  from net._http_response resp
  where resp.status_code = 200 and left(ltrim(resp.content),1)='{'
    and (content::jsonb->>'zip') in ('80021','80026','80027','80310')
    and resp.created > now() - interval '25 minutes'
  order by (content::jsonb->>'zip'), resp.created desc
) r
on conflict (zip) do update set
  home_lat=excluded.home_lat, home_lng=excluded.home_lng, counts=excluded.counts,
  sites=excluded.sites, paywall=excluded.paywall, source_vintage=excluded.source_vintage,
  refreshed_at=excluded.refreshed_at
where jsonb_array_length(excluded.sites) > 0 or jsonb_array_length(public.development_reports.sites) = 0;

-- 3) MATERIALIZE the four pages only ---------------------------------------------
select public.app_refresh_zip(z) from unnest(array['80021','80026','80027','80310']) z;

-- 4) VERIFY (expected: 4 rows, 0 sites without a record link) ---------------------
--   select zip, jsonb_array_length(sites) n,
--          (select count(*) from jsonb_array_elements(sites) s where coalesce(s->>'record_url',s->>'url','')='') unsourced
--     from public.development_reports where zip in ('80021','80026','80027','80310');
