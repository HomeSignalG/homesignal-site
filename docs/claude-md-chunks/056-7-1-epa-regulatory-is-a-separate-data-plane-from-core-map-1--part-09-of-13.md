<!-- CLAUDE.md lines 5081-5203 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 9 of 13 -->
  Three live behaviors: a **polyline layer HARD-REJECTS it** (HTTP 200 carrying
  `{"error":{"code":400,…"Return geometry centroid is only supported on layer with polygon
  geometry type."}}` — TxDOT), classic ArcGIS Server **MapServer layers silently ignore it**
  (rings, no `centroid` key — Houston/Harris/Fort Worth/NRH/Washoe), and only hosted AGO
  FeatureServers honor it (Clark, Douglas). The literal "not a point → add the param" rule would
  have broken the statewide TxDOT source and still pinned only 2 of 9. Wired: **`txdot-projects-info-all`**
  (polyline, statewide TX, 85,422 rows, 16 verbatim `PROJ_STG` values — mapped instead of
  `PROJ_STAT`, whose 'Active' spans Planning→Construction and could not be bucketed without
  guessing), **`houston-plat-applications`** (36,774), **`harris-county-plats`** (573, statuses
  right-padded upstream → trimmed both sides by the connector), **`fort-worth-zoning-cases`** (96),
  **`clark-county-active-projects`** (236, the only `return_centroid: true` entry). **4 rejected
  with receipts:** Houston layer 0 "Final Plats" is a **proven subset** of layer 1 (same AppIds +
  AppNos; wiring both would have double-emitted ~25,777 plats per Houston page — the engine-v22
  duplicate class, uncatchable by exact-identity dedup across two `source_registry_id`s); Washoe
  Accela **stalled at 2016-10-27**; North Richland Hills "Special Use Permit" has **no status and
  no date column** (1990s adopted zoning overlays); Douglas County NV Major Projects has
  **free-text prose statuses** and content frozen ~2020. `SA-PC` is a geometry-less Table, out of
  scope by instruction. Regression: `test/arcgis-geometry.test.mjs` drives the **shipped**
  connector over a real captured feature — which needs Node type stripping, so `unit-tests` CI
  moved **20 → 22** (full 57-file suite green). **Live go-live smoke** (deployed run
  30312463714, six ZIPs re-run through the live engine, all 200, persisted via
  `dev_refresh_collect`): 76104 · 76110 (Tarrant) · 78617 (Travis) · 89101 · 89106 (Clark NV) ·
  **77393 (Harris — lifted off the facilities floor for the first time, 0 → 35 sourced records,
  all from TxDOT)**. **The invariant that proves the build: across all 175 records from the three
  new sources — 132 TxDOT polyline, 41 Clark polygon, 2 Fort Worth polygon — 0 missing
  `record_url`, 0 missing coordinates, all `scope:"point"`**, with geographically correct spreads
  (TxDOT lat 30.128–32.792 Austin→Fort Worth; Clark 36.072–36.210 Las Vegas). ⚠️ **Open
  follow-up: `houston-plat-applications` + `harris-county-plats` are correctly wired but have no
  surface — Harris County has exactly ONE modeled `level=zip` page (77393), whose centroid
  30.329/−95.4635 is in Conroe, ~50 mi north of Houston and outside Harris County** (Tarrant has
  99, Travis 86, Clark 76). Not the Arlington missing-ZIP-scoping bug: live envelope probes
  return 5,542 plat applications within ±3 mi of downtown Houston and 61 Harris plats county-wide.
  The unlock is a **Harris County ZIP expansion** (the NYC-borough / Boston-Suffolk /
  Philadelphia-County precedent); until then both entries sit dormant behind the coverage gate.
  Receipts: docs/source-registry.md "POLYGON / POLYLINE GEOMETRY PASS".
