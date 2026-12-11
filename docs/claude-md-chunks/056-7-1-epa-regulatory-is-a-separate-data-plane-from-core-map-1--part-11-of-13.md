<!-- CLAUDE.md lines 5330-5468 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 11 of 13 -->
  permit classes (signs, electrical, easy-permit, elevator, scaffolding) are dropped AT
  SOURCE via `extra_where` (only NEW CONSTRUCTION / RENOVATION-ALTERATION /
  WRECKING-DEMOLITION / PORCH count), 365-day recency, fail-closed status buckets.
  Dense-metro note: adjacent Chicago pages' 3-mi circles overlap, so the same permit
  legitimately appears on neighboring ZIP pages (per-page counts are honest; heaviest row
  618 KB — well under the MN 3.5 MB adaptive-loader ceiling). The corrected-URL retries
  closed all five first-pass rejections with FIRM receipts — none wireable: Rockford org
  live but 0 permit services, Champaign's "Building_Permit_Data" is a mislabeled 1-row
  subdivision polygon layer, Will County's real root (gis.willcogis.org) exposes 0 public
  permit services, Kane publishes only adopt-a-highway/bridge layers, DuPage's
  address-points is an address registry (not permits). Receipts: docs/source-registry.md
  "ILLINOIS WIRE PASS". Reproducible seed: docs/illinois-development-reports-seed.sql.
- 🟢 **MICHIGAN IS LIVE UNDER THE SUBSTANCE GATE — 360/360 modeled MI ZIPs cached, 5
  first-party permit sources, 331 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Seventh development state, and the first with a FRESHNESS-FIRST gate on
  the headline source: the Detroit BSEED trio was verified FRESH before wiring (max
  issued_date — building/trades 2026-07-14, demolition 2026-07-10; pg_net max-stat
  receipts). Every modeled MI ZIP has a cached row (zipcodes v3.0.0 centroids, 0
  quarantined) and a materialized page — **355 pass + 5 coverage_coming honest empties;
  0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **50 of 360 ZIPs
  dev-backed (14%), 27,506 dev records** via 5 sources: **detroit-building/trades/
  demolition-permits** (native zip_code + own lat/lng; issuance ledgers with NO status
  column → NEW additive arcgis **`status_const`** option, guarded by `issued_date IS NOT
  NULL`; **Trades kept — FOUNDER-SPECIFIED trio**, unlike the trades-noise drop in
  WA/MN/IL; single-entry revert restores comparability), plus two corrected-URL retry
  captures: **ann-arbor-energov-permits** (Tyler EnerGov behind the city's Public Permit
  Map web map; fresh 2026-07-14; **per-record STREAMURL → stream.a2gov.org,
  record-precision**; Building kept / trades dropped; spatial ZIP scoping) and
  **independence-twp-construction-permits** (the "Oakland County" retry's real find —
  10,020 rows fresh 2026-07-09, extent = the township only, named honestly; public view
  NULLs addresses — rows place by their own points). **The recon "lexicon lacks
  issued_date" flag was a TYPE gap**: Detroit's dates are `esriFieldTypeDateOnly`
  (string-serialized) and the monitor recognized only `esriFieldTypeDate` — both now
  count (standing answer; the engine's `DATE '…'` recency literal was live-verified
  against DateOnly). Firm rejects with receipts: Grand Rapids (org-scoped: 0 permit
  layers; SESC service = base layers; EPA_* = aggregate counters), Macomb (live host, no
  public REST), Kent (no org; AGO hits are DE/RI Kent — cross-state trap), Lansing (both
  domains dead). Also: unknown `<guess>.maps.arcgis.com` subdomains return the GENERIC
  anonymous portal (a 200 there is NOT an org). Receipts: docs/source-registry.md
  "MICHIGAN WIRE PASS" + "MI checkpoint C". Reproducible seed:
  docs/michigan-development-reports-seed.sql.
