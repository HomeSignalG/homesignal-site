-- Map 1 draws Tillamook County's land-use cases from their stored point (Oregon Phase 1, 2026-12-03)
--
-- WHAT. tillamook-county-land-use-cases (platform county_cases) sat in geo.n5_accepted_source as treatment
-- NOAUTH. scripts/n5_classify_sources.py would classify a county_cases source PROVEN, but it inserts with
-- `on conflict do nothing`, so the existing NOAUTH row blocked it and every generation filed the source's keys
-- REGISTRY_NOAUTH. ZIP 97149 (Neskowin) therefore served none of the county's cases.
--
-- WHY PROVEN IS RIGHT. The connector (sources/county-cases.ts) joins a case to the tax lots its own text names and
-- stores the parcel point itself, labelled approximate; N5 recovery must never re-fetch it. PROVEN serves the stored
-- point (geo.n5_gen_prepare_publish, part D, D6), the same treatment as every other non-ArcGIS source.
--
-- APPLIED 2026-12-03 through Supabase execute_sql; read back treatment = PROVEN, no generation BUILDING.
-- TAKES EFFECT with the next generation that opens; the ACTIVE generation is unchanged.
-- Apply only while no generation is BUILDING.

do $$
declare
  v_t text;
  v_building int;
begin
  select count(*) into v_building from geo.n5_generation where state = 'BUILDING';
  if v_building > 0 then
    raise exception 'a generation is BUILDING; apply after it finishes';
  end if;

  select treatment into v_t from geo.n5_accepted_source where registry_id = 'tillamook-county-land-use-cases';
  if v_t = 'PROVEN' then
    raise notice 'already applied';
    return;
  end if;
  if v_t is distinct from 'NOAUTH' then
    raise exception 'tillamook-county-land-use-cases treatment is %, expected NOAUTH', v_t;
  end if;

  update geo.n5_accepted_source set treatment = 'PROVEN'
   where registry_id = 'tillamook-county-land-use-cases' and treatment = 'NOAUTH';

  select treatment into v_t from geo.n5_accepted_source where registry_id = 'tillamook-county-land-use-cases';
  if v_t is distinct from 'PROVEN' then
    raise exception 'post-check failed: treatment %', v_t;
  end if;
end $$;

-- ROLLBACK (run only while no generation is BUILDING):
--   update geo.n5_accepted_source set treatment = 'NOAUTH' where registry_id = 'tillamook-county-land-use-cases';
