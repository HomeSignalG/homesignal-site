-- Rollback for docs/zip-behavior-snapshot-tab2.sql. ONE transaction. Restores hs_zip_behavior() to the EXACT live body it had
-- before (md5 ed5900fcefc41cfc69946032de510b2b, 2,651 characters, read from production 2026-12-09 and embedded below), puts the
-- dashboard snapshot job back on */10, removes the zip-behavior job, its monitor row, its stored row and its functions, and drops
-- the two columns the migration added. The #3290 objects (table, the two Feed Inventory readers, their job) are NOT touched.
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $do$
declare md text;
begin
  select md5(p.prosrc) into md from pg_proc p where p.oid = 'public.hs_zip_behavior()'::regprocedure;
  if md = 'ed5900fcefc41cfc69946032de510b2b' then raise exception 'hs_zip_behavior already has the original body; nothing to roll back'; end if;
end $do$;

create or replace function public.hs_zip_behavior()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $zb$
declare
  caller_email text := auth.jwt() ->> 'email';
  result       jsonb;
begin
  if caller_email is null
     or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  with zev as (
    -- Prefer the explicit zip_code column; fall back to a ?zip=NNNNN in the URL
    -- so historical events (logged before the column existed) still count.
    select
      coalesce(nullif(e.zip_code, ''), substring(e.page_url from '[?&]zip=([0-9]{5})')) as zip,
      e.session_id, e.event_type, e.created_at
    from public.events e
  ),
  tagged as (
    select * from zev where zip is not null
  ),
  agg as (
    -- Aggregate events per ZIP FIRST (before joining communities) so a ZIP that
    -- belongs to multiple community rows (county + city + zip) is not fanned out.
    select zip,
           count(*)::int                                            as events,
           count(distinct session_id)::int                          as sessions,
           count(*) filter (where event_type = 'signup_intent')::int as signup_intents,
           max(created_at)                                          as last_seen
    from tagged
    group by zip
  ),
  comm as (
    -- One community label per ZIP, most specific level wins (zip > city > county).
    select z.zip,
           (array_agg(c.name   order by case c.level when 'zip' then 0 when 'city' then 1 when 'county' then 2 else 3 end))[1] as community,
           (array_agg(c.county order by case c.level when 'zip' then 0 when 'city' then 1 when 'county' then 2 else 3 end))[1] as county
    from (select distinct zip from agg) z
    join public.communities c on z.zip = any(c.zip_codes)
    group by z.zip
  )
  select jsonb_build_object(
    'generated_at',       now(),
    'total_events',       (select count(*) from public.events),
    'zip_tagged_events',  (select coalesce(sum(events),0) from agg),
    'distinct_zips',      (select count(*) from agg),
    'covered_zips',       (select count(*) from agg a join comm cm on a.zip=cm.zip where cm.community is not null),
    'by_zip', coalesce((select jsonb_agg(row_to_json(t) order by t.events desc, t.zip) from (
        select a.zip,
               coalesce(cm.community,'') as community,
               coalesce(cm.county,'')   as county,
               (cm.community is not null) as covered,
               a.events,
               a.sessions,
               a.signup_intents,
               a.last_seen
        from agg a
        left join comm cm on a.zip = cm.zip
    ) t), '[]'::jsonb)
  ) into result;
  return result;
end;
$zb$;

do $do$
begin
  if md5((select prosrc from pg_proc where oid = 'public.hs_zip_behavior()'::regprocedure)) <> 'ed5900fcefc41cfc69946032de510b2b' then
    raise exception 'hs_zip_behavior rollback did not restore the original body';
  end if;
end $do$;

select cron.unschedule('hs-zip-behavior-snapshot-refresh') where exists (select 1 from cron.job where jobname = 'hs-zip-behavior-snapshot-refresh');
select cron.alter_job((select jobid from cron.job where jobname = 'hs-dashboard-snapshot-refresh'), schedule := '*/10 * * * *')
  where exists (select 1 from cron.job where jobname = 'hs-dashboard-snapshot-refresh');
delete from public.zip_feed_health_cron where job = 'hs-zip-behavior-snapshot-refresh';
update public.zip_feed_health_cron set schedule = '*/10 * * * *' where job = 'hs-dashboard-snapshot-refresh';
delete from public.hs_dashboard_snapshot where key = 'zip_behavior';
drop function if exists public.hs_zip_behavior_snapshot_refresh();
drop function if exists public._hs_zip_behavior_compute();
alter table public.hs_dashboard_snapshot drop column if exists last_attempt_at, drop column if exists last_error;
