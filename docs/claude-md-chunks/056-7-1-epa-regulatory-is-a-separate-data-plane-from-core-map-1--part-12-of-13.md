<!-- CLAUDE.md lines 5469-5607 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 12 of 13 -->
  the true baseline was **UT 16/310 and AZ 38/364**, not the 65 and 136 the workbook reports.
  Always count `development_reports` sites with a non-null `source_registry_id`, excluding the
  EPA facilities floor. Wired: **tucson-commercial-building-permits** + **tucson-residential-building-permits**
  (AZ/Pima — the city's own PDSD `PermitsCode` MapServer layers 81/85; 4,805 + 19,388 rows;
  per-record Tyler EnerGov `CSS_URL` → RECORD precision; commercial has native POSTALCODE,
  residential has NO ZIP column so it rides spatial 3-mi — Pima 0→31 ZIPs, 12,112 records),
  **gilbert-energov-permits** (AZ/Maricopa — 214,662 rows, native AddressZip + per-record
  Latitude/Longitude columns), **casa-grande-active-development-sites** (AZ/Pinal — the ONLY
  wireable first-party per-record source found for Pinal; the county's own Accela FeatureServer
  fails DNS), and **udot-active-projects** (UT STATEWIDE — the Utah analogue of the workbook's
  own TxDOT-PIA "Utilities / Infrastructure" row; `coverage:[{state:'UT'}]` with no county, which
  the registry contract permits for a statewide dataset; 358 active projects lift **102 UT ZIPs
  across 14 counties**, incl. Weber 14/14 and Davis 10/14 which were fully dark). Anti-fabrication
  + map-render invariants across all 25,611 UT/AZ records from all 10 sources: **0 missing
  `record_url`, 0 missing coordinates** — coordinates are what make a record renderable, and all
  three map views (2D/satellite/focus) read the same `MAP_SITES` dataset, so a point that renders
  in one renders in all three. Bidirectional gate proof with live receipts: Tucson records ride
  ONLY Pima pages, Gilbert ONLY Maricopa, Casa Grande ONLY Pinal, UDOT only UT counties.
  **Two more standing answers:** (a) **ArcGIS Online `search` with a `bbox` does NOT geo-filter** —
  UT and AZ bboxes returned identical result sets full of Louisville KY / Charlottesville VA /
  Kisumu Kenya lookalikes, so `bbox` is not a substitute for `orgid:` scoping; discovery must go
  through per-portal DCAT catalogs. (b) **`column_map` arrays JOIN values, they do NOT fall back**
  (`readCol`, `sources/arcgis.ts`) — so a multi-field date fallback is unavailable and one date
  field must be chosen on live non-null counts (UDOT `start_dat` 43/358 was rejected for
  `created_dt` 358/358 after a smoke refresh emitted 11 of 12 records with no date).
  **Still dark and documented, not wired:** UT Washington/Iron/Tooele/Cache-city and AZ
  Navajo/Coconino/Mohave/Cochise/Yuma/Santa Cruz/Apache have no wireable first-party per-record
  permit source — an unusable source is documented, never wired. Pima County's own
  `Development Permits`/`Development Plans` are live and fresh but **polygon** geometry, and the
  arcgis connector flattens point geometry only. Receipts: docs/source-registry.md
  "UTAH / ARIZONA MAPS COVERAGE PASS".
- 🟢 **ARIZONA IS LIVE UNDER THE SUBSTANCE GATE — 364/364 modeled AZ ZIPs cached, 2
  first-party permit sources, 230 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Eleventh development state, state 3 of the four-state run. **293 pass +
  71 coverage_coming honest empties** (rural desert ZIPs — Navajo/Apache/Cochise; valid);
  **0 unsourced, 0 point sites missing coords. 37 of 364 ZIPs dev-backed (10%), 3,430
  dev records.** Sources: **mesa-building-permits** (Socrata dzpk-hxfb, fresh 07-14;
  22 statuses verbatim incl. BOTH hyphen and en-dash 'Finaled – C of C Required'
  variants; 47-type whitelist — **standing answer: Socrata group-by vocab is silently
  truncated by $limit; page with $offset until exhausted**, the missing S–Z page carried
  Single Family (Detached) 18,461+12,555) and **scottsdale-building-permits** (classic
  ArcGIS Server table — FIRST consumer of the additive `spatial_latlng_cols`
  attribute-bbox option; **standing answer: IIS caps GET query strings at 2,048 chars
  (404.15), so long verbatim whitelists 404 as GETs — `getWithBackoff` now auto-switches
  to form-encoded POST past ~1,900 chars, offline-tested**). Smoke receipts: 85201 →
  170/170 emitted 0 unmapped; 85251 → 18/18 after the POST fix. Not wired: Maricopa
  PermitHistory (application queue, no status semantic), Phoenix (no first-party
  per-record dataset — the CKAN hit is a 1 KB HUD aggregate). Receipts:
  docs/source-registry.md "ARIZONA WIRE PASS". Reproducible seed:
  docs/arizona-development-reports-seed.sql.
