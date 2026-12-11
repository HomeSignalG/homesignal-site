<!-- CLAUDE.md lines 4951-5080 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 8 of 13 -->
  the city; **standing answer: an empty open-data catalogue is not evidence a city publishes
  nothing — probe the city's own GIS host before recording a rejection.** Both vocabularies are
  complete and each sums to EXACTLY 70,791: **4 `PERMIT_STAT`** (DONE 42,488 → operating ·
  OPEN 28,222 → proposed · EXPR 64 + VOID 17 → excluded) and **238 `PER_TYPE_DESC`** (not the
  brief's "250+"), enumerated three agreeing ways — groupBy `n DESC`, groupBy `n ASC` (the
  Mesa/Gilbert `$limit`-truncation defence) and `returnDistinctValues` → **0 unclassified**.
  Go-live: **78 ZIP pages carry 96,352 Phoenix records**, and across every one of them
  **0 missing `record_url`, 0 missing coordinates, 0 unclassified, 0 non-`point` scope**.
  Bidirectional gate proof with live receipts: Phoenix rides **AZ/Maricopa pages ONLY**
  (78 ZIPs, cache-wide), while 85701 (Pima) and 85122 (Pinal) returned 0 through the deployed
  engine; `test/phoenix-connector.test.mjs` asserts the stronger unit fact that an
  out-of-coverage ZIP **never fetches** the layer. Prior sources unchanged (Tucson 24+26 ZIPs,
  Mesa 25, Scottsdale 13, Gilbert 9, Casa Grande 3, UDOT 104).
  ⚠️ **`recency_days` is 365, NOT the brief's 1095 — the brief's own 3.5 MB ceiling was
  measured, not assumed.** Deployed at 1095 first and measured live via `pg_net` with nothing
  persisted: 85003 **7.16 MB**/9,375 records · 85008 4.74 · 85015 4.65 · 85032 3.62 — every
  probe ZIP over the ceiling, so the named contingency could not satisfy the constraint it was
  given for. At 365 the same ZIPs land at 2.84 / 1.80 / 1.79 / 1.51 MB, and the choice is
  verified against **all 136 modelled Maricopa ZIPs** (not a sample): worst case 85006 at
  3,954 records → **3.21 MB cached, 0 of 136 rows over 3.5 MB**. The window is exact — oldest
  surviving `file_date` 2025-07-28. **Two more standing answers:** (a) **`record_url_precision:
  "none"` does not exist** — the connector's type is `"record" | "dataset"` and the
  anti-fabrication gate requires every site to carry a URL; both Phoenix per-record URL patterns
  were probed and neither discriminates (`/pdd/search/permits/<num>` renders
  `<title>P&D Online - Error</title>`; `?permitNumber=<num>` returns the same search shell as
  the bare path), so it is `dataset` precision on the city's own permit search. (b) **`use_type`
  is a CLOSED six-value vocabulary** (`lib/map.js::TYPE_EXACT`), so the brief's "Other" bucket is
  written as **`Development`** — the generic member that maps to the "Other project" circle;
  an off-vocabulary `"Other"` would miss `TYPE_EXACT` and fall through to keyword guessing.
  Self-describing values were resolved against the layer's **own `PER_TYPE` department code**
  (a live `PER_TYPE × PER_TYPE_DESC × SCOPE_DESC` crosstab): `F####` is the Fire range, and
  **63 of its 136 values are not `FP `/`FIRE`-prefixed** (DEDICATED FUNCTION MONITORING F175,
  PRE-ACTION SYSTEM F107, PRIVATE FIRE FLOW TEST F810 …). 🛑 **CORRECTED 2026-12-04 (founder):
  the fire range is NOT Civic/Public.** Fire-prevention (FP) types are a code-compliance class, not a
  subject, and all 96 stay mapped to "other project". A permit is Civic by its SUBJECT: its own title
  names a school (`HS.projectType.civicSubjectName`, opt-in `civic_subject` on this entry), or the source itself
  states a Civic/Public class (AVIATION FACILITY). Nothing else is inferred; see
  `docs/maps-go-live-governance.md` §0ab. Where the fire permit's SUBJECT is industrial (INDUSTRIAL
  OVEN, WRECKING YARDS, HIGH PILE COMBUSTIBLE STORAGE …) the subject wins, and solar PV (5,558 rows)
  is Utility, not a fire inspection.
  ⚠️ **CI status, so nobody re-investigates: `verify-development` FAILED (run 30319267075) but
  NO Phoenix page is in its failure list** — 390 lines over 165 ZIPs, the only Arizona-range
  entries being 85724 + 85745, **both Tucson/Pima**; **0 of the 136 Maricopa ZIPs failed**. It is
  pre-existing and *improving* for AZ (the pre-change run 30305825744 had **8** failing 85xxx
  ZIPs, all Tucson/Pima → now 2), with the 97→390 growth entirely in Dallas 75xxx / NV 89xxx /
  San Diego 92xxx from PRs #413-415; 385 of the 390 lines are the `counts.* !== rendered rail`
  class already red on `main` (three consecutive ~3 h failures) that `claude/verify-development-fa…`
  owns. **`verify-geocodes` was CANCELLED at 6:00:18 — GitHub's hard 6 h job cap, not a failure**
  — and had nothing to check here regardless: **all 96,352 Phoenix records are
  `geo_precision:"point"` with 0 geocoded**, and source-supplied geometry is never fenced. The
  containment check was run directly instead: pins span lat 33.2907–33.8892 / lng −112.3078–−111.7597
  against the publisher's declared extent 33.2905–33.8929 / −112.3044–−111.7589, and the **2
  records of 96,352** outside it are real (11580 W INDIAN SCHOOL RD ≈ 115th Ave, ZIP 85392, two
  TCO cases) — **new standing answer: a declared ArcGIS `extent` is cached metadata, not a
  containment guarantee; a small overshoot is not a geocoding defect.**
  Receipts: docs/source-registry.md "PHOENIX BUILDING PERMITS".
