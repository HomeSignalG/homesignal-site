-- Assertions for docs/zip-behavior-snapshot-tab2.sql. Each raises on failure; psql exits non-zero (ON_ERROR_STOP).
set request.jwt.claims = '{"email":"admin@example.test"}';
create or replace function pg_temp.strip(j jsonb) returns jsonb language sql as $$ select j - 'generated_at' - 'snapshot_source' - 'snapshot_as_of' - 'snapshot_age_seconds' - 'snapshot_stale' - 'snapshot_error' - 'snapshot_error_at' $$;

-- S00 the fixture exercises what it should (a tie, a covered and an uncovered ZIP, url-tagged events)
do $$ declare o jsonb := public._test_orig_zip_behavior(); begin
  if (o->>'distinct_zips')::int < 100 or (o->>'covered_zips')::int >= (o->>'distinct_zips')::int then raise exception 'S00 fixture does not cover the cases'; end if;
  if not exists (select 1 from jsonb_array_elements(o->'by_zip') e where e->>'zip' = '99999' and (e->>'covered')::boolean = false) then raise exception 'S00 uncovered ZIP missing'; end if;
end $$;
create table base_orig as select public._test_orig_zip_behavior() j;
\i :migration

-- S01 before any refresh the reader computes live and equals the ORIGINAL function, whole output, both ways
do $$ declare r jsonb := public.hs_zip_behavior(); b jsonb := (select j from base_orig); begin
  if r->>'snapshot_source' <> 'live' then raise exception 'S01 expected live, got %', r->>'snapshot_source'; end if;
  if pg_temp.strip(r) is distinct from pg_temp.strip(b) then raise exception 'S01 live reader differs from the original function'; end if;
end $$;
select public.hs_zip_behavior_snapshot_refresh();
-- S02 after refresh: stored, as-of visible, not stale, no error, and equal to the original
do $$ declare r jsonb := public.hs_zip_behavior(); b jsonb := (select j from base_orig); begin
  if r->>'snapshot_source' <> 'stored' or r->'snapshot_as_of' = 'null'::jsonb then raise exception 'S02 not stored / no as-of'; end if;
  if (r->>'snapshot_stale')::boolean or r->'snapshot_error' <> 'null'::jsonb then raise exception 'S02 stale or error on a fresh result'; end if;
  if pg_temp.strip(r) is distinct from pg_temp.strip(b) then raise exception 'S02 stored result differs from the original function'; end if;
  if jsonb_array_length(r->'by_zip') <> jsonb_array_length(b->'by_zip') then raise exception 'S02 row count differs'; end if;
end $$;
-- S03 the compute function equals the original, row by row, both directions
do $$ declare c jsonb := public._hs_zip_behavior_compute(); b jsonb := (select j from base_orig); begin
  if exists (select e from jsonb_array_elements(c->'by_zip') e except select e from jsonb_array_elements(b->'by_zip') e)
     or exists (select e from jsonb_array_elements(b->'by_zip') e except select e from jsonb_array_elements(c->'by_zip') e) then
    raise exception 'S03 by_zip rows differ'; end if;
  if pg_temp.strip(c) is distinct from pg_temp.strip(b) then raise exception 'S03 totals differ'; end if;
end $$;
-- S03a a tie between same-level communities resolves to the lower name, county (the original was arbitrary)
begin;
  insert into public.communities(name, county, level, zip_codes) values ('Tie B City','Zeta','city','{98765}'),('Tie A City','Alpha','city','{98765}');
  insert into public.events(event_type, session_id, zip_code) values ('page_view','T1','98765');
  do $$ declare e jsonb; begin
    select x into e from jsonb_array_elements(public._hs_zip_behavior_compute()->'by_zip') x where x->>'zip' = '98765';
    if e->>'community' <> 'Tie A City' or e->>'county' <> 'Alpha' then raise exception 'S03a tie not broken by name, county: %', e; end if;
  end $$;
rollback;
-- S03b the compute no longer compares a ZIP with every community's array
do $$ begin
  if (select prosrc from pg_proc where proname = '_hs_zip_behavior_compute') ~* 'any\s*\(\s*c\.zip_codes' then raise exception 'S03b the quadratic join is back'; end if;
  if (select prosrc from pg_proc where proname = '_hs_zip_behavior_compute') !~* 'unnest\s*\(\s*c\.zip_codes' then raise exception 'S03b the unnested join is missing'; end if;
end $$;

-- S04 a failing refresh keeps the previous result and shows the failure (a rolled-back transaction, so nothing persists)
begin;
  alter table public.events rename column session_id to sid_x;
  do $$ declare res jsonb; r jsonb; b jsonb := (select j from base_orig); begin
    res := public.hs_zip_behavior_snapshot_refresh();
    if (res->>'ok')::boolean then raise exception 'S04 refresh did not report failure'; end if;
    r := public.hs_zip_behavior();
    if r->>'snapshot_error' is null or r->>'snapshot_error_at' is null then raise exception 'S04 failure not visible to the reader'; end if;
    if r->>'snapshot_source' <> 'stored' or pg_temp.strip(r) is distinct from pg_temp.strip(b) then raise exception 'S04 previous good result was not kept'; end if;
  end $$;
