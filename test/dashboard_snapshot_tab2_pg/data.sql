-- 1 multiplies alert volume. 101 inventory rows: 56 Government, 15 Local News, 10 Global, 10 Emerging, 10 Meetings.
truncate public.feed_inventory, public.alerts, public.meetings, public.v2_src, public.feeds, public.ingest_run_heartbeat, public.feed_read_outcome;
insert into public.feed_inventory
select s, 'Government Notices','gov topic '||s,'src','http://x','p' from generate_series(1,56) s
union all select 56+s,'Local News','ln topic '||s,'src','http://x','p' from generate_series(1,15) s
union all select 71+s,'Global Best Practices','gb topic '||s,'src','http://x','p' from generate_series(1,10) s
union all select 81+s,'Emerging Technologies','em topic '||s,'src','http://x','p' from generate_series(1,10) s
union all select 91+s,'Upcoming Meetings','mt topic '||s,'src','http://x','p' from generate_series(1,10) s;
-- alerts: gov (some with other pipeline_type), news with duplicate/empty/null subtopics, odd grades
insert into public.alerts(category, pipeline_type, subtopics, quality_grade, published_at, filler)
select case g%6 when 0 then 'gov topic '||(1+g%56) when 1 then 'local_news' when 2 then 'global_best_practices' when 3 then 'emerging_technology' when 4 then 'gov topic '||(1+g%56) else 'other' end,
       case when g%6 in (0,4) and g%7<>0 then 'government_notice' when g%13=0 then null else 'news' end,
       case g%5 when 0 then null when 1 then '{}'::text[] when 2 then array['ln topic '||(1+g%15),'ln topic '||(1+g%15)]
                when 3 then array['gb topic '||(1+g%10),'em topic '||(1+g%10),'ln topic '||(1+(g+3)%15)] else array['ln topic '||(1+g%15)] end,
       (array['BEST','MEDIUM','LOW','REJECT',null,'weird','best'])[1+g%7],
       now() - (g%900||' days')::interval, repeat('x',900)
from generate_series(1, 30000) g;
insert into public.meetings(category, meeting_date) select 'mt topic '||(1+g%8), now() + (g%50||' days')::interval from generate_series(1,2000) g;
insert into public.v2_src
select 'f'||g, g%5<>0, (array['meetings','alerts_government','alerts_news','other'])[1+g%4], 'c'||(g%40), case when g%9=0 then null else 'Name '||(g%40) end, g%4, 1+g%3,
  now()-(g||' minutes')::interval, case when g%2=0 then now() else null end, (array['STORED_OUTPUT_WITHIN_30D','NO_STORED_OUTPUT_FOR_COMMUNITY','INACTIVE'])[1+g%3], 'basis',
  (array['READ_OK_ITEMS','NEVER_CHECKED','STALE_EVIDENCE','READ_FAILED'])[1+g%4], now()-(g||' hours')::interval, 'ok', g%7, now(), case when g%11=0 then 'boom' else null end, g%3, 'run'||g
from generate_series(1,3306) g;
insert into public.feeds select 'f'||g, 'src'||(g%500), g%5<>0 from generate_series(1,3306) g;
insert into public.ingest_run_heartbeat values ('ingest', now()-interval '3 hours');
insert into public.feed_read_outcome values ('full', now()-interval '1 hour');
analyze;
