-- app_refresh_zip carries the record's SOURCE YEAR (the publisher's own programme year, e.g. SDDOT FiscalYear) into app_projects.provenance.
-- STATUS: PROPOSED, FOR REVIEW. NOT APPLIED. Written from a read-only pg_get_functiondef of the live function (2026-12-10); nothing was executed against production.
--
-- FOUNDER REQUEST 2026-12-10: "store [FiscalYear] in a year column on the stored rows". This stores it as `provenance.source_year` (no DDL, same shape as the
--   applied source_dates splice) so the distribution can be read with: select registry_id, provenance->>'source_year', count(*) from public.app_projects
--   where registry_id like 'sd-stip%' group by 1,2. A real column would need an ALTER TABLE plus every INSERT/UPDATE/compare list in this 29 KB function
--   (nine type_raw sites); say so if a column is wanted and it will be a separate change.
--
-- WHAT IT CHANGES: exactly one thing. The development statement's provenance jsonb_build_object gains
--     'source_year',    el->'source_year'
--   after the existing 'source_dates' line (jsonb_strip_nulls drops it when a site has none, so every record without a source year keeps byte-identical provenance).
--   `el` is one element of development_reports.sites; the arcgis connector emits `source_year` when the registry entry maps `column_map.source_year`
--   (sources/source-year.ts; the seven sd-stip-* entries map FiscalYear). The engine change must be deployed first, or the key is simply absent.
--
-- READ-ONLY EVIDENCE (live, 2026-12-10): public.app_refresh_zip pg_get_functiondef md5 f699b4abfc42fba7716ceb37fe19d0ee, 29,763 chars; the anchor below occurs exactly
--   once; 'source_year' occurs 0 times. The write-only-changed compare list includes app_projects.provenance, so a row whose provenance gains source_year is rewritten
--   ONCE on its ZIP's next refresh (last_seen_at then moves for that row; no other column). The ledger does not read provenance (dev_change_facts names no provenance).
--
-- SAFETY: spliced from the LIVE body inside one transaction; refuses unless (1) the live body still has the md5 above, (2) the anchor occurs exactly once,
--   (3) the new body contains the new line exactly once and, with it cut back out, reproduces the old md5. Never a retyped replay (CLAUDE.md claims rule 7).
-- ROLLBACK: docs/app-refresh-zip-source-year.rollback.sql (reverse splice).
begin;
do $splice$
declare
  _expect constant text := 'f699b4abfc42fba7716ceb37fe19d0ee';
  _anchor constant text := $a$'source_dates',   el->'source_dates'$a$;
  _add    constant text := E',\n        ''source_year'',    el->''source_year''';
  _def text; _new text; _n int;
begin
  select pg_get_functiondef(p.oid) into _def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'app_refresh_zip' and p.pronargs = 1;
  if _def is null then raise exception 'app_refresh_zip(text) not found'; end if;
  if md5(_def) <> _expect then raise exception 'app_refresh_zip changed since review (md5 %, expected %): re-review before applying', md5(_def), _expect; end if;
  _n := (length(_def) - length(replace(_def, _anchor, ''))) / length(_anchor);
  if _n <> 1 then raise exception 'anchor occurs % times (expected 1)', _n; end if;
  _new := replace(_def, _anchor, _anchor || _add);
  if (length(_new) - length(replace(_new, _add, ''))) / length(_add) <> 1 then raise exception 'splice did not insert exactly once'; end if;
  if md5(replace(_new, _add, '')) <> _expect then raise exception 'cutting the insertion out does not reproduce the reviewed body'; end if;
  execute _new;
end
$splice$;
commit;
