-- ROLLBACK for docs/app-refresh-zip-location-approx.sql. NOT APPLIED. A reverse splice (other sessions splice this
-- function too): removes exactly the three added lines and nothing else. Rows already written keep their two extra
-- provenance keys until their next change; they are harmless extra keys, not a defect.
do $rollback$
declare
  d text; n int;
  needle constant text := $n$        -- APPROXIMATE-FROM-PARCEL LABEL (2026-12-11): present only on a record the engine pinned from its own parcel.
        'location_basis',  nullif(el->>'location_basis',''),
        'location_approx', case when el->'location_approx' = 'true'::jsonb then true end,
$n$;
begin
  d := pg_get_functiondef('public.app_refresh_zip(text)'::regprocedure);
  n := (length(d) - length(replace(d, needle, ''))) / length(needle);
  if n <> 1 then raise exception 'rollback refused: label block found % time(s), expected 1', n; end if;
  execute replace(d, needle, '');
end
$rollback$;
