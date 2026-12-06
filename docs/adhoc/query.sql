select r.zip, r.refreshed_at, m.updated_at as meta_updated,
 (select count(*) from jsonb_array_elements(r.sites) x where x->>'source_registry_id'='timnath-development-applications') t_cached,
 (select count(*) from jsonb_array_elements(r.sites) x where x->>'source_registry_id'='jefferson-county-co-planning-zoning-permits') j_cached,
 (select count(*) from public.app_projects p where p.zip=r.zip and p.registry_id in ('timnath-development-applications','jefferson-county-co-planning-zoning-permits')) proj
from public.development_reports r left join public.app_community_meta m on m.zip=r.zip
where r.zip in ('80547','80524','80007','80403','80021','80026','80027','80310') order by 1;
