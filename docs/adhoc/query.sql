select 'feeds' as k, feed_id, active::text as a, source_type, target_table, pipeline_type, left(coalesce(source,''),90) as s, left(coalesce("status/notes",''),160) as n
from public.feeds where community_id = 'b82de4b4-6f6f-4dc3-8bd7-2eeaab572196'
union all
select 'alerts', 'count='||count(*)::text, 'newest_pub='||coalesce(max(published_at)::date::text,'-'), 'newest_created='||coalesce(max(created_at)::date::text,'-'), pipeline_type, '', ''
from public.alerts where community_id = 'b82de4b4-6f6f-4dc3-8bd7-2eeaab572196' group by pipeline_type
union all
select 'meetings', 'count='||count(*)::text, 'newest='||coalesce(max(meeting_date)::date::text,'-'), '', '', '', ''
from public.meetings where community_id = 'b82de4b4-6f6f-4dc3-8bd7-2eeaab572196'
union all
select 'today', now()::date::text, '', '', '', '', '';
