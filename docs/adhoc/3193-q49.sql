-- Q4 chunk 9: distinct gate inputs of replacement-named development rows (counts only, no ids/addresses).
select registry_id, type_raw, name, count(*) as n
from public.app_projects
where id >= '90000000-0000-0000-0000-000000000000' and id < 'a0000000-0000-0000-0000-000000000000' and record_kind = 'development' and name ilike '%replac%'
group by 1,2,3;
