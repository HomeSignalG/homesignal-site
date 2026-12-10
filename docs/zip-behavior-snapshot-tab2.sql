-- TAB 2 / WEBSITE TAB · "BEHAVIOR BY ZIP" READS A STORED ANSWER, REFRESHED EVERY 15 MINUTES (2026-12-09).
-- STATUS: APPLIED to production 2026-12-10 15:05Z (migration zip_behavior_snapshot_tab2_20261210) on the founder's "apply" for head 691040062ce4e827b09138e53329056d1cd98432.
-- First refresh 835 ms, 13,089 ZIPs; scheduled runs at :08 and :23 succeeded; the dashboard job ran on :14 and :24.
-- ONE transaction (apply_migration). Rollback: docs/zip-behavior-snapshot-tab2.rollback.sql.
-- Follows docs/dashboard-snapshot-tab2.sql (#3290, applied 2026-12-09 14:43Z): same table, same pattern.
--
-- WHY (measured read-only on production 2026-12-09, signed-in role statement_timeout = 8 s):
--   public.hs_zip_behavior() took 36.5 s and 33.2 s on two runs. The whole cost is one join in its `comm` step:
--     from (select distinct zip from agg) z join public.communities c on z.zip = any(c.zip_codes)
--   There is no index that serves `= any(array)`, so Postgres compares every ZIP with every community:
--   13,075 ZIPs x 13,480 communities = 176,226,141 rows removed by the join filter. It grows with ZIPs and communities.
--   (My 2026-12-07 "about 0.6 s" covered only the events grouping, not the whole function; that figure was wrong.)
--
-- WHAT:
--   1. public._hs_zip_behavior_compute(): the same answer, with the community lookup joined on an UNNESTED ZIP list (a hash join).
--      Proved on production read-only in ONE statement (one snapshot of `events`): the whole output equals the live
--      function's, 13,076 ZIP rows, 0 differences each way. It also breaks ties between same-level communities by name,
--      county (before: arbitrary). Measured today: 0 ZIPs have such a tie, so the output does not change.
--   2. Two ADDITIVE columns on public.hs_dashboard_snapshot (#3290): last_attempt_at, last_error.
--   3. public.hs_zip_behavior_snapshot_refresh(): pg_cron job 'hs-zip-behavior-snapshot-refresh' every 15 minutes
--      (:08 :23 :38 :53) stores the result under key 'zip_behavior'. It never runs twice at once (advisory lock), refuses to
--      replace a stored result with an empty one, and on ANY error (a statement timeout included) keeps the previous result
--      and records the error and its time on the row.
--   4. hs_zip_behavior() reads the stored result and adds snapshot_source, snapshot_as_of, snapshot_age_seconds,
--      snapshot_stale (older than 45 minutes = three missed runs), snapshot_error and snapshot_error_at. With no stored
--      result it computes live (about 1-2 s after the fix), never a blank card. Same return type, same keys, same grants.
--   5. The Tab 2 monitor (zip_feed_health_cron) expects the new job.
--   6. OVERLAP FIX for #3290's own job: 'hs-dashboard-snapshot-refresh' fired at :00 :10 ... the same second as
--      'zip-dc-listing' on 14 of 14 runs in 24 h (avg 5.3 s together). It moves to :04 :14 :24 :34 :44 :54. The three refresh
--      jobs then start at different minutes: zip-dc-listing :00 :10 ... (avg 23.9 s, max 35.9 s), dashboard snapshot :04 :14 ...
--      (avg 5.3 s), zip behavior :08 :23 :38 :53, and zip-feed-health-record :55 hourly (avg 5.8 s, max 17.8 s) is cleared by
--      :53 + a few seconds.
--
-- NOT CHANGED: events, communities, every index, the page's data shape for the existing keys, hs_acquisition_live.

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Fail closed: this file was written against these exact live bodies and objects.
do $do$
declare md text;
begin
  select md5(p.prosrc) into md from pg_proc p where p.oid = 'public.hs_zip_behavior()'::regprocedure;
  if md <> 'ed5900fcefc41cfc69946032de510b2b' then
    raise exception 'hs_zip_behavior body changed (md5 %); re-author this migration', md;
  end if;
  select md5(p.prosrc) into md from pg_proc p where p.oid = 'public.hs_dashboard_snapshot_refresh()'::regprocedure;
  if md <> 'f52b1ccf357138fc9d57ae0cf6c0853d' then
    raise exception 'hs_dashboard_snapshot_refresh body changed (md5 %); re-author this migration', md;
  end if;
  if to_regclass('public.hs_dashboard_snapshot') is null then raise exception 'public.hs_dashboard_snapshot is missing (apply #3290 first)'; end if;
  if (select count(*) from cron.job where jobname = 'hs-dashboard-snapshot-refresh' and schedule = '*/10 * * * *') <> 1 then
    raise exception 'job hs-dashboard-snapshot-refresh is not scheduled */10 exactly once';
  end if;
  if exists (select 1 from cron.job where jobname = 'hs-zip-behavior-snapshot-refresh') then raise exception 'zip behavior job already exists'; end if;
end $do$;

-- 1 ── the stored answer gets a visible failure state -----------------------------------------------------------------
alter table public.hs_dashboard_snapshot
  add column if not exists last_attempt_at timestamptz,
  add column if not exists last_error      text;

-- 2 ── the same answer, without the 176-million-comparison join ------------------------------------------------------
create or replace function public._hs_zip_behavior_compute()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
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
    -- One community label per ZIP, most specific level wins (zip > city > county). The ZIP list is UNNESTED so the join
    -- is a hash join on equality instead of `zip = any(array)` against every community. Ties are broken by name, county.
    select z.zip,
           (array_agg(cz.name   order by case cz.level when 'zip' then 0 when 'city' then 1 when 'county' then 2 else 3 end, cz.name, cz.county))[1] as community,
           (array_agg(cz.county order by case cz.level when 'zip' then 0 when 'city' then 1 when 'county' then 2 else 3 end, cz.name, cz.county))[1] as county
    from (select distinct zip from agg) z
    join (select c.name, c.county, c.level, u.zip
            from public.communities c cross join lateral unnest(c.zip_codes) u(zip)) cz on cz.zip = z.zip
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
$$;
revoke all on function public._hs_zip_behavior_compute() from public, anon, authenticated;

-- 3 ── the refresh: never overlaps itself, keeps the last good answer, records its own failure ------------------------
create or replace function public.hs_zip_behavior_snapshot_refresh()
returns jsonb language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := clock_timestamp(); p jsonb; prev_zips int; ms int;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('hs_zip_behavior_snapshot_refresh', 0)) then
    return jsonb_build_object('ok', false, 'skipped', 'another refresh is already running');
  end if;
  begin
    p := public._hs_zip_behavior_compute();
    select (s.payload->>'distinct_zips')::int into prev_zips from public.hs_dashboard_snapshot s where s.key = 'zip_behavior' and s.payload ? 'by_zip';
    if coalesce((p->>'distinct_zips')::int, 0) = 0 and coalesce(prev_zips, 0) > 0 then
      raise exception 'refusing to replace a stored result of % ZIPs with one of none', prev_zips;
    end if;
    ms := (extract(epoch from clock_timestamp() - t0) * 1000)::int;
    insert into public.hs_dashboard_snapshot(key, payload, computed_at, duration_ms, last_attempt_at, last_error)
      values ('zip_behavior', p, now(), ms, now(), null)
      on conflict (key) do update set payload = excluded.payload, computed_at = excluded.computed_at,
        duration_ms = excluded.duration_ms, last_attempt_at = excluded.last_attempt_at, last_error = null;
    return jsonb_build_object('ok', true, 'distinct_zips', p->'distinct_zips', 'ms', ms);
  exception when query_canceled or others then
    -- The previous stored result stays. Only the failure and its time are recorded (a first-ever failure stores an
    -- empty placeholder the reader treats as "no stored result").
    insert into public.hs_dashboard_snapshot(key, payload, computed_at, duration_ms, last_attempt_at, last_error)
      values ('zip_behavior', '{}'::jsonb, 'epoch'::timestamptz, 0, now(), left(sqlerrm, 300))
      on conflict (key) do update set last_attempt_at = now(), last_error = left(sqlerrm, 300);
    return jsonb_build_object('ok', false, 'error', left(sqlerrm, 300));
  end;
end $$;
revoke all on function public.hs_zip_behavior_snapshot_refresh() from public, anon, authenticated;

-- 4 ── the reader (same signature, owner, volatility, search_path and grants as the live function) --------------------
create or replace function public.hs_zip_behavior()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  caller_email text := auth.jwt() ->> 'email';
  v_payload jsonb; v_at timestamptz; v_attempt timestamptz; v_err text; v_found boolean; result jsonb;
begin
  if caller_email is null
     or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select s.payload, s.computed_at, s.last_attempt_at, s.last_error, true
    into v_payload, v_at, v_attempt, v_err, v_found
    from public.hs_dashboard_snapshot s where s.key = 'zip_behavior';

  if coalesce(v_found, false) and v_payload ? 'by_zip' then
    result := v_payload || jsonb_build_object(
      'snapshot_source', 'stored',
      'snapshot_as_of', v_at,
      'snapshot_age_seconds', extract(epoch from now() - v_at)::int,
      'snapshot_stale', (now() - v_at > interval '45 minutes'),
      'snapshot_error', v_err,
      'snapshot_error_at', case when v_err is not null then v_attempt end);
  else
    result := public._hs_zip_behavior_compute() || jsonb_build_object(
      'snapshot_source', 'live',
      'snapshot_as_of', null,
      'snapshot_age_seconds', null,
      'snapshot_stale', false,
      'snapshot_error', v_err,
      'snapshot_error_at', case when v_err is not null then v_attempt end);
  end if;
  return result;
end;
$$;

-- 5 ── schedule, monitor, and the overlap fix ------------------------------------------------------------------------
select cron.schedule('hs-zip-behavior-snapshot-refresh', '8,23,38,53 * * * *', 'select public.hs_zip_behavior_snapshot_refresh()');

select cron.alter_job((select jobid from cron.job where jobname = 'hs-dashboard-snapshot-refresh'), schedule := '4,14,24,34,44,54 * * * *');

insert into public.zip_feed_health_cron(job, schedule, max_age_minutes, owner)
  values ('hs-zip-behavior-snapshot-refresh', '8,23,38,53 * * * *', 45, 'site (Behavior by ZIP stored answer)')
  on conflict (job) do nothing;
update public.zip_feed_health_cron set schedule = '4,14,24,34,44,54 * * * *' where job = 'hs-dashboard-snapshot-refresh';
