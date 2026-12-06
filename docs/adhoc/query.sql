select zip, registry_id, source_key, submitted_at::date d, status, type, left(name,70) nm, left(address,50) addr, date_kind
from public.app_projects
where zip='96740' and record_kind='development' and registry_id like 'hawaii-county-%'
order by submitted_at desc nulls last limit 8;
