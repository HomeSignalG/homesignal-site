-- READ-ONLY DRY RUN: what the polygon filter would do to the candidates ALREADY STORED under a ZIP.
-- This change decides ZIP membership by the polygon boundary only.
--
-- Uses the ONE existing boundary method, public.zip_scope_members (a batch wrapper over geo.zip_point_membership_in,
-- boundary-inclusive), in the same 500-point batches the engine sends. It adds no geometry method, writes nothing and
-- deletes nothing. Replace '97222' (twice) with the ZIP. A "no point" row is one with no coordinates or whose point is
-- only the report's own anchor (development_reports.home_lat/home_lng); the anchor is used to recognise that stand-in,
-- never to decide membership.
--
-- Result: one row per source: would_store (inside the polygon), would_drop (outside), no_point, and the ZIP's polygon flag.
with z as (select '97222'::text zip),
anchor as (select d.home_lat, d.home_lng from public.development_reports d join z on d.zip = z.zip),
rows_ as (
  select p.registry_id, p.lat, p.lng,
         (p.lat is null or p.lng is null
          or exists (select 1 from anchor a where abs(p.lat - a.home_lat) < 1e-9 and abs(p.lng - a.home_lng) < 1e-9)) as no_point
    from public.app_projects p join z on p.zip = z.zip
   where p.record_kind = 'development'),
pts as (
  select registry_id, lat, lng, row_number() over (order by registry_id, lat, lng) ord
    from rows_ where not no_point),
chunks as (select distinct (ord - 1) / 500 as c from pts),
verdicts as (
  select r.registry_id, v.verdict
    from chunks ch
    cross join lateral (
      select jsonb_agg(jsonb_build_array(q.lat, q.lng) order by q.ord) arr, array_agg(q.registry_id order by q.ord) regs
        from pts q where (q.ord - 1) / 500 = ch.c) g
    cross join lateral public.zip_scope_members((select zip from z), g.arr) v
    cross join lateral (select g.regs[v.ord] as registry_id) r)
select coalesce(s.registry_id, n.registry_id) as registry_id,
       coalesce(s.would_store, 0) as would_store, coalesce(s.would_drop, 0) as would_drop,
       coalesce(s.not_measured, 0) as not_measured, coalesce(n.no_point, 0) as no_point,
       exists (select 1 from geo.zcta_boundary b join z on b.zcta5 = z.zip) as zip_has_polygon
  from (select registry_id,
               count(*) filter (where verdict = 'member') would_store,
               count(*) filter (where verdict = 'outside') would_drop,
               count(*) filter (where verdict = 'not_measured') not_measured
          from verdicts group by 1) s
  full join (select registry_id, count(*) no_point from rows_ where no_point group by 1) n using (registry_id)
 order by 1;
