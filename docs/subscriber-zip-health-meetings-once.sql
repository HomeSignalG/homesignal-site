-- hs_subscriber_zip_health: count each government meetings feed's meetings ONCE per ZIP, not once per feed (PROPOSAL, NOT APPLIED).
--
-- WHY (measured read-only 2026-12-05, production): _hs_subscriber_zip_health_core() counts meetings per feed with a LATERAL subquery
--   (select count(*), max(meeting_date), max(created_at) from public.meetings m where m.feed_id = fd.feed_id)
-- and public.meetings has NO index on feed_id (indexes: community_id, alert_id, dedupe_key, hearing_key, pkey). Each probe is a sequential
-- scan of the table (2,637 pages, 29,707 rows). The nine subscriber ZIPs have 57 feeds, 45 of them meetings feeds:
--   57-feed lateral alone: 150,309 shared buffer hits, ~510 ms warm (one call of the whole function: ~607,763 hits, ~2.0 s).
--   85083 alone (9 feeds): 825 ms lateral  ->  23 ms with the rewrite below (one scan, grouped by feed_id).
-- Output is unchanged: the 57 (zip, feed, records, newest_item, last_stored) tuples are identical old vs new (EXCEPT both ways = 0 rows),
-- including a meetings feed with no meetings (records 0) and a non-meetings feed (records null).
--
-- ONE change to the body; nothing else. A fail-closed splice of the LIVE body (md5 guard), never a retyped function: it raises, changing
-- nothing, if the live body is not the one measured (e.g. #3062 or #3195 applied first) or an anchor is not found exactly once.
-- No DDL on tables. Grants, owner and the wrapper hs_subscriber_zip_health() are untouched (create or replace keeps them).
--
-- NOT DONE HERE, and worth more (needs DDL, so a separate decision): create index on public.meetings (feed_id) and on public.feeds (community_id)
-- (feeds is 806 pages, scanned in full twice per ZIP). With those the remaining cost is mostly the per-ZIP alerts probe
-- (idx_alerts_community, ~1,250 hits per community, 1,069 rows filtered) and the bsky view evaluated once per ZIP.
--
-- Rollback: re-apply the previous body (docs/subscriber-zip-health.sql at 7a29c5b4, md5 of prosrc 66aaafbe75c87142026e309b0449ba47).

do $zh$
declare
  src text;
  nb  text;
  n   int;
begin
  select p.prosrc into src from pg_proc p where p.oid = 'public._hs_subscriber_zip_health_core()'::regprocedure;
  if md5(src) <> '66aaafbe75c87142026e309b0449ba47' then
    raise exception 'live _hs_subscriber_zip_health_core() md5 % is not the measured body 66aaafbe...; re-read it and re-author this splice', md5(src);
  end if;

  nb := src;
  -- 1) the per-feed lateral becomes a join to one grouped CTE
  n := (length(nb) - length(replace(nb, $a$left join lateral (select count(*) n, max(m.meeting_date) newest_meeting, max(m.created_at) last_created
                                    from public.meetings m where m.feed_id = fd.feed_id) ms on fd.target_table = 'meetings')$a$, ''))) / length($a$left join lateral (select count(*) n, max(m.meeting_date) newest_meeting, max(m.created_at) last_created
                                    from public.meetings m where m.feed_id = fd.feed_id) ms on fd.target_table = 'meetings')$a$);
  if n <> 1 then raise exception 'anchor 1 found % times', n; end if;
  nb := replace(nb, $a$left join lateral (select count(*) n, max(m.meeting_date) newest_meeting, max(m.created_at) last_created
                                    from public.meetings m where m.feed_id = fd.feed_id) ms on fd.target_table = 'meetings')$a$, $a$left join msum ms on ms.feed_id = fd.feed_id)$a$);
  -- 2) the grouped CTE, defined before feeds_list
  n := (length(nb) - length(replace(nb, $a$      feeds_list as ($a$, ''))) / length($a$      feeds_list as ($a$);
  if n <> 1 then raise exception 'anchor 2 found % times', n; end if;
  nb := replace(nb, $a$      feeds_list as ($a$, $a$      msum as (select m.feed_id, count(*) n, max(m.meeting_date) newest_meeting, max(m.created_at) last_created
                 from public.meetings m
                where m.feed_id in (select fd.feed_id from public.feeds fd join chaincom gc on gc.id::text = fd.community_id where fd.target_table = 'meetings')
                group by m.feed_id),
      feeds_list as ($a$);
  -- 3) records: 0 for a meetings feed with no meetings (as the lateral gave), null for any other feed
  n := (length(nb) - length(replace(nb, $a$'records', ms.n, 'newest_item'$a$, ''))) / length($a$'records', ms.n, 'newest_item'$a$);
  if n <> 1 then raise exception 'anchor 3 found % times', n; end if;
  nb := replace(nb, $a$'records', ms.n, 'newest_item'$a$, $a$'records', case when fd.target_table = 'meetings' then coalesce(ms.n, 0) end, 'newest_item'$a$);

  execute 'create or replace function public._hs_subscriber_zip_health_core() returns jsonb language plpgsql stable security definer '
       || 'set search_path = public, geo as $zhbody$' || nb || '$zhbody$';

  if md5(nb) <> md5((select p.prosrc from pg_proc p where p.oid = 'public._hs_subscriber_zip_health_core()'::regprocedure)) then
    raise exception 'stored body differs from the spliced body';
  end if;
end
$zh$;
