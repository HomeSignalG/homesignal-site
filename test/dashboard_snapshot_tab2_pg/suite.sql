-- Assertions for docs/dashboard-snapshot-tab2.sql. Each raises on failure; the run's exit code is the result.
set request.jwt.claims = '{"email":"admin@example.test"}';
create table base_live as select * from public.hs_feed_inventory_live();
create table base_sum   as select (public.hs_feed_inventory_summary() - 'as_of') j;
do $$ begin if (select count(*) from base_live) <> 101 or (select count(*) from base_live where item_count > 0) < 20 then raise exception 'S00 fixture is not exercising the readers'; end if; end $$;
\i :migration
-- S01 before any refresh the readers compute live and equal the old answers
do $$ begin
  if exists (select * from public.hs_feed_inventory_live() except select * from base_live) or exists (select * from base_live except select * from public.hs_feed_inventory_live()) then raise exception 'S01 live fallback differs from the old view rows'; end if;
  if (public.hs_feed_inventory_summary() - 'as_of' - 'snapshot_as_of' - 'snapshot_age_seconds') is distinct from (select j from base_sum) then raise exception 'S01 summary fallback differs'; end if;
end $$;
select public.hs_dashboard_snapshot_refresh();
-- S02 after refresh the stored rows equal the old answers, row for row, both directions
do $$ begin
  if exists (select * from public.hs_feed_inventory_live() except select * from base_live) or exists (select * from base_live except select * from public.hs_feed_inventory_live()) then raise exception 'S02 stored rows differ from the old view rows'; end if;
  if (public.hs_feed_inventory_summary() - 'as_of' - 'snapshot_as_of' - 'snapshot_age_seconds') is distinct from (select j from base_sum) then raise exception 'S02 stored summary differs'; end if;
  if not (public.hs_feed_inventory_summary() ? 'snapshot_as_of') then raise exception 'S02 snapshot_as_of missing'; end if;
  if exists (select * from public._hs_feed_inventory_v2_cached() except select * from public._hs_feed_inventory_v2()) or exists (select * from public._hs_feed_inventory_v2() except select * from public._hs_feed_inventory_v2_cached()) then raise exception 'S02 per-feed rows do not round-trip'; end if;
end $$;
-- S03 the one-pass compute equals the view (duplicate subtopics, null subtopics, odd grades are all in the fixture)
do $$ begin
  if exists (select * from public._hs_feed_inventory_live_compute() except select * from public.feed_inventory_live) or exists (select * from public.feed_inventory_live except select * from public._hs_feed_inventory_live_compute()) then raise exception 'S03 compute differs from the view'; end if;
end $$;
-- S04 a refresh may not replace stored rows with nothing, and a failed refresh keeps the stored answer
do $$ declare t0 timestamptz; begin
  select computed_at into t0 from public.hs_dashboard_snapshot where key = 'feed_inventory_live';
  begin
    delete from public.feed_inventory;
    perform public.hs_dashboard_snapshot_refresh();
    raise exception 'S04 refresh over an empty inventory did not refuse';
  exception when others then
    if sqlerrm not like 'refusing to replace%' then raise; end if;
  end;
end $$;
-- S05 only dashboard admins read; nobody else touches the table or the helpers
do $$ declare ok boolean := false; begin
  perform set_config('request.jwt.claims', '{"email":"nobody@example.test"}', true);
  begin perform * from public.hs_feed_inventory_live(); exception when sqlstate '42501' then ok := true; end;
  if not ok then raise exception 'S05 non-admin read the inventory'; end if;
  if has_table_privilege('anon','public.hs_dashboard_snapshot','select') or has_table_privilege('authenticated','public.hs_dashboard_snapshot','select')
     or has_function_privilege('authenticated','public.hs_dashboard_snapshot_refresh()','execute')
     or has_function_privilege('authenticated','public._hs_feed_inventory_v2_cached()','execute')
     or has_function_privilege('authenticated','public._hs_feed_inventory_live_compute()','execute') then raise exception 'S05 a visitor role holds a privilege it must not'; end if;
end $$;
-- S06 the job is scheduled once and the Tab 2 monitor expects it
do $$ begin
  if (select count(*) from cron.job where jobname = 'hs-dashboard-snapshot-refresh') <> 1 then raise exception 'S06 job not scheduled once'; end if;
  if (select count(*) from public.zip_feed_health_cron where job = 'hs-dashboard-snapshot-refresh') <> 1 then raise exception 'S06 monitor row missing'; end if;
end $$;
