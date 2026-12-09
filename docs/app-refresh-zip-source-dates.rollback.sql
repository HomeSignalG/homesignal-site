-- ROLLBACK of docs/app-refresh-zip-source-dates.sql (PROPOSED, NOT APPLIED). Cuts the one inserted line back out of the live body, restoring the body that was live
-- immediately before the migration (md5 778d18483f3d88e560f0f2c21e9a3464, 29,677 chars; it does NOT restore the 2026-11-19 body, which lacks the 2026-11-27 changes).
-- Two guards: the live body must be exactly the post-migration body (md5 below, by simulation), and removing the line must reproduce exactly the pre-migration body,
-- so it cannot undo anyone else's later change.
begin;
do $undo$
declare
  _post constant text := '23ffbfce17b7fc26c71e0023c2b91382';
  _orig constant text := '778d18483f3d88e560f0f2c21e9a3464';
  _add  constant text := E',\n        ''source_dates'',   el->''source_dates''';
  _def text; _old text;
begin
  select pg_get_functiondef(p.oid) into _def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'app_refresh_zip' and p.pronargs = 1;
  if _def is null then raise exception 'app_refresh_zip(text) not found'; end if;
  if md5(_def) <> _post then raise exception 'live body is not the post-migration body (md5 %, expected %): changed since the migration, re-review', md5(_def), _post; end if;
  if (length(_def) - length(replace(_def, _add, ''))) / length(_add) <> 1 then raise exception 'the source_dates line is not present exactly once'; end if;
  _old := replace(_def, _add, '');
  if md5(_old) <> _orig then raise exception 'body after removal is not the pre-migration body (md5 %, expected %)', md5(_old), _orig; end if;
  execute _old;
end
$undo$;
commit;