- 🟢 **TEXAS DEV-COVERAGE PASS — `frisco-active-building-permits` WIRED; TX development pages
  110 → 118** (DB-verified 2026-07-27). Recon over the five TX counties with the most
  facilities-only pages. **Config only — no connector, engine or schema change.** The City of
  Frisco's own ArcGIS Server (753 active permits, point geometry, per-record eTRAKiT links,
  single verbatim status `ISSUED`, 4-value Type vocabulary → 0 unclassified) lifts **8 pages**
  off the facilities floor: 75035 (281 dev), 75034 (232), 75036 (232), 75078 (151), 75056 (69),
  75024 (45), 75033 (21), 75025 (13). Coverage declares **both Collin and Denton** (Frisco
  straddles the line); bidirectional gate proof — Frisco records ride ONLY those 5 Collin + 3
  Denton pages. 0 unsourced, 0 coordless, 0 unclassified. **Two standing answers applied:**
  `recency_days` is deliberately ABSENT because `Issued_Date` is a STRING (`M/D/YYYY`) and
  `recency_days` emits a `DATE` literal (Anaheim); `isoDay()` already parses `M/D/YYYY`
  (`arcgis.ts:541`). **New standing answer: a dead host in an AGO search result is not a dead
  source** — Frisco's search-result host (`mapcache.friscotexas.gov`) fails DNS; the live server
  was recovered by walking the city's own app item → web map → `operationalLayers`. Rejections
  with receipts (docs/source-registry.md "TEXAS DEV-COVERAGE PASS"): Denton County's own permit
  layer **stalled at 2023-06-09** on both server copies; Fort Bend's permitting web map **403
  access-restricted**; Montgomery surfaced only a **Midland TX cross-city lookalike**; McKinney's
  EnerGov layers carry **no usable filing date** (founder call, logged); El Paso re-probed **200
  from pg_net but its WAF still 403s the edge runtime** — unchanged, still the largest TX prize
  at 145 pages.
