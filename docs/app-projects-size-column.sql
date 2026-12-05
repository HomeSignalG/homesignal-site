-- PARKED. NOT APPLIED. Founder asked for the SQL to be shown first (2026-12-04).
--
-- Adds ONE nullable column, stated_size, to public.app_projects to hold a record's STATED size (what its source says about acres, lots, units,
-- floor area or stories), as the connectors now emit it (sources/size-field.ts). Nothing else changes:
--   * no existing row is touched: a column added without a default is a metadata-only change, so all existing rows read NULL;
--   * no default, no NOT NULL, no index, no trigger, no backfill, no change to any function or view;
--   * nothing reads or writes the column yet (the materializer and the score reader are separate, later, approved changes).
--
-- Shape of the value (jsonb object; every number is already in the unit its key names, because the registry convention fixes the unit):
--   { "acres": 37, "lots": 262, "units": 4, "sqft": 3598, "stories": 2,
--     "scope": "project",                                   -- present only with acres: project | parcel | parent_tract
--     "fields": { "acres": "gross_site_area_acres", ... } }  -- the publisher column each number came from
-- Only quantities the source states are present; 0 and null are NOT STATED and are absent, never zero. The scorer
-- (homesignal-ingest bluesky/lib/size-normalize.mjs) re-checks scope and plausibility when it reads this.
--
-- ALSO IN THIS FILE (founder, 2026-12-04): public.app_zip_fingerprint(text) hashes to_jsonb(p.*) of every app_projects row, and to_jsonb
-- includes NULL columns, so merely adding stated_size would change every ZIP's `projects` fingerprint. It is excluded (`- 'stated_size'`) in the
-- same transaction, so the hash is byte-identical while the column is null. The only caller is public.app_refresh_sweep(integer), which compares
-- the fingerprint before and after a refresh (skip probe); nothing stores it across the change.
--   TODO(size-backfill): REMOVE THE EXCLUSION DELIBERATELY when stated_size is first backfilled/written, in its own reviewed migration.
--   Until then it hides a real content change from the fingerprint. Tracked by the guard below: the exclusion is the ONLY edit to the function.
--
-- ALSO KNOWN (not changed here): app_authoritative_projects_for_zip and app_development_projects_for_zips emit `to_jsonb(a.*) || ...` of the
-- representative row, so their per-project JSON objects gain a `"stated_size": null` key. Named-key readers are unaffected.
-- geo.n5_zip_projects_markers_at (Map 1's reader, via app_zip_projects_markers) does NOT gain it: it builds a fixed set of 12 named fields.
--
-- ROLLBACK: alter table public.app_projects drop column stated_size;   (safe while nothing reads it)
--           and re-create app_zip_fingerprint from the pre-change body md5 5a127ebadeeb96920728dd8c311ed963 (kept in the guard below).

begin;
set local lock_timeout = '3s';        -- if the table is busy, fail fast instead of queueing behind (and blocking) the refresh jobs
set local statement_timeout = '30s';

-- NOTE: app_projects already has a legacy TEXT column called `size`. IT IS UNUSED AND MUST NOT BE WRITTEN (founder, 2026-12-04): always NULL, still
-- written as NULL by app_refresh_zip and read for display by lib/data.js and development.html. It is left exactly as it is. The new column is named stated_size so the two never collide.
-- guard: refuse if a column called stated_size already exists with a different type
do $$
declare t text;
begin
  select data_type into t from information_schema.columns where table_schema = 'public' and table_name = 'app_projects' and column_name = 'stated_size';
  if t is not null and t <> 'jsonb' then raise exception 'public.app_projects.stated_size already exists as %, refusing', t; end if;
end $$;

alter table public.app_projects add column if not exists stated_size jsonb;
comment on column public.app_projects.stated_size is
  'The record''s stated size as its source publishes it (acres, lots, units, sqft, stories; scope for acres; fields = source columns). NULL = the source states none. Never a default or a zero. Written by app_refresh_zip from the connector''s size field.';

-- post-condition: the column exists, is jsonb and nullable, and no existing row was given a value
do $$
declare c record; n bigint;
begin
  select data_type, is_nullable, column_default into c from information_schema.columns where table_schema = 'public' and table_name = 'app_projects' and column_name = 'stated_size';
  if c.data_type is distinct from 'jsonb' or c.is_nullable <> 'YES' or c.column_default is not null then raise exception 'stated_size column is not jsonb, nullable and default-free'; end if;
  select count(*) into n from public.app_projects where stated_size is not null;
  if n <> 0 then raise exception '% existing rows carry a size value; expected none', n; end if;
end $$;

-- app_zip_fingerprint: exclude stated_size from the projects hash. Spliced from the LIVE definition (never retyped); refuses unless the live body is
-- the one reviewed (md5 of prosrc, read 2026-12-04) and the anchor occurs exactly once. CREATE OR REPLACE keeps owner, grants and attributes.
do $$
declare d text; nd text; src text;
begin
  select pg_get_functiondef(p.oid), p.prosrc into d, src from pg_proc p where p.oid = 'public.app_zip_fingerprint(text)'::regprocedure;
  if md5(src) <> '5a127ebadeeb96920728dd8c311ed963' then raise exception 'app_zip_fingerprint body changed (md5 %); re-review before applying', md5(src); end if;
  if (length(d) - length(replace(d, '- ''last_seen_at'')::text)', ''))) / length('- ''last_seen_at'')::text)') <> 1 then raise exception 'anchor not found exactly once'; end if;
  nd := replace(d, '- ''last_seen_at'')::text)', '- ''last_seen_at'' - ''stated_size'')::text)');
  execute nd;
  select prosrc into src from pg_proc where oid = 'public.app_zip_fingerprint(text)'::regprocedure;
  if position('- ''last_seen_at'' - ''stated_size''' in src) = 0 then raise exception 'exclusion not applied'; end if;
  -- the exclusion is the only change: removing it reproduces the reviewed body
  if md5(replace(src, ' - ''stated_size''', '')) <> '5a127ebadeeb96920728dd8c311ed963' then raise exception 'unexpected difference beyond the exclusion'; end if;
end $$;
commit;

-- READ-ONLY PRE-CHECK to run BEFORE applying (not part of the transaction above): anything that returns the whole row type
-- would gain a key. It should list only the functions you expect.
--   select p.oid::regprocedure from pg_proc p join pg_type t on t.oid = p.prorettype
--   where t.typrelid = 'public.app_projects'::regclass or (t.typelem <> 0 and (select typrelid from pg_type where oid = t.typelem) = 'public.app_projects'::regclass);
--   select c.relname from pg_depend d join pg_rewrite r on r.oid = d.objid join pg_class c on c.oid = r.ev_class
--   where d.refobjid = 'public.app_projects'::regclass and c.relkind = 'v' and c.relname !~ '^pg_';
-- Optional follow-up, deliberately NOT included (founder asked for one column): a shape check such as
--   check (stated_size is null or (jsonb_typeof(stated_size) = 'object' and stated_size - array['acres','lots','units','sqft','stories','scope','fields'] = '{}'::jsonb)) not valid
