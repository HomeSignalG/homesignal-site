-- Stand-ins for production, built from the LIVE definitions read 2026-12-07/09 (the two reader bodies hash to production's md5s, which the migration's own guard re-checks).
do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; end $$;
create schema if not exists auth; create schema if not exists cron;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;
create table cron.job(jobid serial, jobname text, schedule text, command text, active boolean default true);
create function cron.schedule(n text, s text, c text) returns int language sql as $$ insert into cron.job(jobname,schedule,command) values (n,s,c) returning jobid $$;
create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname=n returning true $$;
create table public.dashboard_admins(email text primary key);
insert into public.dashboard_admins values ('admin@example.test');
create table public.feed_inventory(sort int primary key, tile text, topic text, sources text, url text, grade_policy text);
create table public.alerts(id uuid primary key default gen_random_uuid(), category text, pipeline_type text, subtopics text[], quality_grade text, published_at timestamptz, created_at timestamptz default now(), community_id uuid, filler text);
create table public.meetings(id uuid primary key default gen_random_uuid(), category text, meeting_date timestamptz);
create table public.feeds(feed_id text, source text, active boolean);
create table public.ingest_run_heartbeat(workflow text, finished_at timestamptz);
create table public.feed_read_outcome(scope text, attempted_at timestamptz);
create table public.zip_feed_health_cron(job text primary key, schedule text, max_age_minutes int not null, owner text not null);
create table public.v2_src(feed_id text, active boolean, kind text, community_id text, community_name text, zip_pages int, shared_source int, last_output_at timestamptz, feed_last_row_at timestamptz, evidence_class text, evidence_basis text, health_state text, last_attempt_at timestamptz, last_outcome text, items_returned int, newest_item_date timestamptz, last_error text, consecutive_errors int, last_run_id text);
create function public._hs_feed_inventory_v2() returns table(feed_id text, active boolean, kind text, community_id text, community_name text, zip_pages integer, shared_source integer, last_output_at timestamp with time zone, feed_last_row_at timestamp with time zone, evidence_class text, evidence_basis text, health_state text, last_attempt_at timestamp with time zone, last_outcome text, items_returned integer, newest_item_date timestamp with time zone, last_error text, consecutive_errors integer, last_run_id text)
 language sql stable security definer set search_path to 'public' as $$ select * from public.v2_src $$;
create view public.feed_inventory_live as
 SELECT c.sort, c.tile, c.topic, c.sources, c.url, c.grade_policy,
        CASE WHEN c.tile = 'Upcoming Meetings'::text THEN mt.last_published ELSE al.last_published END AS last_published,
        CASE WHEN c.tile = 'Upcoming Meetings'::text THEN COALESCE(mt.item_count, 0::bigint) ELSE COALESCE(al.item_count, 0::bigint) END AS item_count,
        CASE WHEN c.tile = 'Upcoming Meetings'::text THEN '{}'::jsonb ELSE COALESCE(al.grade_breakdown, '{}'::jsonb) END AS grade_breakdown
   FROM feed_inventory c
     LEFT JOIN LATERAL ( SELECT count(*) FILTER (WHERE CASE WHEN c.tile = 'Global Best Practices'::text THEN a.quality_grade = ANY (ARRAY['BEST'::text, 'MEDIUM'::text]) ELSE true END) AS item_count,
            max(a.published_at) FILTER (WHERE CASE WHEN c.tile = 'Global Best Practices'::text THEN a.quality_grade = ANY (ARRAY['BEST'::text, 'MEDIUM'::text]) ELSE true END) AS last_published,
            jsonb_build_object('BEST', count(*) FILTER (WHERE a.quality_grade = 'BEST'::text), 'MEDIUM', count(*) FILTER (WHERE a.quality_grade = 'MEDIUM'::text), 'LOW', count(*) FILTER (WHERE a.quality_grade = 'LOW'::text), 'REJECT', count(*) FILTER (WHERE a.quality_grade = 'REJECT'::text), 'ungraded', count(*) FILTER (WHERE a.quality_grade IS NULL OR (a.quality_grade <> ALL (ARRAY['BEST'::text, 'MEDIUM'::text, 'LOW'::text, 'REJECT'::text])))) AS grade_breakdown
           FROM alerts a
          WHERE c.tile = 'Government Notices'::text AND a.pipeline_type = 'government_notice'::text AND a.category = c.topic OR c.tile = 'Local News'::text AND a.category = 'local_news'::text AND (c.topic = ANY (a.subtopics)) OR c.tile = 'Global Best Practices'::text AND a.category = 'global_best_practices'::text AND (c.topic = ANY (a.subtopics)) OR c.tile = 'Emerging Technologies'::text AND a.category = 'emerging_technology'::text AND (c.topic = ANY (a.subtopics))) al ON true
     LEFT JOIN LATERAL ( SELECT count(*) AS item_count, max(m.meeting_date) AS last_published
           FROM meetings m WHERE c.tile = 'Upcoming Meetings'::text AND m.category = c.topic) mt ON true;
