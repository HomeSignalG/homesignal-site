select registry_id, string_agg(zip, ',' order by zip) zips, count(*) n_zips
from (select registry_id, zip from public.app_projects
      where record_kind='development' and zip like '80%' or zip like '81%'
      group by 1,2) t
where registry_id in ('denver-commercial-construction-permits','denver-residential-construction-permits','adams-county-building-permits','aurora-building-permits','douglas-county-co-permits','boulder-construction-permits','boulder-county-accela-applications','longmont-active-development','weld-county-site-plan-review','fort-collins-building-permits','colorado-springs-planning-applications','centennial-active-development-permits','centennial-active-development-plans','jefferson-county-co-planning-zoning-permits','timnath-development-applications')
group by 1 order by 1;
