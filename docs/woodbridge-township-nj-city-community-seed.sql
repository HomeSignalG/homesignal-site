-- Woodbridge Township NJ city community, 2026-11-30 (founder-approved; QUEUE.md item 7).
-- level=city, zip_codes '{}' (the ZIP pages stay parented to Middlesex County), parent = Middlesex County NJ.
-- census_place_geoid is NULL on purpose: the Census place table (geo.zcta_place_overlap) has no row for the township
-- itself, only CDPs (Woodbridge CDP 3481950, Avenel CDP 3402350 ...), and a CDP is not the government.
-- A NULL geoid is accepted by the schema (nullable; one other city, cedar-valley, has it) and by every repo guard
-- (none reads census_place_geoid; check_feed_geography reads slug|id|level|parent_id only).
-- Source: https://www.twp.woodbridge.nj.us/AgendaCenter/Council-5 (CivicPlus AgendaCenter, category "Council").
-- Feed: homesignal-ingest feeds.csv mtg-woodbridge-nj-city-catchall (staged active=FALSE).
-- NOT read by any ZIP page yet: ZIPs 07001 and 07095 overlap only CDPs, which zip_government_bodies does not admit.
insert into public.communities (name, county, state, zip_codes, level, parent_id, government_topics, slug, census_place_geoid)
select 'Woodbridge Township', 'Middlesex', 'NJ', array[]::text[], 'city', p.id, array[]::text[], 'woodbridge-township-nj', null
from public.communities p
where p.id = 'c4168c04-1835-49b0-8f8d-f26c831a1fe1' and p.level = 'county' and p.slug = 'middlesex-county-nj'
  and not exists (select 1 from public.communities c where c.slug = 'woodbridge-township-nj');
-- applied 2026-11-30: Woodbridge Township 223b7fb7-485f-484a-9398-76609f6c7899 (communities 726 -> 727 across city+county levels,
--   registry fingerprint 21c5d6c5101e1c5cc09d8fe4c453f55c equal to the live md5 over slug|id|level|parent_id collate "C").
