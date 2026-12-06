-- scratch, never merge
with src as (select unnest(array['centennial-active-development-permits','centennial-active-development-plans','jefferson-county-co-planning-zoning-permits','timnath-development-applications']) id),
cached as (
  select r.zip, x->>'source_registry_id' id, count(*) n, max(r.refreshed_at) refreshed
    from public.development_reports r, jsonb_array_elements(r.sites) x
   where x->>'source_registry_id' in (select id from src) group by 1,2),
proj as (select zip, registry_id id, count(*) n from public.app_projects where registry_id in (select id from src) group by 1,2)
select c.zip, c.id, c.n cached_n, coalesce(p.n,0) proj_n, c.refreshed::text, (select updated_at::text from public.app_community_meta m where m.zip=c.zip) meta_updated
  from cached c left join proj p on p.zip=c.zip and p.id=c.id
 order by c.id, c.zip;