- 🟢 **MASSACHUSETTS IS LIVE UNDER THE SUBSTANCE GATE — 627/627 modeled MA ZIPs cached
  (incl. the founder-approved SUFFOLK 35-ZIP EXPANSION), 4 first-party permit sources,
  587 pages auto-indexable (no manual flip)** (DB-verified 2026-07-15). Eighth
  development state, and the first with a **CKAN source**: the new ADDITIVE
  `sources/ckan.ts` connector (datastore_search_sql; same coverage-gate/fail-closed/
  anti-fabrication contract as socrata/arcgis; offline unit-tested incl. a bidirectional
  gate proof) carries **boston-approved-building-permits** — fresh same-day (issued_date
  2026-07-15T01:47), native `zip` + own lat/lng over 656,762 rows, statuses verbatim
  (Open+Issued→approved, Closed→operating, Stop Work→exclude), FOUNDER WHITELIST (keep
  Erect/New Construction, Long Form/Alteration, Amendment to a Long Form, Foundation,
  Use of Premises; DROP Short Form Bldg Permit — 189k minor jobs), founder-accepted
  dataset-precision record_url (no per-row URL column — templating one would be
  guessing). Boston pages exist because the **Suffolk expansion** modeled 35 standard
  ZIPs (Boston/Chelsea/Revere/Winthrop, migration `suffolk_boston_zip_expansion`) under
  the existing county root. Plus the **Cambridge Socrata trio** (new-construction /
  addition-alteration / demolition; fresh daily; Active/Complete verbatim; Socrata
  `point` column → the IL spatial within_circle option, zero new code). Every modeled
  MA ZIP has a cached row (zipcodes v3.0.0, 0 quarantined — 05501/05544 are Andover IRS
  ZIPs physically in MA) and a materialized page — **610 pass + 17 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **53 of
  627 ZIPs dev-backed (8%), 22,112 dev records.** The **bidirectional coverage-gate
  proof ran with live receipts**: 02128 carries ONLY boston-*, 02138 ONLY cambridge-*
  (the Suffolk entry stayed off the Middlesex page), 48226 ONLY detroit-* — plus the
  unit-level never-fetches assertions. Statewide/metro rejects with receipts: no MA
  statewide per-record permit source exists (MassGIS = MassDEP environmental permits +
  polygons; data.mass.gov is a Hub, not Socrata); **Worcester STALLED at 2025-09-09**
  (→ nightly reprobe list; NOTE: AGO hosted-table LIKE counts are unreliable — order-by-
  desc is the freshness probe); Springfield has no first-party source; Somerville
  ungeolocatable. Receipts: docs/source-registry.md "MASSACHUSETTS WIRE PASS".
  Reproducible seed: docs/massachusetts-development-reports-seed.sql.
