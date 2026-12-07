-- ============================================================================
-- ZIP EXPANSION, 2026-12-07: 80033 Wheat Ridge and 80465 Morrison, Jefferson County, Colorado.
-- The ZIP page universe goes from 12,751 to 12,753.
-- APPLIED 2026-12-07 19:26Z (founder-authorised, after ingest #1214 merged): registry +2 (80033, 80465 at Gold Master 2.4, workbook sha cf9c2f22), 2 new pages, Jefferson root zip_codes 11 -> 13, guard self-test 12751 -> 12753 (5 of 5 cases pass). Reports built and app_refresh_zip run: 80033 development 355, 80465 development 139, both quality pass.
--
-- Source of truth: homesignal-ingest Gold Master workbook, rows added by
-- scripts/add_gold_master_zips.py from data/local_news_gold_master/
-- added_zips_2026-12-07_jefferson_80033_80465.json (workbook sha256 cf9c2f22…, Gold Master 2.4).
-- APPLY ORDER: the workbook PR (homesignal-ingest) merges FIRST; this file makes production match it.
--
--   ZIP    page                  parent (EXISTING root)
--   80033  Wheat Ridge (80033)   Jefferson County, CO (slug jefferson-county-co)
--   80465  Morrison (80465)      Jefferson County, CO
--
-- Measured 2026-12-07:
--   * USPS (zipcodes 3.0.0): both STANDARD, active; county Jefferson County; 80033 city Wheat Ridge
--     (acceptable city Denver), 80465 city Morrison.
--   * Census ZCTA exists for both (TIGERweb PUMA_TAD_TAZ_UGA_ZCTA layer 1, HTTP 200) and both are in
--     geo.zcta_boundary (read-only db-read run). County shares of the ZCTA polygon against TIGERweb
--     State_County layer 1: 80033 Jefferson 100.0000% (Denver 0.0000%); 80465 Jefferson 100.0000%.
--   * geo.zcta_place_overlap: 80033 Wheat Ridge city 90.05%, Arvada city 2.02%;
--     80465 Dakota Ridge CDP 4.98%, Morrison town 3.67%, Lakewood city 3.67%, Indian Hills CDP 0.90%.
--   * Live registry before: 12,751 rows, md5 fbceba1d42bf56cc59e3d434761b396d; neither ZIP present and
--     neither claimed by any community (read-only db-read run 47872672959). The guard self-test
--     function carries '12751' twice, and no '12750'.
--
-- Order: registry rows, then the pages (enforce_canonical_zip refuses a ZIP not in the registry), then
-- the root's zip_codes, then canonical_zip_guard_selftest's expected count 12751 -> 12753.
-- Fails closed unless the registry outside these ZIPs is exactly the 12,751 set. Re-running is a no-op.
-- Not built through the Tab 14 queue (docs/zip-request-autobuild.sql): nobody requested them there, so
-- they are not recorded in zip_request_builds and verify-zip-universe's expected count is set by the
-- EXPECTED_ZIPS input (see the PR).
-- ============================================================================

do $$
declare
  _zips constant text[] := array['80033','80465'];
  _sha constant text := 'cf9c2f2203dc479b31bcb77ae0322089fa66736b34225379f7750cd79d035bcd';
  _n int; _md5 text; _root uuid; _src text; _new text;
begin
  select count(*), md5(string_agg(zip, ',' order by zip collate "C"))
    into _n, _md5
    from public.canonical_zip_registry where zip <> all(_zips);
  if _n <> 12751 or _md5 <> 'fbceba1d42bf56cc59e3d434761b396d' then
    raise exception 'refusing: the registry outside 80033/80465 is % rows md5 %, expected 12751 / fbceba1d…', _n, _md5;
  end if;

  insert into public.canonical_zip_registry (zip, gold_master_version, workbook_sha256)
  select z, '2.4', _sha from unnest(_zips) z
   where not exists (select 1 from public.canonical_zip_registry r where r.zip = z);

  select id into strict _root from public.communities
   where slug = 'jefferson-county-co' and level = 'county';
  update public.communities set zip_codes = zip_codes || (select array_agg(z) from unnest(_zips) z where not (zip_codes @> array[z]))
   where id = _root and exists (select 1 from unnest(_zips) z where not (zip_codes @> array[z]));

  insert into public.communities (name, county, state, zip_codes, level, parent_id, government_topics, slug)
  select v.n, 'Jefferson', 'CO', array[v.z], 'zip', _root, '{}'::text[], v.s
    from (values ('80033','Wheat Ridge (80033)','wheat-ridge-80033'),
                 ('80465','Morrison (80465)','morrison-80465')) v(z,n,s)
   where not exists (select 1 from public.communities c where c.slug = v.s);

  -- the guard self-test's expected registry size
  select prosrc into _src from pg_proc where oid = 'public.canonical_zip_guard_selftest()'::regprocedure;
  if position('12751' in _src) > 0 then
    if (length(_src) - length(replace(_src, '12751', ''))) / 5 <> 2
       or position($q$expected := '12751';$q$ in _src) = 0
       or position($q$canonical_zip_registry) = 12751);$q$ in _src) = 0 then
      raise exception 'refusing: canonical_zip_guard_selftest does not have the two 12751 anchors expected';
    end if;
    _new := replace(_src, '12751', '12753');
    execute format('create or replace function public.canonical_zip_guard_selftest() returns table '
      || '(case_name text, expected text, blocked boolean, passed boolean, detail text) '
      || 'language plpgsql security definer set search_path = public, pg_temp as %L', _new);
  end if;

  -- post-conditions, read back from the tables
  if (select count(*) from public.canonical_zip_registry) <> 12753 then
    raise exception 'post-check: registry is not 12,753 rows';
  end if;
  if (select count(*) from public.communities c, unnest(c.zip_codes) z where z = any(_zips)) <> 4 then
    raise exception 'post-check: each new ZIP must be claimed by its page and the Jefferson County root';
  end if;
  if exists (select 1 from public.canonical_zip_guard_selftest() where not passed) then
    raise exception 'post-check: canonical_zip_guard_selftest has a failing case';
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- After applying: build each page's development report and materialize it.
-- Centres: the USPS point of each ZIP, which lies inside its own ZCTA (checked against the TIGERweb polygons):
--   80033  39.774, -105.0962      80465  39.6125, -105.1746
--   select net.http_post('https://qwnnmljucajnexpxdgxr.supabase.co/functions/v1/get-address-report',
--     jsonb_build_object('zip','80033','lat',39.774,'lng',-105.0962), '{}'::jsonb,
--     '{"Content-Type":"application/json"}'::jsonb, 120000);
--   then collect the 200 into development_reports, then select public.app_refresh_zip('80033');  (same for 80465)
-- ----------------------------------------------------------------------------
