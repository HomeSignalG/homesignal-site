select m.generation_id, m.zcta5, count(*) n
from geo.zip_authoritative_membership m
where m.generation_id in ('n5-national-2026-12-10','n5-national-2026-12-09','n5-national-2026-12-08')
  and m.zcta5 in ('85083','78617','96740','64166','98684')
group by 1,2 order by 2,1;
