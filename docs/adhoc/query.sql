select p.zip, count(*) rows_, count(distinct (p.registry_id,p.type,p.type_raw,left(p.name,50),p.status)) groups_
from public.app_projects p where p.record_kind='development' and p.zip in ('07001','46124','48854','55024','64166','65742','78617','78681','85083','85755','97149','98684')
group by p.zip order by 1;
