# How a township council reaches its ZIP pages: options (draft, 2026-11-30)

Status: a note for a founder decision. Nothing here is built, and `zip_government_places` is unchanged.

## The problem
`public.zip_government_places` (docs/zip-government-bodies.sql) admits a place only when its Census funcstat is A or B
(incorporated). A New Jersey township is a county subdivision; Census gives it no place row, only CDPs (funcstat S) inside it.
So the Woodbridge Township city community (`223b7fb7-485f-484a-9398-76609f6c7899`) is reachable by no ZIP page, notice or
digest through the existing link. Measured 2026-11-30 (`geo.zcta_place_overlap`, 07001 = Avenel CDP 0.91 + Port Reading CDP 0.09, both S).

## Option A: a narrow township override (recommended)
A small table of explicit pairs, e.g. `zip_government_overrides(zcta5, community_id, basis, added_on)`, read by
`zip_government_places` / `zip_government_city_links` next to the A/B rule. Share is NULL ("not measured"), since no county-subdivision
geometry is loaded; the page never prints a land share for it.
- **Blast radius: only the ZIPs you list.** For Woodbridge Township that is about 8 ZIPs, picked by the township's CDPs (which CDPs
  belong to the township is general knowledge, UNVERIFIED here): 07001, 07064, 07067, 07077, 07095, 08830, 08832, 08863;
  08861 (Hopelawn CDP, 0.09 of that ZIP) is a judgement call. Every other ZIP, in every state, is untouched.
- Each later township (NJ, PA, MI, MN ...) is its own reviewed row; nothing spreads by itself.
- Cost: one table, two function edits, a test, and one reviewed row per ZIP.

## Option B: loosen funcstat to admit CDPs
- **Blast radius: national.** CDP-ZIP pairs at 1% or more of the ZIP's land: **12,851 pairs across 8,804 ZIPs (69% of 12,751 pages)**, on
  9,666 CDPs. Today 22,891 incorporated pairs on 18,126 listings are admitted, so this adds more lines than it keeps.
- A CDP is a statistical area the county or township governs, not a government (the file's own rule, line 26). None of the 9,666 has a
  city community, so every added line would read "listed, no source".
- It would not link the township anyway: the community's geoid is NULL, not the CDP's.
- Not recommended.

## Out of scope / UNVERIFIED
County-subdivision (township) land shares; the township-to-CDP membership above; whether the digest's city widening
(`digest.py::_government_communities`) needs a matching change for override rows.