- 🟢 **AUSTIN ZONING CASES wired — `austin-zoning-cases` (socrata, registry 85 → 86)**
  (live-verified 2026-07-28). City of Austin's own portal, dataset `edir-dcnf`, 6,919 rows,
  fresh (`data_portal_update` 2026-07-27). Config only. **New standing answer (so no session
  re-derives): a Socrata entry using `spatial_zip_radius_mi` MUST also set `spatial_point_col`
  — without it the connector QUARANTINES the entry and emits ZERO records**
  (`sources/socrata.ts`: `if (spatial && (!deps.zipCentroid || !entry.spatial_point_col))`).
  That is the Arlington / `harris-county-permits` failure class: config that looks complete,
  passes every unit test, and silently produces nothing. Austin publishes a Point column
  `location` alongside its flat `latitude`/`longitude`, and the exact SoQL was verified before
  wiring — `within_circle(location, 30.2672, -97.7431, 4828)` → 2,201 rows with real coords and
  links. Both vocabularies are complete and sum to EXACTLY 6,919: **22 `detailed_status`**
  (operating 5,386 · exclude 902 · approved 337 · proposed 294, none in two buckets) and
  **12 `sub_type`** → 0 unclassified. `link` is 100% populated so `record_url_precision` is
  `record` (a real per-case `abc.austintexas.gov` URL, never a template). Smoke (deployed run
  30316761128): 78701 451 → 2,318 sourced · 78702 682 → 2,489 · 78704 907 → 2,416, with
  **1,818 / 1,753 / 1,448 Austin records and 100% of them pinned, 0 missing `record_url`,
  0 unclassified**; rows land at 2.18–2.35 MB, under the working ceiling. Gate proof: rides
  TX/Travis pages ONLY. ⚠️ **Correction to the brief's expectation:** the 1,019 rows with no
  lat/lng do NOT "list without pinning" — a row with no `location` can never satisfy
  `within_circle`, so it drops at source; hence 100% pinned rather than an 85/15 split.
  Receipts: docs/source-registry.md "AUSTIN ZONING CASES".
