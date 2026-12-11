# Review package: `public.app_projects.stated_size` migration (site PR #3191) — 2026-12-04

**Status: PARKED, NOT APPLIED. Nothing here has been run against production.** Founder approval is required to apply it.
File of record: `docs/app-projects-size-column.sql` (the SQL below is that file, verbatim).

## 1. What it does (one transaction)
1. Adds ONE nullable column `public.app_projects.stated_size jsonb` (no default, no NOT NULL, no index, no trigger, no backfill). Metadata-only; all existing rows read NULL.
   Refuses first if a column of that name already exists with another type; checks afterwards that it is jsonb, nullable, default-free and that 0 rows carry a value.
2. Replaces `public.app_zip_fingerprint(text)` so its `projects` hash excludes the new key (`- 'stated_size'`). Spliced from the LIVE definition; refuses unless
   the live body's md5 is the reviewed `5a127ebadeeb96920728dd8c311ed963`, the anchor occurs exactly once, and removing the exclusion reproduces that md5.
   `CREATE OR REPLACE` keeps owner (postgres), grants (anon, authenticated, service_role, postgres), STABLE, `search_path=public, pg_temp`.
3. `set local lock_timeout = '3s'` and `statement_timeout = '30s'`: if the table is busy it fails fast rather than queueing behind the refresh jobs.
The legacy TEXT column `app_projects.size` is untouched, unused, and must not be written.

## 2. Rollback
- `alter table public.app_projects drop column stated_size;` (safe while nothing reads or writes it).
- Re-create `app_zip_fingerprint` from the pre-change body (md5 `5a127ebadeeb96920728dd8c311ed963`):
```sql
create or replace function public.app_zip_fingerprint(_zip text) returns jsonb language sql stable set search_path to 'public', 'pg_temp' as $function$
  select jsonb_build_object(
    'projects', (select coalesce(sum(('x'||substr(md5((to_jsonb(p.*) - 'id' - 'last_seen_at')::text),1,8))::bit(32)::bigint), 0)
                 from public.app_projects p where p.zip = _zip),
    'changes',  (select coalesce(sum(('x'||substr(md5((to_jsonb(c.*) - 'id' - 'created_at')::text),1,8))::bit(32)::bigint), 0)
                 from public.app_changes c where c.zip = _zip),
    'meta',     (select coalesce(sum(('x'||substr(md5((to_jsonb(m.*) - 'updated_at')::text),1,8))::bit(32)::bigint), 0)
                 from public.app_community_meta m where m.zip = _zip)
  );
$function$;
```
  (Dropping the column alone leaves the fingerprint correct but with a dead exclusion; restore the body for a clean state. Read back `md5(prosrc)` = `5a127eba…`.)

## 3. The fingerprint exclusion, and why
`app_zip_fingerprint` hashes `to_jsonb(p.*)` of every `app_projects` row. `to_jsonb` includes NULL columns, so adding the column would change the `projects`
hash of every ZIP. With the exclusion the hash is byte-identical while the column is NULL.
**TODO (tracked in the SQL file): remove the exclusion deliberately, in its own reviewed migration, when `stated_size` is first backfilled or written.**
Until then it hides a real content change from the fingerprint.

## 4. Callers checked (live database, read 2026-12-04 22:3xZ; repos grepped)
`app_zip_fingerprint(text)`:
- Database: only `app_refresh_sweep(integer)`. It calls it before and after a refresh and passes both to `app_skip_probe_record`, which compares the two within that
  one pass and records skip-probe statistics (`fp_before`/`fp_after` are stored only for a wrong skip, as a diagnostic). No view, cron job, trigger, default, policy or other function uses it.
- Repos: homesignal-site comments and one test (`test/app-refresh-zip-write-only-changed.test.mjs`, `docs/app-refresh-sweep-skip-probe.sql`, `docs/app-refresh-zip-write-only-changed.sql`); nothing in homesignal-ingest.
`app_project_representative(text,text)` (returns `setof app_projects`, body `select p.*`): three callers, all through named columns, none by position or strict row type:
- `app_development_projects_for_zips(text[],text,boolean,text,integer)`
- `app_authoritative_projects_for_zip(text)`
- `geo.n5_zip_projects_markers_at(text,text,text)`
Views checked (`app_coverage_states`, `dc_resident_lineage_ledger`, `v_app_project_companies`, `v_app_project_identity`): no `p.*`, no positional use; their output does not change.
A text scan of every public function body for `to_jsonb(p)`, `row_to_json`, `%rowtype`, `p.*` and `insert into app_projects select` found only `app_zip_fingerprint` and `app_project_representative` themselves. A text scan can miss unusual forms.

## 5. Known side effect (not changed by this migration)
`app_authoritative_projects_for_zip` and `app_development_projects_for_zips` build each project object as `to_jsonb(a.*) || jsonb_build_object(...)`, where `a` is the
representative row. After the migration **each project's JSON gains the key `"stated_size": null`** (and the stored object once backfilled).
Readers using named keys are unaffected. Anything that compares or hashes whole project objects (for example byte-identity checks of published payloads) would see the
new key; I found no such comparison among the callers listed, but did not test downstream consumers in homesignal-ingest (the SEO plane producer reads this reader's output).
**CORRECTION (2026-12-05): `geo.n5_zip_projects_markers_at` does NOT gain the key.** Read from the live body: each project it returns is a fixed `jsonb_build_object` of 12 named
fields (`project_ref, name, type, type_raw, status, submitted_at, date_kind, source_ref, registry_id, impact_score, impact_dimensions`), taken from a lateral subselect that
lists those columns, and each marker is five named fields (`project_ref, marker_seq, lat, lng, marker_rule`). It never uses `to_jsonb(a.*)`. Its only live caller is
`public.app_zip_projects_markers(text,text,boolean)` (Map 1). **Only `app_authoritative_projects_for_zip` and `app_development_projects_for_zips` gain `"stated_size": null`.**
(The comment in the SQL file that wrongly named a third function is corrected in the same push; the guard and the exclusion check read the live function's body, not comment text.)

Consumers checked 2026-12-05, all unaffected by the new key:
- `lib/data.js:969` `projectsByIds` (`select('*')` from `app_projects`): rows go through `normProject` (a copy plus `lens`/`sowhat`/`impact_dimensions`) and three callers
  (`development.html:276`, `dashboard.html:518` via `followingCards`, `properties.html:112`) that read named fields only. No hash, cache key, storage write or whole-row serialization.
- The SEO plane producer (`bluesky/lib/development-seo-plane.mjs`, `scripts/refresh_development_seo_plane.mjs`) reads named fields (`rawEntity`; `factsOf` uses a fixed `PAGE_FACTS` list).
- Site page code reading `app_projects_for_zip` (`lib/data.js:211`, `lib/zip-authoritative.js`) hashes and caches nothing over whole project objects; `gen_zip_pages.py` and `page_semantics.py` do not read these functions.

## 6. Verification to run after apply (read-only)
```sql
select data_type, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='app_projects' and column_name='stated_size';
select count(*) from public.app_projects where stated_size is not null;               -- expect 0 (use a keyed/limited form; a full count timed out under load)
select md5(prosrc) from pg_proc where oid='public.app_zip_fingerprint(text)'::regprocedure;
select public.app_zip_fingerprint('<a known zip>')->'projects';                       -- equal to the value read before applying
```
Apply only in a quiet window, not while a full verifier walk or the n5 build is running.

## 7. The SQL (verbatim `docs/app-projects-size-column.sql`)
```sql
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
```
