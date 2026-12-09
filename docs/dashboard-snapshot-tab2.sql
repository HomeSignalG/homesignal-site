-- TAB 2 · THE FEED INVENTORY CARDS READ A STORED ANSWER, REFRESHED EVERY 10 MINUTES (2026-12-09).
-- STATUS: APPLIED 2026-12-09 14:43Z (founder: "Apply, for head SHA 75f45f7e…"), migration `dashboard_snapshot_tab2_20261209`, run from this file
-- as merged in #3290 (only this comment block differs from what ran). Read back: summary body md5 72d52c88…, job 131 `*/10 * * * *` active, table RLS on with no
-- anon/authenticated grants; first refresh 14:43:46Z (101 + 3,307 rows), scheduled refreshes 14:50 and 15:00 both succeeded; Feed Inventory rows equal the
-- old view (0 differences each way). A replay is refused by the md5 guard below, by design.
-- ONE transaction (apply_migration). Rollback: docs/dashboard-snapshot-tab2.rollback.sql.
--
-- WHY (measured read-only on production 2026-12-07/09, signed-in role statement_timeout = 8 s):
--   * view feed_inventory_live: for each of its 101 rows it scans the whole alerts table (476 MB, ~200k rows) ->
--     ~11.9 s, 3.3 M buffer reads per call.
--   * _hs_feed_inventory_v2(): ~4.6 s per call, and hs_feed_inventory_summary() calls it FIVE times (~23 s).
--   Both grow with the number of alerts / feeds / communities, i.e. with every ZIP page added.
--
-- WHAT:
--   1. public._hs_feed_inventory_live_compute(): the same 101 rows, built from ONE scan of alerts and hash joins
--      (about 0.4 s warm, ~30x less work). Row-for-row identical to the view (proved: 101 rows, 0 differences both ways).
--   2. public.hs_dashboard_snapshot: a tiny table, one row per key, each with computed_at and duration_ms.
--   3. public.hs_dashboard_snapshot_refresh(): pg_cron job 'hs-dashboard-snapshot-refresh' every 10 minutes recomputes
--      both answers (inventory rows, v2 rows) once and stores them. It REFUSES to overwrite a non-empty answer
--      with an empty one, and it raises on any error, so a failing refresh leaves the previous answer in place and
--      shows up as a failed cron run.
--   4. hs_feed_inventory_live() reads the stored rows; hs_feed_inventory_summary() reads the stored v2 rows once.
--      Same return types, same keys. The summary gains two ADDITIVE keys: snapshot_as_of, snapshot_age_seconds.
--      If no stored row exists yet, both readers compute live (never a blank card).
--   5. The existing Tab 2 monitor (zip_feed_health_cron) is told to expect the job, so "refresh stopped" becomes a finding.
--
-- NOT CHANGED: the view feed_inventory_live, _hs_feed_inventory_v2(), the page, every grant on the two reader functions.
-- hs_zip_behavior() and hs_acquisition_live() are deliberately NOT included: measured alone they take ~0.6 s and ~0.3 s;
-- they time out only while these two scans are running. Re-measure them after this applies.