- 🟢 **MARYLAND IS LIVE UNDER THE SUBSTANCE GATE — 315/315 modeled MD ZIPs cached, 4
  first-party permit sources, 239 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Twelfth development state, state 4 of the four-state run — the CA/AZ/MD
  trio is CLOSED. **283 pass + 32 coverage_coming honest empties; 0 unsourced, 0 point
  sites missing coords. 44 of 315 ZIPs dev-backed (14%), 6,755 dev records.** Sources:
  the **Montgomery County trio** (Socrata res m88u-pqki / com i26v-w6bd / demo b6ht-fw3x,
  fresh 07-15; FIRST consumer of the additive socrata **dot-path readCol** for the nested
  `location.latitude/longitude` columns; recency rides `addeddate` so Open applications
  stay visible pre-issuance) + **baltimore-county-permits** (the county's own ArcGIS
  Server, native ZIP + per-record lat/lng columns, ISSDATE fresh 07-15, 11-class verbatim
  whitelist). **Baltimore city stays un-wired — the recon's DECISION NEEDED stands** (an
  issuance ledger with no status and no work-type column: minor-repair noise like "Repair
  one damaged rafter" cannot be dropped at source; founder call, logged, non-blocking).
  **Standing answer (found at go-live): a state seed's ZIP list must be generated FROM
  the live communities rows (level='zip' by state), never from the recon-pass county
  list** — the outage-night MD seed missed Prince George's (36) + Queen Anne's (16); the
  52-ZIP gap was filled from the same pinned zipcodes v3.0.0 source (seed appendix).
  Receipts: docs/source-registry.md "MARYLAND WIRE PASS". Reproducible seed:
  docs/maryland-development-reports-seed.sql.
