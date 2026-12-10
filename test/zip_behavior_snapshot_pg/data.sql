-- :zips = number of distinct ZIPs. Events are tagged by zip_code, by ?zip= in page_url (zip_code '' or null), or untagged.
truncate public.events, public.communities;
insert into public.communities(name, county, level, zip_codes)
select 'Town '||g, 'County '||(g/30), 'zip', array[lpad(g::text,5,'0')] from generate_series(10000, 10000+:zips-1) g
union all select 'County '||c, 'County '||c, 'county', (select array_agg(lpad(z::text,5,'0')) from generate_series(10000+c*30, least(10000+c*30+29, 10000+:zips-1)) z) from generate_series(0, (:zips-1)/30) c
union all select 'City '||g, 'County '||(g/30), 'city', array[lpad((10000+g*3)::text,5,'0'), lpad((10000+g*3+1)::text,5,'0'), lpad((10000+g*3+1)::text,5,'0')] from generate_series(0, :zips/3-2) g;
-- a same-level tie (two city communities for one ZIP): the tiebreak must pick the lower name
insert into public.communities(name, county, level, zip_codes) values ('Tie B City','Zeta','city','{10002}'),('Tie A City','Alpha','city','{10002}');
-- a ZIP with a community only at county level, one covered by nothing (99999)
insert into public.events(event_type, session_id, zip_code, page_url, created_at)
select (array['page_view','signup_intent','alert_view'])[1+g%3], 'S'||(g%(:zips*4)),
       case g%7 when 0 then null when 1 then '' else lpad((10000 + g%:zips)::text,5,'0') end,
       case g%7 when 0 then '/community.html?x=1&zip='||lpad((10000 + g%:zips)::text,5,'0') when 1 then '/m?zip='||lpad((10000 + (g+5)%:zips)::text,5,'0') when 2 then '/nozip' else null end,
       now() - ((g%4000)||' minutes')::interval
from generate_series(1, :zips*15) g;
insert into public.events(event_type, session_id, zip_code) values ('page_view','U1','99999'),('signup_intent','U2','99999');
analyze public.events; analyze public.communities;