- 🟢 **NEW YORK IS LIVE UNDER THE SUBSTANCE GATE — 764/764 modeled NY ZIPs cached (incl.
  the FIVE-BOROUGH EXPANSION), 2 first-party permit sources, 734 pages auto-indexable
  (no manual flip)** (DB-verified 2026-07-15). Ninth development state, state 1 of the
  founder's four-state run. **Key structural fix:** NY's modeled counties didn't include
  the NYC boroughs, so the DOB feeds had zero page lift until migration
  `nyc_borough_zip_expansion` (Boston precedent) added the New York/Kings/Queens/Bronx/
  Richmond county roots + 245 `level=zip` pages (zipcodes v3.0.0; 10470 excluded — already
  live under Westchester via the Census crosswalk); NY 519→764 ZIP pages, 0 dup slugs.
  Every ZIP has a cached row and a materialized page — **758 pass + 6 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **210 of 764
  ZIPs dev-backed (27%), 66,006 dev records** — ⚠️ **CORRECTED 2026-08-02: every one of those
  records came from `nyc-dobnow-approved-permits` alone. `nyc-dob-permit-issuance` contributed
  ZERO and had never placed a record** — its `issuance_date` is TEXT in MM/DD/YYYY while the
  connector emitted an ISO literal, so the comparison was lexicographic and matched nothing
  (ZIP 11214: 23,761 rows unfiltered → 0 with the connector's own clause). The "still updates
  daily for pre-DOB-NOW jobs" description below was true of the DATASET and false of our
  ingest of it. Fixed the same day via the additive `recency_expr` escape hatch in
  `sources/socrata.ts`; see docs/source-registry.md "DEFECT: nyc-dob-permit-issuance". Via
  **nyc-dobnow-approved-permits** (Socrata
  rbx6-tga4, fresh same-day; native zip + lat/lng; Permit Issued/Signed-off verbatim; 5 of
  21 verbatim work_types kept — General Construction/Structural/Foundation/Earth Work/Full
  Demolition; 16 noise types dropped at source) + **nyc-dob-permit-issuance** (ipu4-2q9a
  BIS legacy — still updates daily for pre-DOB-NOW jobs; ISSUED/RE-ISSUED→approved,
  IN PROCESS→proposed, REVOKED excluded, 11k blanks fail closed; NB/DM/AL/FO whitelist
  drops EW 1.79M equipment-work rows, PL, EQ fences/sheds, SG signs at source). Receipts:
  Brooklyn 11201 → 1,013 permits, UWS 10025 → 748, Staten Island 10306 → 716; Buffalo/
  Rochester/Hempstead honest-0 on the facilities floor. Firm rejects with receipts:
  Buffalo (every catalog permit item is a restricted VIEW — 403 "Cannot read rows"),
  Syracuse (STALLED 2025-08-16 → nightly reprobe list), Rochester (no permit layer;
  demolitions token-required), Albany (no portal; state copy frozen 2013), NY State (no
  per-record source), Yonkers/Westchester/Nassau/Suffolk NY (no portals found). Receipts:
  docs/source-registry.md "NEW YORK WIRE PASS". Reproducible seed:
  docs/new-york-development-reports-seed.sql.
- 🟢 **CALIFORNIA IS LIVE UNDER THE SUBSTANCE GATE — 523/523 modeled CA ZIPs cached, 2
  first-party permit sources, 461 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Tenth development state, state 2 of the founder's four-state run, and the
  first with a **published-CSV source**: the new ADDITIVE `sources/csv.ts` connector
  (fetch-ONCE-per-cache-window module memo; include_types/recency/column projection at
  parse time; same coverage-gate/fail-closed/anti-fabrication contract; 18 offline unit
  checks incl. a bidirectional gate proof) carries **san-diego-approved-permits** — fresh
  same-day (max APPROVAL_ISSUE_DATE 2026-07-15 over 28,515 YTD rows, 15.0 MB file), 10
  construction/land-use types kept of 151 type|status combos (Traffic Control 5,807 +
  trades/PV/signs dropped at parse), **RECORD-precision record_url VERIFIED** (the OpenDSD
  API discriminates real-vs-bogus ApprovalIds — the SPA shell alone did NOT; new standing
  answer), and spatial ZIP scoping on each row's OWN coords (which self-excludes the
  file's garbage-coordinate rows — max GIS_LONGITUDE=324108.6 observed). Plus
  **anaheim-land-use-cases** (arcgis geometry-less TABLE → Boulder geocode path; 23
  statuses verbatim; **string `yyyy/mm/dd` dates → recency rides in extra_where as a
  string compare, never recency_days' `DATE` literal** — standing answer). Every modeled
  CA ZIP has a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  page — **496 pass + 27 coverage_coming honest empties; 0 unsourced, 0 count mismatches,
  0 point sites missing coords**. **69 of 523 ZIPs dev-backed (13%), 21,864 dev records.**
  Two engine hardening pieces shipped with this build: **slice-based parseCsv** (the naive
  per-char parse blew the edge worker's CPU budget on the 15 MB file — WORKER_RESOURCE_LIMIT
  546 after 37 s; now <400 ms, unit-test-identical) and the **recon-fetch `csv_stats`**
  aggregate (runner-side distinct-counts/max-date receipts for files pg_net can't carry).
  Firm rejects with receipts: San Jose planningpermits30 (every row carries the single
  opaque status code "30" — nothing to map verbatim, fail-closed) + the 60-180-day
  companion; Sonoma county datasets (no city/ZIP/coords — cannot scope or geocode).
  Receipts: docs/source-registry.md "CALIFORNIA WIRE PASS". Reproducible seed:
  docs/california-development-reports-seed.sql.
- 🟢 **UTAH + ARIZONA MAPS COVERAGE PASS — 5 first-party sources wired; UT 16→102 and AZ
  38→74 ZIP pages carrying REAL map records** (DB-verified 2026-07-27). Scope was the
  `0032Maps.IngestFeedInventory.xlsx` brief. **Config only — no connector, engine or schema
  change.** **New standing answer (so no session re-derives): the workbook's "Live" column is
  COVERAGE-GATE based, not record based** — a registry entry declaring `{state,county}` makes
  every ZIP page in that county count as Live even where no record lands. Measured as the brief
  actually defines Live ("actual source data populating the satellite, street and focus maps"),
<!-- END chunk 11 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
