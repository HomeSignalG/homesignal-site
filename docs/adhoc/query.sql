select registry_id r, type t, type_raw tr, case when registry_id like '%subdiv%' then 'subdivision' else left(name,70) end n, status s, count(*) c, max(source_ref) u
from public.app_projects where zip='96740' and record_kind='development' group by 1,2,3,4,5;
