select * from (select zip z, type t, type_raw tr, left(name,38) n, status s, count(*) c
from public.app_projects where record_kind='development' and zip in ('07001','46124','48854','55024','64166','65742','78617','78681','85083','85755','97149','98684')
group by 1,2,3,4,5 order by 1,2,3,4,5) q offset 2200 limit 100;
