-- Tab 2 · Subscriber ZIP Health (2026-11-19). SQL of record. ADDITIVE and READ-ONLY: two functions, no table, no write.
--
-- WHY: the founder asked that every ZIP with a real subscriber be audited end to end and shown at the top of Feed
-- Intelligence: sources, last successful read, failures, records missing from the map, latest activity, pending
-- posts and email readiness. "Never represent missing instrumentation as a healthy result."
--
-- TRUTH PATH (this file only READS it; it decides no eligibility and re-derives no rule):
--   subscribers  -> public.bsky_maps_priority_classification (homesignal-ingest; class 'eligible' = a real subscriber)
--   development  -> public.app_projects (what the materializer stored), public.dev_refresh_source_failures
--   Map 1        -> geo.n5_serving_membership (the serving generation Map 1 reads)
--   posts        -> public.social_posts (MAPS); email -> public.email_deliveries (item_type 'social_post')
--   MAPS eligibility is decided ONLY by homesignal-ingest bluesky/lib/maps-eligibility.mjs. This file counts RECENT LIVE
--   RECORDS (Proposed/Approved, filed <= 120 days, with coordinates) and says where they are drawn; it never calls them
--   "eligible". The generator's own per-ZIP verdicts live in its run log.
--
-- 2026-12-01 FEEDS COVERING THIS ZIP (founder request): the card used to list only sources that had already stored a record (or failed). It now
-- also returns `feeds_covering`, ONE array of every feed that should reach the ZIP, so a source that covers it and stored nothing is visible:
--   (a) development sources with stored records for the ZIP            (src)
--   (b) development sources that failed a read in 48 h with no records (fail)
--   (c) development sources whose DECLARED coverage includes the ZIP   (public.source_declared_coverage, generated from the registry; docs/source-declared-coverage.sql)
--   (d) every government feed (public.feeds) on the ZIP's community chain (ZIP, city, county), listed one by one
-- Matching rule for (c): take the ZIP's own community row (level zip, else city, else county) -> (state, county). A declared entry matches when
-- state = that state AND (county = '' i.e. a statewide dataset, OR county equals the ZIP's county, case-insensitive, a trailing ' County'/' Parish' ignored).
-- A source with NO declared coverage has no row and is never matched by (c); it is still listed under (a) or (b) when it stored a record or failed.
-- Nothing is invented: a field nothing recorded is null and the page says "not recorded". Alerts rows carry no feed id, so a government ALERTS feed has no
-- per-feed record count; a meetings feed does (meetings.feed_id). The pre-existing keys (sources, failures_without_records, government ...) are unchanged.
-- Health LABELS are decided once, in lib/acq-subscriber-zip-health.js (HS.feedStatus), from these facts.
--
-- 2026-12-04 EXPECTED SCHEDULE (founder option A): each development row in feeds_covering also carries `zip_report_refreshed_at` (the ZIP report's refreshed_at, the
-- only per-ZIP read evidence: app_projects.last_seen_at is when a row's content last CHANGED, not when it was read) and `expected_interval_h` / `stale_after_h`
-- from public.source_expected_schedule (docs/source-expected-schedule.sql, one class rule: 53 h / 72 h). Government feeds carry neither. Healthy / Stale are decided in
-- the renderer (HS.feedStatus). Healthy means "the ZIP report refreshed on time and no failure in 48 h", NOT "the source's data is complete".
--
-- VERDICT: decided ONCE, in lib/acq-subscriber-zip-health.js (HS.subscriberZipVerdict), from the facts this reader returns.
-- The worst applicable wins, and nothing is healthy by default:
--   FAILED_INGESTION            a source failed in the last 48h, or the ZIP's report is older than 72h
--   MISSING_SOURCE_COVERAGE     no development source has ever stored a record for this ZIP
--   RECORDS_MISSING_FROM_MAP1   recent live records are not drawn on this ZIP's Map 1
--   UNVERIFIED                  a needed instrument is absent (EPA layer unavailable, or a source with no read time)
--   NO_NEW_DEVELOPMENT_ACTIVITY sources read recently, all drawn, and nothing filed in the last 30 days
--   ACTIVITY_CAPTURED           sources read recently, all drawn, and something filed in the last 30 days
--
-- (applied as ONE transaction by apply_migration; do not add begin/commit)

create or replace function public._hs_subscriber_zip_health_core()
returns jsonb language plpgsql stable security definer set search_path = public, geo as $$
declare
  out jsonb;
begin
  select coalesce(jsonb_agg(zrow order by (zrow->>'subscribers')::int desc, zrow->>'zip'), '[]'::jsonb) into out
  from (
    select (
      with z as (select s.zip, s.n from (select c.zip, count(*) n from public.bsky_maps_priority_classification c
                  where c.class = 'eligible' and c.zip ~ '^[0-9]{5}$' group by c.zip) s where s.zip = zz.zip),
      rep as (select refreshed_at, facilities_refreshed_at, facilities_unavailable, counts
                from public.development_reports where zip = zz.zip),
      src as (select p.registry_id, count(*) n, max(p.submitted_at) newest_filed, max(p.last_seen_at) last_seen
                from public.app_projects p where p.zip = zz.zip and p.record_kind = 'development' group by p.registry_id),
      fail as (select f.registry_id, count(*) n, max(f.seen_at) last_failed, (array_agg(f.reason order by f.seen_at desc))[1] reason
                 from public.dev_refresh_source_failures f where f.zip = zz.zip and f.seen_at > now() - interval '48 hours'
                group by f.registry_id),
      live as (select p.source_key from public.app_projects p
                where p.zip = zz.zip and p.record_kind = 'development' and p.status in ('Proposed','Approved')
                  and p.submitted_at >= current_date - 120 and p.lat is not null and p.lng is not null),
      drawn_here as (select count(*) n from live l where exists (
                select 1 from geo.n5_serving_membership m where m.zcta5 = zz.zip::bpchar and m.source_key = l.source_key)),
      drawn_else as (select count(*) n from live l where not exists (
                select 1 from geo.n5_serving_membership m where m.zcta5 = zz.zip::bpchar and m.source_key = l.source_key)
                and exists (select 1 from geo.n5_serving_membership m where m.source_key = l.source_key)),
      absent as (select count(*) n from live l where not exists (
                select 1 from geo.n5_serving_membership m where m.source_key = l.source_key)),
      posts as (select status, count(*) n, max(created_at) newest from public.social_posts
                 where zip = zz.zip and content_family = 'MAPS' group by status),
      gov as (select cm.id from public.communities cm where cm.zip_codes @> array[zz.zip]),
      chain as (select id from public.communities where id in (select id from gov)
                union select parent_id from public.communities where id in (select id from gov) and parent_id is not null),
      feeds as (select count(*) filter (where f.active) active, count(*) total from public.feeds f where f.community_id in (select id::text from chain)),
      govnew as (select greatest(
                    (select max(a.created_at) from public.alerts a where a.community_id in (select id from chain) and a.pipeline_type = 'government_notice'),
                    (select max(m.created_at) from public.meetings m where m.community_id in (select id from chain))) newest),
      pub as (select sp.id from public.social_posts sp where sp.zip = zz.zip and sp.content_family = 'MAPS' and sp.status = 'published'
                 and not exists (select 1 from public.social_post_withdrawals w where w.social_post_id = sp.id)),
      mail as (select count(*) delivered, count(distinct (d.user_id, d.item_id)) distinct_pairs
                 from public.email_deliveries d where d.item_type = 'social_post' and d.item_id in (select id from pub)),
      zc as (select cm.state, cm.county from public.communities cm where cm.zip_codes @> array[zz.zip]
               order by case cm.level when 'zip' then 0 when 'city' then 1 else 2 end limit 1),
      decl as (select d.registry_id, bool_or(d.county = '') statewide
                 from public.source_declared_coverage d join zc on d.state = zc.state
                  and (d.county = '' or lower(regexp_replace(d.county, ' (county|parish)$', '', 'i')) = lower(regexp_replace(zc.county, ' (county|parish)$', '', 'i')))
                group by d.registry_id),
      dev_ids as (select registry_id from src union select registry_id from fail union select registry_id from decl),
      sched as (select expected_interval_h, stale_after_h from public.source_expected_schedule where scope = 'development_source'),
      chaincom as (select cm.id, cm.level, cm.name from public.communities cm where cm.id in (select id from chain)),
      feeds_list as (
        select jsonb_build_object('kind', 'development_source', 'name', i.registry_id,
                 'coverage_level', case when d.registry_id is null then 'not declared' when d.statewide then 'state' else 'county' end,
                 'declared', d.registry_id is not null, 'records', coalesce(s.n, 0), 'newest_filed', s.newest_filed, 'last_read', s.last_seen,
                 'zip_report_refreshed_at', (select refreshed_at from rep), 'expected_interval_h', (select expected_interval_h from sched), 'stale_after_h', (select stale_after_h from sched),
                 'cadence', sr.refresh_cadence, 'connection', sr.connection_status,
                 'failures_48h', coalesce(f.n, 0), 'last_failed', f.last_failed, 'last_error', f.reason) r
          from dev_ids i left join src s on s.registry_id = i.registry_id left join fail f on f.registry_id = i.registry_id
               left join decl d on d.registry_id = i.registry_id left join public.source_registry sr on sr.source_id = i.registry_id
        union all
        select jsonb_build_object('kind', 'government_feed', 'name', fd.feed_id, 'coverage_level', gc.level, 'community', gc.name,
                 'active', fd.active, 'source_type', fd.source_type, 'target_table', fd.target_table, 'category', fd.category,
                 'host', substring(fd.source from '^https?://([^/]+)'), 'note', left(fd.status_notes, 160),
                 'records', ms.n, 'newest_item', ms.newest_meeting, 'last_stored', ms.last_created)
          from public.feeds fd join chaincom gc on gc.id::text = fd.community_id
               left join lateral (select count(*) n, max(m.meeting_date) newest_meeting, max(m.created_at) last_created
                                    from public.meetings m where m.feed_id = fd.feed_id) ms on fd.target_table = 'meetings')
      select jsonb_build_object(
        'zip', zz.zip,
        'subscribers', (select n from z),
        'report', (select to_jsonb(rep) from rep),
        'sources', coalesce((select jsonb_agg(jsonb_build_object(
              'registry_id', s.registry_id, 'records', s.n, 'newest_filed', s.newest_filed, 'last_seen', s.last_seen,
              'cadence', sr.refresh_cadence, 'connection', sr.connection_status,
              'failures_48h', coalesce(f.n, 0), 'last_failed', f.last_failed, 'failure_reason', f.reason) order by s.n desc)
              from src s left join fail f on f.registry_id = s.registry_id left join public.source_registry sr on sr.source_id = s.registry_id), '[]'::jsonb),
        'failures_without_records', coalesce((select jsonb_agg(jsonb_build_object('registry_id', f.registry_id, 'failures_48h', f.n, 'reason', f.reason))
              from fail f where not exists (select 1 from src s where s.registry_id = f.registry_id)), '[]'::jsonb),
        'feeds_covering', coalesce((select jsonb_agg(r) from feeds_list), '[]'::jsonb),
        'recent_live_records', (select count(*) from live),
        'drawn_on_map1', (select n from drawn_here),
        'drawn_on_other_zip', (select n from drawn_else),
        'not_in_serving_generation', (select n from absent),
        'posts', coalesce((select jsonb_object_agg(status, jsonb_build_object('n', n, 'newest', newest)) from posts), '{}'::jsonb),
        'government', jsonb_build_object('feeds_active', (select active from feeds), 'feeds_total', (select total from feeds), 'newest_item', (select newest from govnew)),
        'email', jsonb_build_object('published_posts', (select count(*) from pub), 'deliveries', (select delivered from mail),
                  'duplicate_deliveries', (select delivered - distinct_pairs from mail))
      )
    ) as zrow
    from (select distinct c.zip from public.bsky_maps_priority_classification c where c.class = 'eligible' and c.zip ~ '^[0-9]{5}$') zz
  ) t;
  return out;
end $$;

revoke all on function public._hs_subscriber_zip_health_core() from public, anon, authenticated;

create or replace function public.hs_subscriber_zip_health()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare caller_email text := auth.jwt() ->> 'email';
begin
  if caller_email is null or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return jsonb_build_object('zips', public._hs_subscriber_zip_health_core(), 'as_of', now());
end $$;

revoke all on function public.hs_subscriber_zip_health() from public, anon;
grant execute on function public.hs_subscriber_zip_health() to authenticated;
