-- Map 1 reads Michigan DOT STIP geometry from the publisher, not from one stored point (2026-12-05)
--
-- WHAT. mdot-stip-projects sat in geo.n5_accepted_source as treatment PROVEN. PROVEN serves ONE stored
-- point per source_key (geo.n5_gen_prepare_publish, part D, D6): it counts the distinct non-null (lat,lng)
-- over every captured row of the key, and a key with more than one is MULTI_COORD_UNRESOLVED, which the
-- generation files as POINT_REJECTED. Every night's generation therefore dropped those keys from Map 1.
--
-- WHY. The publisher's layer (MdotStip FeatureServer/2) is esriGeometryPoint with 4,134 features over 2,201
-- JOBNET_IDs, and a job commonly has several points (LOC_ID 0, 1, ...). Measured 2026-12-05 on the publisher:
--   JOBNET_ID 215962  2 features  N Bush St (inside ZIP 48854) and Pine Tree Rd, ~10 km apart
--   JOBNET_ID 226633  4 features  2 distinct points ~18 m apart (LOC_ID 0 and 1), each row repeated per phase
-- Measured on production, generation n5-national-2026-12-04: 123 mdot keys MULTI_COORD_UNRESOLVED, and the five
-- other statewide road-program sources (nj-stip-projects, indot-spms-active-projects, mndot-stip-roadway-projects,
-- hdot-active-design-projects, adot-tip-fy2026-2030) are all RECOVERY with 0 such keys. ZIP 48854 showed
-- 3 of its 5 mdot rows with no membership because of it.
--
-- WHY RECOVERY IS RIGHT. scripts/n5_classify_sources.py derive() classifies an ArcGIS layer WITH geometry
-- (point included) as RECOVERY: the build re-reads the publisher's own geometry for each key. recover_shard
-- (scripts/n5_shard.py) preserves publisher feature multiplicity, one row per source_key x OBJECTID, and fetches
-- by column_map.case_number (JOBNET_ID here). The PROVEN row was the outlier; no document records a reason for it.
-- Giving the key one coordinate, or splitting its source_key per ZIP, would invent a location or break the key's
-- durable identity, so neither was done.
--
-- TAKES EFFECT with the next generation that opens; the ACTIVE generation is unchanged. The pre-activation
-- proof still decides whether that generation is switched on. Apply only while no generation is BUILDING.
-- NOT APPLIED when this file was written.

do $$
declare
  v_t text;
  v_building int;
begin
  select count(*) into v_building from geo.n5_generation where state = 'BUILDING';
  if v_building > 0 then
    raise exception 'a generation is BUILDING; apply after it finishes';
  end if;

  select treatment into v_t from geo.n5_accepted_source where registry_id = 'mdot-stip-projects';
  if v_t = 'RECOVERY' then
    raise notice 'already applied';
    return;
  end if;
  if v_t is distinct from 'PROVEN' then
    raise exception 'mdot-stip-projects treatment is %, expected PROVEN', v_t;
  end if;

  update geo.n5_accepted_source set treatment = 'RECOVERY'
   where registry_id = 'mdot-stip-projects' and treatment = 'PROVEN';

  select treatment into v_t from geo.n5_accepted_source where registry_id = 'mdot-stip-projects';
  if v_t is distinct from 'RECOVERY' then
    raise exception 'post-check failed: treatment %', v_t;
  end if;
end $$;

-- ROLLBACK (run only while no generation is BUILDING):
--   update geo.n5_accepted_source set treatment = 'PROVEN' where registry_id = 'mdot-stip-projects';
