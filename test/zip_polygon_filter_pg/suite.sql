-- Executable checks for the membership the polygon-only filter relies on (sources/polygon-filter.ts), against a DISPOSABLE PostGIS.
-- It runs the SHIPPED docs/zip-membership-canonical.sql + docs/zip-scope-members.sql (never a copy) on the L-shaped fixture polygon
-- 90001 (geometry(MultiPolygon, 4269), exactly production's column) and its neighbour 90002.
-- Nothing here is a real ZIP; the logic is ZIP-agnostic.
\set ON_ERROR_STOP 0
create temp table res(name text, ok boolean, detail text);
create or replace function pg_temp.chk(n text, ok boolean, d text default '') returns void language sql as
$$ insert into res values (n, coalesce(ok,false), d) $$;

-- the stored column the points are compared with
select pg_temp.chk('P01 geo.zcta_boundary.geom is MULTIPOLYGON, SRID 4269',
  (select type = 'MULTIPOLYGON' and srid = 4269 from geometry_columns where f_table_schema='geo' and f_table_name='zcta_boundary'));
select pg_temp.chk('P02 the canonical predicate builds its point with the polygon''s own SRID (4269) and tests it with ST_Intersects',
  (select pg_get_functiondef('geo.zip_point_membership_in(geometry,double precision,double precision)'::regprocedure) like '%4269%'
      and pg_get_functiondef('geo.zip_point_membership_in(geometry,double precision,double precision)'::regprocedure) like '%ST_Intersects%'));
select pg_temp.chk('P03 the boundary function returns the stored SRID and type',
  (select ST_SRID(b)=4269 and ST_GeometryType(b)='ST_MultiPolygon' from (select geo.zip_membership_boundary('90001') b) s));

-- a point EXACTLY ON THE BOUNDARY: every vertex of the ring, sent as exact decimal text the way the engine sends it
select pg_temp.chk('P04 every boundary VERTEX is a member (exact decimals through the RPC)',
  (select count(*) = count(*) filter (where verdict='member') and count(*) > 0
     from public.zip_scope_members('90001', (
       select jsonb_agg(jsonb_build_array(round(ST_Y(d.geom)::numeric, 9), round(ST_X(d.geom)::numeric, 9)) order by d.path)
         from geo.zcta_boundary b, lateral ST_DumpPoints(b.geom) d where b.zcta5='90001'))));
select pg_temp.chk('P05 the midpoint of every straight EDGE is a member',
  (select count(*) = count(*) filter (where verdict='member') and count(*) > 0
     from public.zip_scope_members('90001', (
       select jsonb_agg(jsonb_build_array(round(((ST_Y(a.geom)+ST_Y(c.geom))/2)::numeric, 9), round(((ST_X(a.geom)+ST_X(c.geom))/2)::numeric, 9)))
         from geo.zcta_boundary b, lateral ST_DumpPoints(b.geom) a, lateral ST_DumpPoints(b.geom) c
        where b.zcta5='90001' and c.path[3] = a.path[3] + 1))));
select pg_temp.chk('P06 a point 1e-9 degrees OUTSIDE an edge is outside',
  (select string_agg(verdict, ',' order by ord) from public.zip_scope_members('90001', '[[0.5, 2.000000001],[0.5, -0.000000001],[-0.000000001, 1.0]]')) = 'outside,outside,outside');
select pg_temp.chk('P07 a point 1e-9 degrees INSIDE an edge is a member',
  (select string_agg(verdict, ',' order by ord) from public.zip_scope_members('90001', '[[0.5, 1.999999999],[0.5, 0.000000001]]')) = 'member,member');

-- ST_Covers and the canonical predicate agree, point for point, including every boundary line (x = 0, 1, 2 and y = 0, 1, 2)
select pg_temp.chk('P08 ST_Covers(geo.zcta_boundary polygon, point SRID 4269) equals the canonical verdict over a 0.25-degree grid that includes the boundary',
  (select count(*) from (
     select g.i, h.j,
            ST_Covers(geo.zip_membership_boundary('90001'), ST_SetSRID(ST_MakePoint(h.j/4.0, g.i/4.0), 4269)) as covers,
            (geo.zip_point_membership_in(geo.zip_membership_boundary('90001'), g.i/4.0, h.j/4.0) = 'member') as member
       from generate_series(-2,10) g(i) cross join generate_series(-2,10) h(j)
     ) q where covers is distinct from member) = 0);
select pg_temp.chk('P09 the grid reaches inside, boundary and outside points (the comparison is not vacuous)',
  (select count(*) filter (where v='member') > 10 and count(*) filter (where v='outside') > 10 from (
     select geo.zip_point_membership_in(geo.zip_membership_boundary('90001'), g.i/4.0, h.j/4.0) v
       from generate_series(-2,10) g(i) cross join generate_series(-2,10) h(j)) q));

-- no polygon: nothing can be shown to be inside
select pg_temp.chk('P10 a ZIP with no polygon answers not_measured for every point',
  (select count(*) = 3 and count(*) filter (where verdict='not_measured') = 3 from public.zip_scope_members('00000', '[[0.5,0.5],[1.5,0.5],[0.5,1.5]]')));
select pg_temp.chk('P11 a malformed point is no_coordinates, never a member',
  (select string_agg(verdict, ',' order by ord) from public.zip_scope_members('90001', '[[0.5,0.5],[null,1],[999,1]]')) = 'member,no_coordinates,no_coordinates');

select name||'|'||case when ok then 't' else 'f' end||'|'||detail from res order by name;
