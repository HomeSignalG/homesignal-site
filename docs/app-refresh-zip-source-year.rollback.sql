-- Reverse of docs/app-refresh-zip-source-year.sql: removes the 'source_year' line from app_refresh_zip's provenance. NOT APPLIED.
-- Guard: refuses unless the live body contains the inserted line exactly once. Rows already rewritten keep provenance.source_year until their next refresh.
begin;
do $splice$
declare
  _add constant text := E',\n        ''source_year'',    el->''source_year''';
  _def text; _new text;
begin
  select pg_get_functiondef(p.oid) into _def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'app_refresh_zip' and p.pronargs = 1;
  if (length(_def) - length(replace(_def, _add, ''))) / length(_add) <> 1 then raise exception 'source_year line not present exactly once'; end if;
  _new := replace(_def, _add, '');
  execute _new;
end
$splice$;
commit;