rollback;
-- S04b a statement timeout is a failure the refresh records, not a crash (query_canceled is not caught by OTHERS)
do $$ begin
  if (select prosrc from pg_proc where proname = 'hs_zip_behavior_snapshot_refresh') !~* 'when\s+query_canceled\s+or\s+others' then raise exception 'S04b the refresh does not catch a cancelled statement'; end if;
end $$;
-- S05 an empty compute never replaces a stored result (an inline copy of the guard path: no events at all)
begin;
  delete from public.events;
  do $$ declare res jsonb; r jsonb; begin
    res := public.hs_zip_behavior_snapshot_refresh();
    if (res->>'ok')::boolean or res->>'error' not like 'refusing to replace%' then raise exception 'S05 empty result was accepted: %', res; end if;
    r := public.hs_zip_behavior();
    if (r->>'distinct_zips')::int = 0 then raise exception 'S05 stored result was replaced by an empty one'; end if;
  end $$;
rollback;
-- S06 a result older than 45 minutes is flagged stale
begin;
  update public.hs_dashboard_snapshot set computed_at = now() - interval '46 minutes' where key = 'zip_behavior';
  do $$ begin
    if not (public.hs_zip_behavior()->>'snapshot_stale')::boolean then raise exception 'S06 46 minutes old not flagged stale'; end if;
  end $$;
  update public.hs_dashboard_snapshot set computed_at = now() - interval '44 minutes' where key = 'zip_behavior';
  do $$ begin
    if (public.hs_zip_behavior()->>'snapshot_stale')::boolean then raise exception 'S06 44 minutes old flagged stale'; end if;
  end $$;
rollback;
-- S07 only dashboard admins read; nobody else runs the helpers; the reader keeps its grants
do $$ declare ok boolean := false; begin
  perform set_config('request.jwt.claims', '{"email":"nobody@example.test"}', true);
  begin perform public.hs_zip_behavior(); exception when sqlstate '42501' then ok := true; end;
  if not ok then raise exception 'S07 a non-admin read the card'; end if;
  perform set_config('request.jwt.claims', '{"email":"admin@example.test"}', true);
  if has_function_privilege('authenticated','public.hs_zip_behavior_snapshot_refresh()','execute')
     or has_function_privilege('authenticated','public._hs_zip_behavior_compute()','execute')
     or has_function_privilege('anon','public.hs_zip_behavior_snapshot_refresh()','execute')
     or has_function_privilege('anon','public._hs_zip_behavior_compute()','execute') then raise exception 'S07 a visitor role can run a helper'; end if;
  if not has_function_privilege('authenticated','public.hs_zip_behavior()','execute') or has_function_privilege('anon','public.hs_zip_behavior()','execute') then raise exception 'S07 reader grants changed'; end if;
  if has_table_privilege('anon','public.hs_dashboard_snapshot','select') or has_table_privilege('authenticated','public.hs_dashboard_snapshot','select') then raise exception 'S07 the table is readable'; end if;
end $$;
-- S08 jobs and monitor
do $$ begin
  if (select schedule from cron.job where jobname = 'hs-zip-behavior-snapshot-refresh') is distinct from '8,23,38,53 * * * *' then raise exception 'S08 zip behavior job missing'; end if;
  if (select schedule from cron.job where jobname = 'hs-dashboard-snapshot-refresh') is distinct from '4,14,24,34,44,54 * * * *' then raise exception 'S08 dashboard job not moved'; end if;
  if (select count(*) from public.zip_feed_health_cron where job = 'hs-zip-behavior-snapshot-refresh' and max_age_minutes = 45) <> 1 then raise exception 'S08 monitor row missing'; end if;
end $$;
-- S09 the refresh jobs never start in the same minute (expands */n and comma lists)
create or replace function pg_temp.minutes(s text) returns int[] language sql as $$
  select case when split_part(s,' ',1) like '*/%' then (select array_agg(m) from generate_series(0,59,split_part(split_part(s,' ',1),'/',2)::int) m)
              else string_to_array(split_part(s,' ',1), ',')::int[] end $$;
do $$ declare a record; b record; begin
  for a in select jobname, schedule from cron.job where jobname in ('hs-dashboard-snapshot-refresh','hs-zip-behavior-snapshot-refresh','zip-dc-listing','zip-feed-health-record') loop
    for b in select jobname, schedule from cron.job where jobname in ('hs-dashboard-snapshot-refresh','hs-zip-behavior-snapshot-refresh','zip-dc-listing','zip-feed-health-record') and jobname > a.jobname loop
      if pg_temp.minutes(a.schedule) && pg_temp.minutes(b.schedule) then raise exception 'S09 % and % start in the same minute', a.jobname, b.jobname; end if;
    end loop;
  end loop;
end $$;