- 🟢 **PENNSYLVANIA IS LIVE UNDER THE SUBSTANCE GATE — 560/560 modeled PA ZIPs cached
  (incl. the PHILADELPHIA COUNTY EXPANSION), 2 first-party permit sources, 522 pages
  auto-indexable (no manual flip)** (DB-verified 2026-07-16). Thirteenth development
  state, Tier 1 state 1 of 17 in the founder wire order, and the first with a **Carto
  source**: the new ADDITIVE `sources/carto.ts` connector (Carto SQL API — raw
  PostgreSQL/PostGIS over HTTP; geometry extracted in the SELECT via `ST_Y/ST_X` so
  records place by their OWN point; **ZIP+4 handled with a prefix `LIKE '<zip>%'`** and
  the emitted zip truncated to 5; recency as a PG interval; fail-closed statuses;
  SQL-error quarantine; 16 offline fixture tests incl. a bidirectional gate proof)
  carries **philadelphia-li-permits** — the L&I permit ledger on `phl.carto.com`, fresh
  2026-07-10 (the city's normal batch cadence), Building/Residential Building/
  Demolition/Zoning kept + 12-value verbatim typeofwork whitelist (trades/re-roof noise
  dropped at source), Issued→approved / Completed→operating / Amendment-*→proposed /
  Expired+Cancelled+Withdrawn+Stop Work+Refused+Denied→exclude, dataset-precision
  record_url (OpenDataPhilly is retired/404 — the SQL endpoint is the machine URL,
  Boulder precedent). Philadelphia pages exist because the **Philadelphia County
  expansion** (migration `philadelphia_county_zip_expansion`, NYC-borough/Boston-Suffolk
  precedent) added the county root + 46 `level=zip` pages (19118/19128 stay Montgomery,
  19153 Delaware — Census crosswalk, most-specific wins); PA 514→560 ZIP pages, 0 dup
  slugs. Plus **pittsburgh-pli-permits** (WPRDC **CKAN — connector reused, zero new
  code**; fresh 2026-07-15, 63,520 rows; 4-type permit whitelist of 14 enumerated;
  13 verbatim statuses; native zip_code + per-record lat/lng). Every modeled PA ZIP has
  a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized page —
  **551 pass + 9 coverage_coming honest empties; 0 unsourced, 0 count mismatches, 0
  point sites missing coords**. **72 of 560 ZIPs dev-backed (13%), 15,246 dev records**
  (Philly 10,490 across 45 ZIPs; Pittsburgh 4,756 across 27). Bidirectional gate proof
  with live receipts: philadelphia-li-permits rides ONLY Philadelphia County pages,
  pittsburgh-pli-permits ONLY Allegheny pages. Firm rejects with receipts: Allegheny
  ACCD (a stormwater engineering extract — no zip/address, rejected on schema),
  OpenDataPhilly (retired portal), Montgomery DCAT hub live but 0 permit datasets, six
  county-hub URL guesses 404 (Bucks/Chester/Lancaster/York/Delaware/Centre → nightly
  reprobe list; their ZIPs ship on the EPA facilities floor). Receipts:
  docs/source-registry.md "PENNSYLVANIA WIRE PASS". Reproducible seed:
  docs/pennsylvania-development-reports-seed.sql.
- 🟢 **FLORIDA IS LIVE ON THE FACILITIES FLOOR — 441/441 modeled FL ZIPs cached, 0 permit
  sources (all four metro candidates REJECTED with receipts), 398 pages auto-indexable**
  (DB-verified 2026-07-16). Fourteenth development state, Tier 1 state 2 of 17. The first
  state where recon found real candidates but **live smoke rejected every one** — the honest
  outcome the anti-fabrication rules exist for: **Fort Lauderdale** perfect schema but
  STALLED at 2021-01-05; **Orlando** fresh same-day but UNGEOLOCATABLE at source
  (geocoded_column populated on 6% of 1.1M rows / 6 rows in the last year, street-only
  addresses, no ZIP column — Somerville precedent); **Tampa** live + fresh on the city's own
  server but the WAF 403s Supabase edge-runtime egress (identical URL 200 from pg_net —
  IP-range block, UA-invariant); **Miami** live + fresh but the host answers edge requests
  ~30-60s each size-invariant, so the report can't fit the worker budget (546/546/546/504
  across five smoke rounds; a Detroit control ran 200 mid-investigation proving the arcgis
  path healthy). Broward/Hillsborough/Miami-Dade county hubs carry no permit datasets; St.
  Pete has no catalog. Two ADDITIVE arcgis connector options shipped from the investigation
  and stay (default-off): **`out_fields`** (project mapped columns — outFields=* on wide
  dense-metro rows is a CPU hazard) and **`page_size`** (fewer, larger pages for slow
  hosts). Every modeled FL ZIP has a cached row (zipcodes v3.0.0, 0 quarantined) and a
  materialized page — **425 pass + 16 coverage_coming honest empties; 0 unsourced, 0 count
  mismatches, 0 point sites missing coords; 8,807 EPA facilities**. All rejected sources →
  the nightly reprobe list. Receipts: docs/source-registry.md "FLORIDA WIRE PASS".
  Reproducible seed: docs/florida-development-reports-seed.sql.
- 🟢 **OHIO IS LIVE UNDER THE SUBSTANCE GATE — 335/335 modeled OH ZIPs cached, 3
  first-party permit sources, 305 pages auto-indexable** (DB-verified 2026-07-17).
  Fifteenth development state, Tier 1 state 3. Three metros on existing connectors,
  zero-to-minimal new code: **Cincinnati** (Socrata BLDS ledger uhjb-xac9, fresh
  same-day, native zip + per-record link), **Columbus** (ArcGIS, nightly, native
  ZIP + ACA_URL — dense cores needed the additive `out_fields`+`page_size`
  projection, 2,413 wide rows/ZIP = the Miami CPU-hazard class), **Cleveland**
  (ArcGIS status_const issuance ledger via corrected-URL retry to
  data.clevelandohio.gov; per-record Accela URLs; spatial 3-mi). **323 pass + 12
  coverage_coming; 0 unsourced, 0 coordless, 0 count mismatches; 114 dev-backed
  (34%), 142,502 dev records.** Receipts: docs/source-registry.md "OHIO WIRE PASS".
  Reproducible seed: docs/ohio-development-reports-seed.sql.
- 🟢 **TENNESSEE IS LIVE UNDER THE SUBSTANCE GATE — 201/201 modeled TN ZIPs cached,
  1 first-party permit source, 159 pages auto-indexable** (DB-verified 2026-07-17).
  Sixteenth development state, Tier 1 state 7. **Nashville** (ArcGIS, Metro
<!-- END chunk 12 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