-- Fail fast instead of queueing behind a lock: the whole migration gives up after 5 s of waiting for any lock, and after
-- 60 s of running, rolling everything back. (SET LOCAL lasts only for this transaction.)
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- 1 ── one-pass compute --------------------------------------------------------------------------------------------
create or replace function public._hs_feed_inventory_live_compute()
returns setof public.feed_inventory_live
language sql stable security definer set search_path = public as $$
  with ar as materialized (
    select a.category, a.pipeline_type, a.subtopics, a.quality_grade, a.published_at
    from public.alerts a
    where a.pipeline_type = 'government_notice'
       or a.category in ('local_news', 'global_best_practices', 'emerging_technology')
  ), ex as materialized (
    select a.category, u.t, a.quality_grade, a.published_at
    from ar a cross join lateral (select distinct t from unnest(a.subtopics) t) u
    where a.category in ('local_news', 'global_best_practices', 'emerging_technology')
  ), am as (
    select c.sort, c.tile, a.quality_grade, a.published_at
    from ar a join public.feed_inventory c
      on c.tile = 'Government Notices' and a.pipeline_type = 'government_notice' and a.category = c.topic
    union all
    select c.sort, c.tile, e.quality_grade, e.published_at
    from ex e join public.feed_inventory c
      on c.topic = e.t
     and c.tile = case e.category when 'local_news' then 'Local News'
                                  when 'global_best_practices' then 'Global Best Practices'
                                  else 'Emerging Technologies' end
  ), al as (
    select sort,
      count(*) filter (where tile <> 'Global Best Practices' or quality_grade = any (array['BEST', 'MEDIUM'])) as item_count,
      max(published_at) filter (where tile <> 'Global Best Practices' or quality_grade = any (array['BEST', 'MEDIUM'])) as last_published,
      jsonb_build_object('BEST', count(*) filter (where quality_grade = 'BEST'),
        'MEDIUM', count(*) filter (where quality_grade = 'MEDIUM'),
        'LOW', count(*) filter (where quality_grade = 'LOW'),
        'REJECT', count(*) filter (where quality_grade = 'REJECT'),
        'ungraded', count(*) filter (where quality_grade is null or quality_grade <> all (array['BEST', 'MEDIUM', 'LOW', 'REJECT']))) as grade_breakdown
    from am group by sort
  ), mt as (
    select c.sort, count(m.category) as item_count, max(m.meeting_date) as last_published
    from public.feed_inventory c left join public.meetings m on m.category = c.topic
    where c.tile = 'Upcoming Meetings' group by c.sort
  )
  select c.sort, c.tile, c.topic, c.sources, c.url, c.grade_policy,
    case when c.tile = 'Upcoming Meetings' then mt.last_published else al.last_published end,
    case when c.tile = 'Upcoming Meetings' then coalesce(mt.item_count, 0::bigint) else coalesce(al.item_count, 0::bigint) end,
    case when c.tile = 'Upcoming Meetings' then '{}'::jsonb
         else coalesce(al.grade_breakdown, '{"BEST":0,"LOW":0,"MEDIUM":0,"REJECT":0,"ungraded":0}'::jsonb) end
  from public.feed_inventory c
  left join al on al.sort = c.sort
  left join mt on mt.sort = c.sort;
$$;
revoke all on function public._hs_feed_inventory_live_compute() from public, anon, authenticated;

-- 2 ── the stored answers ------------------------------------------------------------------------------------------
create table if not exists public.hs_dashboard_snapshot (
  key         text primary key,
  payload     jsonb       not null,
  computed_at timestamptz not null,
  duration_ms integer     not null
);
alter table public.hs_dashboard_snapshot enable row level security;
revoke all on public.hs_dashboard_snapshot from public, anon, authenticated;

-- 3 ── the refresh ------------------------------------------------------------------------------------------------
create or replace function public.hs_dashboard_snapshot_refresh()
returns jsonb language plpgsql security definer set search_path = public as $$
declare t0 timestamptz; p jsonb; prev int; out jsonb := '{}'::jsonb;
begin
  -- 3a · feed inventory rows (the Feed Inventory card)
  t0 := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort), '[]'::jsonb) into p from public._hs_feed_inventory_live_compute() x;
  select jsonb_array_length(payload) into prev from public.hs_dashboard_snapshot where key = 'feed_inventory_live';
  if jsonb_array_length(p) = 0 and coalesce(prev, 0) > 0 then
    raise exception 'refusing to replace % stored feed inventory rows with none', prev;
  end if;
  insert into public.hs_dashboard_snapshot(key, payload, computed_at, duration_ms)
    values ('feed_inventory_live', p, now(), (extract(epoch from clock_timestamp() - t0) * 1000)::int)
    on conflict (key) do update set payload = excluded.payload, computed_at = excluded.computed_at, duration_ms = excluded.duration_ms;
  out := out || jsonb_build_object('feed_inventory_live', jsonb_array_length(p));

  -- 3b · per-feed inventory rows (the summary card)
  t0 := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(v) order by v.feed_id), '[]'::jsonb) into p from public._hs_feed_inventory_v2() v;
  select jsonb_array_length(payload) into prev from public.hs_dashboard_snapshot where key = 'feed_inventory_v2';
  if jsonb_array_length(p) = 0 and coalesce(prev, 0) > 0 then
    raise exception 'refusing to replace % stored per-feed rows with none', prev;
  end if;
  insert into public.hs_dashboard_snapshot(key, payload, computed_at, duration_ms)
    values ('feed_inventory_v2', p, now(), (extract(epoch from clock_timestamp() - t0) * 1000)::int)
    on conflict (key) do update set payload = excluded.payload, computed_at = excluded.computed_at, duration_ms = excluded.duration_ms;
  out := out || jsonb_build_object('feed_inventory_v2', jsonb_array_length(p));
  return out;
