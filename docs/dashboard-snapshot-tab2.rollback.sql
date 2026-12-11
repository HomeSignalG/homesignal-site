-- Rollback for docs/dashboard-snapshot-tab2.sql. ONE transaction. Restores the two readers to their live-compute bodies
-- (summary: the exact pre-change body, md5 38510997f744864807ff5ec6bce6bbf6; live: md5 fec3a498001ae0857289cbdaa9b82bbb),
-- unschedules the job, removes the monitor row and drops the stored answers.
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $do$
declare def text; newdef text; marker text := 'from public._hs_feed_inventory_v2_cached()'; md text;
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p where p.oid = 'public.hs_feed_inventory_summary()'::regprocedure;
  newdef := replace(def, marker, 'from public._hs_feed_inventory_v2()');
  newdef := replace(newdef, $q$'as_of', now(),
    'snapshot_as_of', (select s.computed_at from public.hs_dashboard_snapshot s where s.key = 'feed_inventory_v2'),
    'snapshot_age_seconds', (select extract(epoch from now() - s.computed_at)::int from public.hs_dashboard_snapshot s where s.key = 'feed_inventory_v2'));$q$, $q$'as_of', now());$q$);
  execute newdef;
  select md5(p.prosrc) into md from pg_proc p where p.oid = 'public.hs_feed_inventory_summary()'::regprocedure;
  if md <> '38510997f744864807ff5ec6bce6bbf6' then raise exception 'summary rollback did not restore the original body (md5 %)', md; end if;
end $do$;

create or replace function public.hs_feed_inventory_live()
returns setof public.feed_inventory_live
language plpgsql security definer set search_path = public as $$
declare caller_email text := auth.jwt() ->> 'email';
begin
  if caller_email is null
     or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query select * from public.feed_inventory_live order by sort;
end $$;

do $do$ begin
  if md5((select prosrc from pg_proc where oid = 'public.hs_feed_inventory_live()'::regprocedure)) <> 'fec3a498001ae0857289cbdaa9b82bbb' then
    raise exception 'hs_feed_inventory_live rollback did not restore the original body'; end if;
end $do$;

select cron.unschedule('hs-dashboard-snapshot-refresh') where exists (select 1 from cron.job where jobname = 'hs-dashboard-snapshot-refresh');
delete from public.zip_feed_health_cron where job = 'hs-dashboard-snapshot-refresh';
drop function if exists public._hs_feed_inventory_v2_cached();
drop function if exists public.hs_dashboard_snapshot_refresh();
drop function if exists public._hs_feed_inventory_live_compute();
drop table if exists public.hs_dashboard_snapshot;