CREATE OR REPLACE FUNCTION public.hs_feed_inventory_live()
 RETURNS SETOF feed_inventory_live
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare caller_email text := auth.jwt() ->> 'email';
begin
  if caller_email is null
     or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query select * from public.feed_inventory_live order by sort;
end $function$;

CREATE OR REPLACE FUNCTION public.hs_feed_inventory_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare caller_email text := auth.jwt() ->> 'email'; r jsonb; hb record;
begin
  if caller_email is null or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then raise exception 'not authorized' using errcode = '42501'; end if;
  select workflow, max(finished_at) at into hb from public.ingest_run_heartbeat where workflow = 'ingest' group by workflow;
  select jsonb_build_object(
    'feeds_total', count(*), 'active', count(*) filter (where active), 'inactive', count(*) filter (where not active),
    'by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from (select kind, count(*) n from public._hs_feed_inventory_v2() where active group by 1) q),
    'by_evidence', (select coalesce(jsonb_object_agg(evidence_class, n), '{}'::jsonb) from (select evidence_class, count(*) n from public._hs_feed_inventory_v2() group by 1) q),
    'by_kind_evidence', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'evidence_class', evidence_class, 'feeds', n) order by kind, evidence_class), '[]'::jsonb) from (select kind, evidence_class, count(*) n from public._hs_feed_inventory_v2() where active group by 1, 2) q),
    'communities', count(distinct community_id) filter (where active),
    'distinct_sources', (select count(distinct source) from public.feeds where active),
    'active_feeds_sharing_a_source', count(*) filter (where active and shared_source > 1),
    'active_feeds_reaching_no_zip_page', count(*) filter (where active and zip_pages = 0),
    'active_feeds_unknown_community', count(*) filter (where active and community_name is null),
    'health_unknown', count(*) filter (where active and health_state in ('NEVER_CHECKED', 'STALE_EVIDENCE')),
    'health_states', (select coalesce(jsonb_object_agg(health_state, n), '{}'::jsonb) from (select health_state, count(*) n from public._hs_feed_inventory_v2() where active group by 1) q),
    'stale_threshold_hours', 12,
    'latest_outcome_at', (select max(o.attempted_at) from public.feed_read_outcome o where o.scope = 'full'),
    'feeds_with_outcome', count(*) filter (where active and last_attempt_at is not null))
  into r from public._hs_feed_inventory_v2();
  return r || jsonb_build_object('parent_job', jsonb_build_object('workflow', 'ingest', 'last_completed', hb.at, 'proves', 'a scheduled ingest run completed (4-hourly); per-feed read health comes from the per-feed outcome rows, not from this'),
    'not_in_this_inventory', 'Local News registry endpoints (local_news_registry heartbeat) are a separate pipeline and are not rows of public.feeds',
    'proxy_note', 'Stored-output evidence is per community, not per feed. It shows something was stored; it cannot show the last read succeeded, that coverage is complete, or that a quiet feed is broken. Read health comes only from the per-feed outcome rows.',
    'stale_note', 'STALE_EVIDENCE is a monitoring threshold (12 hours = three missed 4-hourly ingest runs for this feed), not a source publishing schedule. An old newest item date never sets a state.',
    'as_of', now());
end $function$;