- 🟢 **DUPLICATE DEVELOPMENT RECORDS ELIMINATED — engine v22 + materializer safeguard + one-time
  cleanup** (DB-verified 2026-07-23). The arcgis/socrata connectors page with resultOffset/$offset but
  no guaranteed-unique total order, so one source row could be emitted on several pages of a single
  fetch — 4,759 exact-identity duplicate groups / 9,631 excess copies across 273 cached
  `development_reports` rows (worst: one Minneapolis permit cached 510×), inherited verbatim by the
  Maps materializer. **Standing answer (so no session re-derives): the dedup identity is
  title|label|case_number|record_url|url|file_date|decision_date|lat|lng|bucket|scope|relevance|
  registry_id|source_registry_id|source_id — file_date and case_number MUST stay in the key** (same
  case re-issued on a new date = a distinct real filing, e.g. NYC DOB renewals; same-title per-unit
  permits, e.g. Mesa 85234's 27 distinct cases, are separate real records — never collapse either).
  Fix: engine v22 `dedupeExactPermits` at report assembly (counts computed downstream, so they stay
  accurate); production migration `dev_sites_exact_identity_dedup` (`dev_sites_deduped()` +
  `app_refresh_zip` reads every cached site through it); one-time order-preserving cleanup of exactly
  the 273 rows (696,500 → 686,869 elements = −9,631 exactly, nothing else lost) + re-materialization
  of exactly those ZIPs. After: 0 duplicate groups cache-wide. SQL of record:
  `docs/maps-dedup-migration.sql`.
- 🟢 **ALL 136 modeled Utah ZIPs are LIVE** (DB-verified) — statewide across Box Elder, Utah,
  Salt Lake, Davis, Weber, Tooele, and Cache counties, on the **multi-county engine (v11)**.
  Every modeled UT ZIP has a cached `development_reports` row: **local EPA facilities** (national
  floor) + its **own county's planning notices**. **0 unsourced across all 136, 0 count
  mismatches** (facilities == mapped point sites). **46 ZIPs carry planning content** (Box Elder +
  Utah County + Eagle Mountain — full pages, e.g. a Utah County ZIP shows its 91 hearings/notices);
  the rest are **facilities-only** (valid — the national floor). 84684/84685 were absent from the
  `zipcodes` dataset and **quarantined** (excluded, not guessed). Centroids pinned to `zipcodes`
  PyPI v3.0.0; each in the sitemap (zero-touch generator). Full tree (reproducible refresh script):
  `docs/utah-development-reports-seed.sql` (supersedes the Box Elder subset seed). Same egress
  caveat — `verify-development` CI does the live browser check on all 136. **The frontier is now
  ingest feeds, not code**: a county gets *full* pages once its planning feed is wired in
  `homesignal-ingest`; until then it ships facilities-only. Box Elder regression-verified identical
  to v10 (84302 → facilities 23 · development 41).
- 🟢 **EPA-facilities under-return FIXED — engine v13 (FRS radius back-off + transient retry)**
  (DB-verified). Found this build: the facilities query used a fixed 5-mile FRS `search_radius`;
  in dense/suburban areas that exceeds FRS's process limit, so FRS returns an **error object** the
  old code read through `?? []` as **0 facilities** — silently zeroing **90 of 136** cached UT ZIPs
  (not just downtown cores: Provo 84606, all of SLC/Ogden, Davis/Weber suburbs). A second latent bug:
  FRS emits invalid JSON (unescaped `\` in facility names) that made `r.json()` throw into the same
  `catch → []`. **Standing answer (so no session re-derives): NEVER treat an FRS non-200 / error /
  parse-fail as "0 facilities."** `frsFacilities()` now starts at the needed radius and (a) shrinks
  ONLY on the deterministic process-limit `Error` (floor 0.25 mi), (b) RETRIES the same radius on a
  transient 5xx/parse fail (shrinking there undercounts — a flaky FRS 502 made Box Elder read 23→18),
  (c) escapes FRS's invalid backslashes before `JSON.parse`. Re-cached the affected ZIPs with an
  **improvement guard** (only overwrite when new `facilities` > cached, so a transient 0 can never
  clobber a good row): **77 of 90 zero-fac ZIPs corrected** to real EPA counts (e.g. 84101 0→40,
  84606 0→40, 84010 0→40); the rest are genuinely-empty west-desert/mountain ZIPs (Dugway, Ibapah,
  Wendover, Grouse Creek — 0 industrial is valid). Parked ref: `supabase/functions/get-address-report/index.ts`
  (deploy via MCP, not commit). Anti-fabrication invariant still 0 (every rendered site keeps a `record_url`).
- 🟢 **Backbone geo-fabrication FIXED — engine v18 (deployed, get-address-report version 26)** (DB-verified).
  Root cause found on the first non-Utah page to get government CONTENT (Travis County TX, ZIP 78617): the
  `devSites()` placement of jurisdiction-level (scope=area) planning notices used a **Box-Elder-only place map**
  (`centroid()`/`PLACES`). At national scale it was wrong two ways — (1) it **DROPPED every non-Box-Elder
  ALERT** (`centroid()` → null → `continue`, so real out-of-state planning notices never rendered) and (2) it
  **stamped every non-Box-Elder MEETING with Box Elder County, UT coordinates** (`?? PLACES["box elder county"]`
  = 41.5105,-112.0155). Verified: the Travis County "Commissioners Court Employee Hearing" carried a Utah
  lat/lng. **Standing answer (so no session re-derives): area items have NO trustworthy point — the page
  positions them synthetically (all three map views use `placeAreaSites`/`siteLL`/`siteEN`), so the engine
  anchors every area item at the REPORT CENTROID (`homeLat`/`homeLng`), never a hardcoded place.** `centroid()`,
  `PLACES`, and the dead `BOX_ELDER_COMMUNITY_ID` were removed (they were the bug). The fix is
  **display-identical everywhere** (area coordinates are never rendered) while removing the fabricated
  coordinate and the dropped-record content loss. Blast radius before the fix was **1 live page** (78617 —
  the only non-Utah page with meeting content so far), but it was the landmine for the 12,000-page rollout as
  government content expands to the 13+ live non-Utah counties. Re-cached 78617 through the live v18 function
  (`net.http_post`, 200): the meeting now anchors at 30.1745,-97.6134 (the ZIP centroid), counts unchanged
  (facilities 29 · development 5 · civic 1). Cache-wide check: **0 area sites landing in Utah on any non-Utah
  page.** Deployed as ONE esbuild bundle (multi-file source is the parked reference; §MCP-deploy ceiling note).
- 🟢 **Staleness + status-accuracy hardened — engine v14 + auto-refresh + honest dating** (DB-verified).
  A tracker is worthless if it's a frozen snapshot with a hardcoded stage, so three fixes: **(1) it now
  updates** — `development_reports` was only ever refreshed by a MANUAL pg_net run (nothing re-ran it), so a
  new hearing never reached a ZIP page until a human re-cached. Added a **pg_cron daily auto-refresh**
<!-- END chunk 9 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
