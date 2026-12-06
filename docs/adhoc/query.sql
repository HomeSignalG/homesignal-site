select zip, source_registry_id as src, record_kind, count(*) n,
 max(file_date) newest_file, count(*) filter (where file_date >= current_date - 45) in45,
 count(*) filter (where lat is not null and lng is not null) with_pt
from public.app_projects
where zip in ('98684','46124','07001','48854','55024','96740')
group by 1,2,3 order by 1,4 desc;
