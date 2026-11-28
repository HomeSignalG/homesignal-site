-- ONE-STEP ROLLBACK of the legal-ad TOPIC GATE (applied 2026-11-27). NOT RUN.
-- Removes ONLY the topic-gate edit from the CURRENT live app_refresh_zip body, keeping every other session's changes.
-- Fails closed: the gate fragment must appear exactly once.
do $rb$
declare d text; n int;
  new_t constant text := $a$    and (
      -- a tagged legal ad is its own topic (founder 2026-11-27): it satisfies the 12-topic gate; every other gate below still applies
      'local_news' = any(a.tile_tags)
      or (cardinality(a.subtopics) >= 1
          and exists (select 1 from unnest(a.subtopics) s where btrim(coalesce(s, '')) <> ''))
    )
$a$;
  old_t constant text := $a$    and cardinality(a.subtopics) >= 1
    and exists (select 1 from unnest(a.subtopics) s where btrim(coalesce(s, '')) <> '')
$a$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.oid = 'public.app_refresh_zip(text)'::regprocedure;
  insert into public.app_refresh_zip_def_archive(tag, md5, def, archived_at) values ('pre-legal-ad-topic-gate-rollback', md5(d), d, now());
  n := (length(d) - length(replace(d, new_t, ''))) / length(new_t);
  if n <> 1 then raise exception 'topic-gate fragment found % times in the live body; refusing (someone edited it)', n; end if;
  execute replace(d, new_t, old_t);
end
$rb$;