end $$;
revoke all on function public.hs_dashboard_snapshot_refresh() from public, anon, authenticated;

-- 4a ── the cached per-feed rows (same columns as _hs_feed_inventory_v2) ---------------------------------------------
create or replace function public._hs_feed_inventory_v2_cached()
returns table(feed_id text, active boolean, kind text, community_id text, community_name text, zip_pages integer, shared_source integer,
  last_output_at timestamptz, feed_last_row_at timestamptz, evidence_class text, evidence_basis text, health_state text,
  last_attempt_at timestamptz, last_outcome text, items_returned integer, newest_item_date timestamptz, last_error text,
  consecutive_errors integer, last_run_id text)
language sql stable security definer set search_path = public as $$
  select x.* from public.hs_dashboard_snapshot s,
    jsonb_to_recordset(s.payload) as x(feed_id text, active boolean, kind text, community_id text, community_name text, zip_pages integer,
      shared_source integer, last_output_at timestamptz, feed_last_row_at timestamptz, evidence_class text, evidence_basis text,
      health_state text, last_attempt_at timestamptz, last_outcome text, items_returned integer, newest_item_date timestamptz,
      last_error text, consecutive_errors integer, last_run_id text)
  where s.key = 'feed_inventory_v2'
  union all
  select * from public._hs_feed_inventory_v2()
  where not exists (select 1 from public.hs_dashboard_snapshot where key = 'feed_inventory_v2');
$$;
revoke all on function public._hs_feed_inventory_v2_cached() from public, anon, authenticated;

-- 4b ── the two readers (fail closed on the live bodies, so a function changed elsewhere is never overwritten) ----------
do $do$
declare
  def text; md text; newdef text; n int; marker text := 'from public._hs_feed_inventory_v2()';
begin
  select pg_get_functiondef(p.oid), md5(p.prosrc) into def, md
    from pg_proc p where p.oid = 'public.hs_feed_inventory_summary()'::regprocedure;
  if md <> '38510997f744864807ff5ec6bce6bbf6' then
    raise exception 'hs_feed_inventory_summary body changed (md5 %); re-author this splice', md;
  end if;
  n := (length(def) - length(replace(def, marker, ''))) / length(marker);
  if n <> 5 then raise exception 'expected 5 reads of _hs_feed_inventory_v2(), found %', n; end if;
  newdef := replace(def, marker, 'from public._hs_feed_inventory_v2_cached()');
  if position($q$'as_of', now());$q$ in newdef) = 0 then raise exception 'as_of anchor not found'; end if;
  newdef := replace(newdef, $q$'as_of', now());$q$,
    $q$'as_of', now(),
    'snapshot_as_of', (select s.computed_at from public.hs_dashboard_snapshot s where s.key = 'feed_inventory_v2'),
    'snapshot_age_seconds', (select extract(epoch from now() - s.computed_at)::int from public.hs_dashboard_snapshot s where s.key = 'feed_inventory_v2'));$q$);
  execute newdef;

  select md5(p.prosrc) into md from pg_proc p where p.oid = 'public.hs_feed_inventory_live()'::regprocedure;
  if md <> 'fec3a498001ae0857289cbdaa9b82bbb' then
    raise exception 'hs_feed_inventory_live body changed (md5 %); re-author this splice', md;
  end if;
end $do$;

create or replace function public.hs_feed_inventory_live()
returns setof public.feed_inventory_live
language plpgsql security definer set search_path = public as $$
declare caller_email text := auth.jwt() ->> 'email'; snap jsonb;
begin
  if caller_email is null
     or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select s.payload into snap from public.hs_dashboard_snapshot s where s.key = 'feed_inventory_live';
  if snap is null then
    return query select * from public._hs_feed_inventory_live_compute() order by sort;
  else
    return query select * from jsonb_populate_recordset(null::public.feed_inventory_live, snap) order by sort;
  end if;
end $$;

-- 5 ── schedule and monitor ---------------------------------------------------------------------------------------
insert into public.zip_feed_health_cron(job, schedule, max_age_minutes, owner)
  values ('hs-dashboard-snapshot-refresh', '*/10 * * * *', 30, 'site (Tab 2 stored answers)')
  on conflict (job) do nothing;

select cron.schedule('hs-dashboard-snapshot-refresh', '*/10 * * * *', 'select public.hs_dashboard_snapshot_refresh()')
  where not exists (select 1 from cron.job where jobname = 'hs-dashboard-snapshot-refresh');
