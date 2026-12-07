select (select coalesce(jsonb_agg(zcta5),'[]') from geo.zcta_boundary where zcta5 in ('80033','80465'))::text as r;
