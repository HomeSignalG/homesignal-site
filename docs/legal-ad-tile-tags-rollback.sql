-- ONE-STEP ROLLBACK of the legal-ad TILE TAGS splice (applied 2026-11-27). NOT RUN.
-- Removes ONLY the three legal-ad edits from the CURRENT live app_refresh_zip body and keeps everything else
-- other sessions have since changed (verified_on, notice window, ...). It never restores an old md5.
-- Fails closed: each legal-ad fragment must appear exactly once or nothing is changed.
-- Independent of docs/legal-ad-topic-gate-rollback.sql (either order; the gate rollback also drops its tile_tags reference).
-- The tile_tags column, the 31 tags and legal_notice_review are additive and stay.
do $rb$
declare
  d text; n int; i int;
  -- (legal-ad text, original text) pairs, exactly as spliced
  new_t text[] := array[
    $a$    and (a.pipeline_type = 'government_notice'
         or ('government_notices' = any(a.tile_tags) and a.pipeline_type = 'news' and public.alert_geo_displayable(a)))
$a$,
    $a$nullif(case when a.category = 'local_news' then '' else a.category end,'')$a$,
    $a$    and not exists (select 1 from public.app_changes ac where ac.zip=_zip and ac.source_ref = a.source_url
                    and not (ac.category = 'Government & civic' and 'government_notices' = any(a.tile_tags)))
$a$];
  old_t text[] := array[
    $a$    and a.pipeline_type = 'government_notice'
$a$,
    $a$nullif(a.category,'')$a$,
    $a$    and not exists (select 1 from public.app_changes ac where ac.zip=_zip and ac.source_ref = a.source_url)
$a$];
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.oid = 'public.app_refresh_zip(text)'::regprocedure;
  insert into public.app_refresh_zip_def_archive(tag, md5, def, archived_at) values ('pre-legal-ad-tile-tags-rollback', md5(d), d, now());
  for i in 1..array_length(new_t,1) loop
    n := (length(d) - length(replace(d, new_t[i], ''))) / length(new_t[i]);
    if n <> 1 then raise exception 'legal-ad fragment % found % times in the live body; refusing (someone edited it)', i, n; end if;
    d := replace(d, new_t[i], old_t[i]);
  end loop;
  if position('government_notices' in d) > 0 and position($a$any(a.tile_tags)$a$ in d) > 0 and position('a tagged legal ad is its own topic' in d) = 0 then
    raise exception 'tile_tags references remain outside the legal-ad fragments; refusing'; end if;
  execute d;
end
$rb$;
