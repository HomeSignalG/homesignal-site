-- Q5: the 12 building-permit rows the variant changes: gate inputs only (feed, class, name), counted.
select registry_id, type_raw, name, status, count(*) as n
from public.app_projects
where registry_id in ('boulder-construction-permits','centre-county-pa-building-permits','montgomery-county-residential-permits','nyc-dobnow-approved-permits')
  and record_kind = 'development' and name ilike '%replac%'
  and type_raw in ('Building Permit - Single Family Detached Dwelling','Dwelling','Mobile Home','CONSTRUCT','General Construction','Foundation','Earth Work','Structural')
  and name ~* 'replac[a-z]*[ ,-]+(existing |old |e )?(dwelling|manufactur|mobile|mh|mfh|sfd|sfr|home|house|residence)|remove and replace sfr'
group by 1,2,3,4;
