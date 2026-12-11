
-- QB: per state, development rows by location state (no membership verdict; see QA for that)
with st as (select z, min(state) s, count(distinct state) c from public.communities, unnest(zip_codes) z where level='zip' group by z)
select 'CTRL total development rows', count(*)::text from public.app_projects where record_kind='development'
union all select 'CTRL zips in map / dup-state zips', count(*)||' / '||count(*) filter (where c>1) from st
union all select 'S '||coalesce(st.s,'(unknown)'), concat_ws('|', count(*), count(distinct p.zip), count(distinct p.registry_id),
  count(*) filter (where p.lat is null or p.lng is null),
  count(*) filter (where p.lat=0 or p.lng=0),
  count(*) filter (where p.lat not between 17 and 72 or p.lng not between -180 and -64),
  count(*) filter (where p.provenance->>'geo_precision'='address'),
  count(*) filter (where p.provenance->>'url_precision'='record'))
from public.app_projects p left join st on st.z=p.zip where p.record_kind='development' group by 1 order by 1;
