select zip, registry_id, record_kind, count(*) n, max(submitted_at)::date newest,
 count(*) filter (where submitted_at >= now() - interval '45 days') in45,
 count(*) filter (where lat is not null and lng is not null) with_pt
from public.app_projects
where zip in ('98684','46124','07001','48854','55024','96740') and record_kind='development'
group by 1,2,3 order by 1,4 desc;
