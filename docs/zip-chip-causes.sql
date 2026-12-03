-- Tab 2 · Chip population: row-cause reader (2026-12-03). SQL of record. NOT APPLIED. ADDITIVE and READ-ONLY: one function, no table, no write.
--
-- WHY: lib/acq-zip-chip-health.js explains an empty chip with cause codes. Code C ("rows stamped to this ZIP are not drawn on it") needs three
-- facts the browser cannot read (they live in the geo schema): is the row in ANY map, is it recorded unresolved by the serving N5 generation (with
-- its reason code), and was it created after that generation's cutoff (so the next build, not a defect, recovers it). The page degrades without
-- this function: it counts the rows and says it cannot split them.
--
-- TRUTH PATH (reads only; decides nothing): public.app_projects (record_kind 'development', zip = the ZIP) against
--   geo.n5_serving_membership (the generation Map 1 reads), geo.n5_generation_unresolved and geo.n5_generation (cutoff) for geo.n5_serving_generation_id().
-- Reads #3062's unresolved hunks as verified on production 2026-12-03: columns generation_id, source_key, zip, reason_code, detail, recorded_at; the
-- serving generation is state ACTIVE. Measured the same day over the 9 subscriber ZIPs: 14 keys in no map; 2 recorded unresolved (POINT_REJECTED),
-- 12 created after the cutoff and recorded nowhere. A partition that has no "newer than the cutoff" bucket reports those 12 as unexplained.
--
-- SCOPE: subscriber ZIPs only (bsky_maps_priority_classification class 'eligible'), so it cannot be used as a general reader. Admin-gated.
-- Keys are base source keys (no #seq). Rows in a neighbouring ZIP's map are counted per registry only (can be thousands: 85083 has 1,973).
-- (applied as ONE transaction by apply_migration; do not add begin/commit)

create or replace function public.hs_zip_chip_causes(p_zips text[] default null)
returns jsonb language plpgsql stable security definer set search_path = public, geo as $$
declare
  caller_email text := auth.jwt() ->> 'email';
  gen text := geo.n5_serving_generation_id();
  cut timestamptz;
begin
  if caller_email is null or not exists (select 1 from public.dashboard_admins da where da.email = caller_email) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select g.cutoff into cut from geo.n5_generation g where g.generation_id = gen;
  return jsonb_build_object('generation_id', gen, 'cutoff', cut, 'zips', coalesce((
    select jsonb_object_agg(t.zip, t.body) from (
      select zz.zip,
        (with k as (
           select p.source_key, p.registry_id, p.status, bool_or(p.created_at > cut) late,
                  exists (select 1 from geo.n5_serving_membership m where m.source_key = p.source_key) anywhere
             from public.app_projects p
            where p.zip = zz.zip and p.record_kind = 'development'
              and not exists (select 1 from geo.n5_serving_membership m where m.zcta5 = zz.zip::bpchar and m.source_key = p.source_key)
            group by p.source_key, p.registry_id, p.status),
         nw as (select k.source_key, k.registry_id, k.status, k.late,
                       (select string_agg(distinct u.reason_code, ',' order by u.reason_code) from geo.n5_generation_unresolved u
                         where u.generation_id = gen and u.source_key = k.source_key) reason
                  from k where not k.anywhere),
         ew as (select registry_id, count(*) n from k where k.anywhere group by registry_id)
         select jsonb_build_object(
           'nowhere_count', (select count(*) from nw),
           'nowhere', coalesce((select jsonb_agg(jsonb_build_object('source_key', source_key, 'registry_id', registry_id, 'status', status,
                         'created_after_cutoff', late, 'reason', reason) order by source_key) from nw), '[]'::jsonb),
           'elsewhere_by_registry', coalesce((select jsonb_object_agg(registry_id, n) from ew), '{}'::jsonb))) body
      from (select distinct c.zip from public.bsky_maps_priority_classification c
             where c.class = 'eligible' and c.zip ~ '^[0-9]{5}$' and (p_zips is null or c.zip = any (p_zips))) zz
    ) t), '{}'::jsonb));
end $$;

revoke all on function public.hs_zip_chip_causes(text[]) from public, anon;
grant execute on function public.hs_zip_chip_causes(text[]) to authenticated;
