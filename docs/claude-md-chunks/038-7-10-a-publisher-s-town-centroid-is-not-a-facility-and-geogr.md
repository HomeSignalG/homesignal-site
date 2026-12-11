<!-- CLAUDE.md lines 3362-3446 | piece 038-7-10-a-publisher-s-town-centroid-is-not-a-facility-and-geogr | chunk 1 of 1 -->
## 7.10 A PUBLISHER'S TOWN CENTROID IS NOT A FACILITY, AND GEOGRAPHY WAITS FOR IDENTITY (2026-09-24)

Two defects in the canonical DC geography layer (`docs/dc-step3b-canonical-geography.sql`,
rule_version 2). Both are fixed where they arose, upstream of `map1_dc_zip_members`.

**1. THE DAILY ATLAS BLACKOUT.** `dc_resolve_geography` reads coordinates only through
observations identity has already linked. Atlas's scheduled run landed at **14:26:42Z** on
2026-09-24, one minute after the hourly identity job at :25. At 14:35Z geography therefore saw
a current run linked to nothing, rewrote **all 2,870 live entities** as
`GEOGRAPHY_UNRESOLVED / NO_COORDINATES`, and Map 1 served **zero** canonical data centres until
identity ran again. 2026-09-23's run completed at 14:26:04Z, so the same hour-long outage is
inferred for that day too; the table keeps no history. Fix: the resolver **refuses**
(`REFUSED_IDENTITY_PENDING`, nothing written) while any current observation is unlinked, and the
last decided geography stands. Unlinked evidence is not evidence of absence.

**2. TOWN CENTROIDS PUBLISHED AS FACILITIES.** Atlas's `notes` say how each pin was derived.
For **262** data-centre records they say it is a city, town, county, community or area location,
e.g. "Coordinates are Ellendale city centroid", "the Pineville (county seat) centroid" or
"approximate to Oklahoma City". Many of these also carry `location.precision = 'exact'`. Such a
point decides which ZIP the town centre is in: a centroid shortcut arriving through source data.
Fix: a canonical `dc_location_basis(source, distribution, payload)`, keyed per source like
`dc_classify_observation`, classifies the pin as follows:
- `NON_SITE_AREA`: the resolver withholds it as `GEOGRAPHY_UNRESOLVED / PUBLISHER_AREA_POINT`.
  The publisher's own sentence rides in `provenance.location_basis_evidence`.
- `NON_SITE_ROAD`: flagged `PUBLISHER_ROAD_REFERENCE`, **not demoted**. It is not yet determined
  whether a pin bordering the site may place it.
- `UNSTATED`: no change.

The facility is **never deleted**; only its geography fails closed.

- ⚖️ **Precision over recall, on purpose.** A miss leaves today's behaviour; a false hit
  would remove a real site. Address geocodes, parcel and building points, industrial/technology
  **parks and centers**, and plain "approximate" are all UNSTATED. Historical sentences
  ("replace the earlier city-level geocode", "corrected ... from a city-centroid placeholder")
  and direction phrases ("parcel south of Eloy city center") never demote.
- 🔑 **Every one of the 1,183 real Atlas location sentences was adjudicated by hand** and is the
  fixture `test/dc_geography_pg/location_basis_corpus.csv`. The SQL agrees on all 1,183. In
  production, over all 2,187 current records, the six (type × basis) sets fingerprint-match the
  adjudicated prototype exactly (data_center area `548d71ab…`, road `ccc63fc8…`).
- ⛔ **The resolver never reads publisher text**; it reads the basis. A second source gets its
  own branch in `dc_location_basis`, not a regex in the resolver (offline pin 7c).
- **Edge ambiguity fails closed in `map1_dc_zip_members`.** A point touching more than one ZCTA
  (boundary-inclusive membership) publishes on neither page, never on the nearest. It measured 0
  of 3,497 candidate points when written.

Gates: `test/dc_geography_pg` (14 checks + 12 prohibited mutations) and S14 plus the
`edge_blind` mutation in `test/map1_dc_publication_pg`, both in `zip-membership-suite.yml`;
offline pins 7a–7f in `test/dc-canonical-geography.test.mjs`.

✅ **APPLIED TO PRODUCTION 2026-09-24 ~15:30Z (#1322 → `28c0fbe`).** All five function bodies
were fingerprinted against the merged files: `md5(prosrc)` equals the md5 of each
`as $fn$ … $fn$` body, byte for byte. The v1 resolver was run first, so the "before" state is
the healed v1 state and not the identity-pending outage. Both sides were read through
`map1_dc_zip_members` over all 12,722 registry ZIPs and pinned in
`public.dc_map1_before_20260924` and `public.dc_map1_after_20260924` (RLS on, no grants).
- **Resolver:** 3,530 entities · RESOLVED 2,134 → **1,789** · `PUBLISHER_AREA_POINT` **345**
  demoted. That is all types, including NON_DC; 262 is the data-centre subset. Flags: area
  **355** (the other 10 were already unresolved as rounded or multi-site), road **93**. Both
  exactly match the adjudicated prototype. The scheduled 15:35 run then rewrote nothing
  (idempotent).
- **Map 1 canonical markers:** 1,077 on 675 ZIPs → **970 on 613 ZIPs**, so **107 facilities
  withheld** from 98 ZIPs. **0 added, 0 moved.** All 107 are `PUBLISHER_AREA_POINT`, and **44**
  of them were labelled `exact`. OSM compatibility is unchanged at **845 / 290**. Pages carrying
  any data-centre marker went 816 → **759**; **57 lost their only marker**; **0 gained one**.
- **Invariants, on all 970 markers:** 0 not CONFIRMED_DC · 0 not RESOLVED POINT · 0 ineligible
  lifecycle · 0 without an http(s) evidence URL · 0 in ≠ 1 ZCTA · 0 on more than one page ·
  0 with non-Atlas authority (Epoch publication still 0) · 0 area-flagged. **46 road-flagged
  markers remain published**, deliberately (NOT_YET_DETERMINED). All 107 withheld entities
  still exist in `dc_canonical_entity`. `national_dc_for_zip` and `national_dc_zip_members`
  are still revoked from anon and authenticated.
- **Change receipts:** `docs/receipts/dc-atlas-area-point-withheld-2026-09-24.csv`, one row per
  withheld facility, carrying its ZIP, publisher id, name, operator, coordinates, precision,
  rule, the publisher's own sentence and evidence URL. It mirrors
  `public.dc_atlas_location_receipts_20260924`, fingerprint
  `md5(string_agg(publisher_record_id, ',' order by … collate "C"))` =
  `7c6ac04acc5358d1773586bbeed6d0d1` on both sides. All 107 sentences were re-read after apply:
  every one states that the pin is a place, not the facility. One is a **county** centroid
  (DC BLOX Camp Hall → Berkeley County).
- ⏳ **The identity guard is proven offline and in CI, NOT yet live.** Its first live test is
  the next Atlas landing after :25, roughly 14:26Z daily. The 14:35Z geography run should
  report `REFUSED_IDENTITY_PENDING` and Map 1 should keep **970**. Check that before quoting
  the guard as working in production.

---

<!-- END chunk 1 of 1 of piece 038-7-10-a-publisher-s-town-centroid-is-not-a-facility-and-geogr | last chunk of this piece -->