- 🟢 **POLYGON WIRE PASS #2 — NDOT · Dallas SUPs · Henderson ×2 wired (registry 81 → 85)**
  (live-verified 2026-07-27). **Config only** — all four are polygon layers riding the
  `featurePoint()` centroid path from the pass below. `nvdot-project-boundaries` (STATEWIDE NV,
  563), `dallas-specific-use-permits` (TX/Dallas, 1,338, **525-value `SPECIFICUSE` type_map**),
  `henderson-residential-permits` (NV/Clark, 28,391) and `henderson-commercial-permits`
  (NV/Clark, 8,490). Every vocabulary enumerated live; **each set sums exactly to its layer
  count**. Smoke (deployed run 30314664115, 7 ZIPs, all 200): 75201 · 75202 Dallas both 0 → ~400
  sourced; 89002/89011/89012 Henderson 0-1 → 4,400/3,933/4,888; 89101 Las Vegas 369 → 420; 89501
  Reno 65 → 137. **Across all 14,028 records from the four new sources: 0 missing `record_url`,
  0 missing coordinates, 100 % `scope:"point"`, 0 unclassified except the 2 NDOT rows whose
  `Project_Type` is null** (logged, never guessed). Bidirectional gate proof: Dallas rides ONLY
  TX/Dallas, Henderson ONLY NV/Clark, NDOT ONLY NV (Clark + Washoe).
  **Four standing answers (so no session re-derives):** (a) **`extra_where` can NEVER work around
  a `where=1=1` failure** — `buildWhere()` always prefixes the spatial zipClause `1=1` and ANDs
  `extra_where` after it, so the connector sends `1=1 AND (…)` regardless; the reported NDOT
  "1=1 → HTTP 500" quirk did not reproduce anyway (200/563, and 200/52 features on the exact
  connector query shape). (b) A server reported as returning **0 counts from groupBy may simply
  work** — Henderson's did, and that surfaced 2 STATUS values and 3 CASETYPE values the brief had
  missed. (c) **A `null` is not the string `"None"`** — Dallas's 3 "None" rows are JSON null and
  fail closed. (d) **Never let a keyword default swallow self-describing values**: the brief's
  Dallas rules would have labelled `Electrical Substation`, `Power Plant`, `Quarry`, `Meat
  Packing`, `Multifamily`, `College`, `Airport` and `Nursing Home` as **Commercial**, and
  `use_type` drives the pin SHAPE — the added keywords are recorded verbatim in the entry's
  `_receipts`. Henderson is wired **https** (workbook said http); the repo's own
  `official-links` guard caught it and https returns identical counts.
  ✅ **Henderson row size RESOLVED — `recency_days: 1095` on both entries** (live-verified
  2026-07-27): 89012 **4.68 → 1.00 MB**, 89002 4.18 → 1.30, 89011 3.72 → 1.54, all far under
  3.5 MB, with 0 missing coords / 0 missing `record_url` and control ZIPs (75201, 89101)
  unchanged. `APPLICATIONDATE` was chosen over `ISSUEDATE` because it is 100% populated
  (28,391/28,391 and 8,490/8,490 vs ISSUEDATE's 27,280) AND is when the permit process STARTED;
  it is `esriFieldTypeDate`, so the `DATE '<cutoff>'` literal applies (no Anaheim string-compare
  workaround). The window is exact — oldest surviving `file_date` is 2023-07-28, the 1,095-day
  boundary. ⚠️ **New standing correction: the "3.5 MB / 3,160-site Minneapolis 55407"
  high-water mark quoted across these docs is STALE.** With Henderson trimmed, the real ceiling
  is **CLEVELAND — 44127 at 5.98 MB / 5,511 sites** (plus 44104/44115/44102/44103/44113 all
  above 5 MB). Recency is not the lever there: `cleveland-issued-building-permits` is already
  windowed to 365 days and supplies 5,471 of 44127's 5,511 sites by itself — it is raw permit
  density in a 3-mile circle, so the levers are `spatial_zip_radius_mi` or an `out_fields`
  projection. Not touched (out of scope, and radius changes what residents see); logged with
  numbers. Receipts: docs/source-registry.md "POLYGON WIRE PASS #2".
- 🟢 **POLYGON / POLYLINE GEOMETRY PASS — the ArcGIS connector can now PIN non-point layers;
  5 sources wired (registry 76 → 81 entries)** (live-probe + unit-verified 2026-07-27). Until
  now `sources/arcgis.ts` flattened **point geometry only**, so every polygon/polyline layer
  produced records with **no coordinates** — listed, never pinned on the 2D / satellite / focus
  views. New `featurePoint()` resolves a pin from the feature's OWN geometry: point `{x,y}`
  (unchanged) → the server's centroid → polygon `rings` via a signed (shoelace) area-weighted
  centroid, holes subtracting and multipart parts combining → polyline `paths` at half the
  cumulative length of the longest path (a point ON the line). No geometry still yields no
  coordinates — the record stays area-scoped, never a fabricated pin. **The derivation is not a
  convenience approximation: it reproduces ArcGIS's own `returnCentroid` to 2.6e-5° (~2.9 m) and
  8.3e-6° (~0.9 m) on the two layers that publish both.**
  **New standing answer (so no session re-derives): `returnCentroid` is OPT-IN per registry
  entry (`return_centroid`), NEVER derived from "geometryType is not `esriGeometryPoint`."**
<!-- END chunk 8 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
