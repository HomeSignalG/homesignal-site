<!-- CLAUDE.md lines 5204-5329 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 10 of 13 -->
  (`dev_refresh_fire` 09:00 UTC → `dev_refresh_collect` 09:08, both `SECURITY DEFINER`, self-contained via
  pg_net — no egress/secret needed) with a **transient-safe upsert** (never overwrite a row that has content
  with an all-empty response, so a flaky FRS night can't blank good pages). Parked:
  `docs/development-reports-refresh-cron.sql`. **(2) it's honestly dated** — the page reads `refreshed_at`
  and shows **"Updated <date>"** (ZIP snapshot) / **"Live results"** (address mode); previously it never read
  the field, so undated snapshots silently drifted. **(3) status is less of a guess** — v14 stamps
  `decided` (title matches approved OR denied/withdrawn/tabled/rescinded) so the page **never shows a resolved
  item as "open for public comment"** (a denied item with a future date used to count as open + show a
  "closes in N days" countdown); it now shows the plain date + a "decided" tag. v14 also **dedups** dev items
  (url|title+date — ingest can double-emit, which inflated counts) and **ages out concluded hearings** older
  than 90 days (`MEETING_LOOKBACK_DAYS`) so old items stop lingering as "Proposed" (Utah County 91→89 on
  re-cache — 2 stale items dropped). **Known residual (NOT fixed — needs ingest-side work):** there is still
  no project *identity/lifecycle* — each notice is classified independently, so "proposed→approved→built"
  isn't tracked as one entity. Also **EPA ECHO violations are effectively 0 everywhere** — the
  `echo_violation_counts` table is near-empty (3 rows, 0 with violations), so every facility shows "0 recorded
  violations" regardless of real history (fetched from a table, not live ECHO). Logged for a future build.
- 🟢 **ENVIRONMENTAL-RECORDS LAYER — engine v19 (real EPA ECHO + TCEQ Central Registry, geo-matched &
  cached)** (STEP-0 + dedup verified via pg_net; **deploy is the remaining operator step**). This is the
  "future build" the v14 note above logged: it replaces the near-empty `echo_violation_counts` table with a
  **live ECHO pull** and adds **TCEQ** state records. **Cached, not live** — the engine geo-matches during
  data generation and stamps `s.env = { link_type:"geo_matched", epa?, tceq? }`; the page renders the cached
  fact (the "client-side rendering of cached data" property is preserved). **ECHO** (federal): one
  `get_facilities → get_qid` pair per report joins each facility's real compliance summary onto the FRS
  facility by `registry_id` (the `frsRid()` hook) → `env.epa` = statutes currently in violation, SNC flag,
  quarters-in-non-compliance, last formal-action year, penalties. **TCEQ** (Texas state, coverage-gated):
  the Central Registry via the Texas Open Data Portal (Socrata, free, no key) → each RN's state programs
  (stormwater, petroleum tanks, leaking-tank cleanup, IHW/MSW, VCP, air, wastewater). **Dedup FRS↔RN**: a
  site with BOTH an FRS id and a TCEQ RN renders **once** with both badges — matched by `siteKey`
  (house# + street word + ZIP) **AND a shared name token** (precision over recall; verified against real
  78617 data — 28 confident industrial matches, same-address false positives like AutoZone↔parkade rejected).
  **No paid services** — ECHO/FRS coords are reused, TCEQ has no coords so it dedupes onto an existing FRS
  point (no geocoder). **Honest labeling**: every env record carries `link_type:"geo_matched"` (site-level,
  never parcel-keyed), one interpreted plain-language line ("1 open water violation (2024)", "enrolled in a
  state cleanup program", "petroleum storage tank on record"), and an honest absence line ("No regulated
  EPA/TCEQ facility at this parcel") — via **shared helpers wired into all four render paths**
  (`popupHTML`, `kind3`, `tip3`, `infoCard3`) + the list view + the property page. Engine:
  `supabase/functions/get-address-report/` (`index.ts` + new `sources/tceq-cr.ts`; parked bundle
  `dist/get-address-report.bundle.mjs`, deploy via MCP). No schema change — `env` rides inside the existing
  `sites` jsonb. Scope: ECHO + Central Registry only; program drill-downs (TPDES/PST/LUST/VCP detail) are a
  later build. **Deploy note:** the build sandbox has no egress to Supabase's deploy API and the ~30 KB
  inline-bundle MCP deploy could not be hand-transmitted this session — deploy the parked bundle via MCP
  (`deploy_edge_function`, one file) then re-cache a TX ZIP (78617) to populate `env`; `verify-development`
  CI does the live browser check.
- 🟢 **COLORADO IS POPULATED TO THE GO-LIVE STANDARD — 139/139 modeled CO ZIPs cached, 5
  first-party permit sources, NOINDEXED until the founder flips it** (DB-verified 2026-07-14).
  The Texas playbook, third state: every modeled Front Range ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  app page — **135 pass + 4 coverage_coming honest empties** (Sedalia/Bellvue/Calhan rural;
  Broomfield 80020 returns 0 consistently from the live engine — logged residual). **65 of
  139 ZIPs are development-backed (47%)** via 5 live-verified first-party sources
  (jurisdiction-registry.json + docs/source-registry.md "CO metro permit sources"): Denver
  commercial+residential construction permits, Boulder construction permits (BLDS table,
  native ZIP, geocoded addresses), Fort Collins current building permits (point + native ZIP
  + PER-RECORD Accela links), Colorado Springs Planning_Applications (the city's own
  Development Tracker backend). 0 unsourced sites, 0 rows missing source_ref/coords; UT
  136 / TX 654 pass unchanged. **New additive connector capability — `spatial_zip_radius_mi`**
  (sources/arcgis.ts): point layers with NO ZIP attribute anywhere query an envelope ±N mi
  around the ZIP centroid (the engine's standard ZIP approximation); records keep their OWN
  per-parcel points. **Standing answer:** ArcGIS groupBy statistics can CASE-FOLD values
  (Denver residential returned UPPERCASE from groupBy but stores mixed case) — always confirm
  value casing with `returnDistinctValues`, never groupBy alone; the fail-closed status lookup
  correctly published nothing until the entry was corrected. Rejections with receipts: Aurora
  DNS-dead, Douglas 500, Arapahoe/Larimer/Weld no first-party catalog, Adams/Jeffco polygon
  district layers only, data.colorado.gov aggregate-only. Reproducible seed:
  `docs/colorado-development-reports-seed.sql`. Index policy UNCHANGED (INDEX_STATES = UT+TX).
- 🟢 **GEOCODE GEOFENCE — engine v20 (arcgis connector)** (unit-tested offline; deployed via
  `deploy-edge-functions.yml`). The first full `verify-geocodes` run (after its pagination fix —
  the unbounded `development_reports` read hit the 57014 statement timeout at ~1,000 cached ZIPs,
  PR #221) surfaced **23 real out-of-polygon geocodes**: Census range-interpolation matched the
  same street name in another city/state, so Fort Worth permits rendered markers in **Michigan /
  South Carolina** and Boulder permits crossed adjacent-ZIP lines. **Standing answer (so no
  session re-derives): a GEOCODED point is trusted only when (a) the Census matched-address ZIP
  equals the record's filed ZIP and (b) it sits within `GEOCODE_FENCE_MI` (25) of the report ZIP
  centroid; a miss NULLS the coords (record stays listed, area scope — no content loss, no
  fabricated marker). Source-supplied geometry is NEVER fenced** (a real parcel can legitimately
  sit far from a big county's centroid). PR #222; affected FW/Boulder ZIPs re-cached through the
  live v20 engine.
- 🟢 **WASHINGTON IS LIVE UNDER THE SUBSTANCE GATE — 361/361 modeled WA ZIPs cached, 6
  first-party permit sources, 327 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fourth development state (UT/TX/CO playbook): every modeled WA ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized app
  page — **350 pass + 11 coverage_coming honest empties**; **0 unsourced sites**. **118 of 361
  ZIPs carry development records (33%); 76 ZIPs carry parcel-precise projects (2,239 records)**
  via 6 live-verified first-party sources (receipts in jurisdiction-registry `_receipts` +
  docs/source-registry.md "WASHINGTON WIRE PASS"): Seattle Building + Land Use Permits
  (Socrata, native ZIP, per-record links; noise dropped at source via the NEW additive
  **socrata `extra_where`**), Bellevue (native ZIPCODE, 35-code type whitelist), Tacoma Accela
  (native zip, per-record links), Pierce County PALS (53-type whitelist, spatial ZIP scoping),
  Clark County active cases (the recon "dead" was a wrong-URL guess — live at /arcgisfed/).
  **The substance gate did the index decision autonomously**: 327 pass+substance pages stamped
  indexable, 23 pass-but-thin + 11 empties stay noindexed; the throttled sitemap listed 250
  newcomers day one and deferred 77 to the next daily run. All three verifiers green on the
  full walk — which surfaced and fixed a latent class: **PostgREST caps un-paginated reads at
  1,000 rows** (bare `limit=100000` truncated silently once the meta table passed 1,000 rows) —
  every verifier read is now keyset-paginated. Standing answer: unscoped
  `sharing/rest/search` on ArcGIS Online returns cross-org lookalikes (a Calgary
  "Building_Permits" surfaced for three WA orgs) — always scope `q=… orgid:<orgId>`.
  Rejections with receipts: Snohomish polygon-only generalization, King County no permit
  layer, Spokane/Vancouver/Everett private or absent orgs, Bellingham no API. Reproducible
  seed: docs/washington-development-reports-seed.sql.
- 🟢 **MINNESOTA IS LIVE UNDER THE SUBSTANCE GATE — 172/172 modeled MN ZIPs cached, 1
  first-party permit source, 166 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fifth development state: every modeled MN ZIP has a cached row (zipcodes
  v3.0.0 centroids, 0 quarantined) and a materialized page — **170 pass + 2 coverage_coming
  honest empties; 0 unsourced sites**. **28 of 172 ZIPs dev-backed (16%), 1,344 parcel-precise
  records** via **minneapolis-ccs-permits** (fresh 2026-07-13, the Denver
  `spatial_zip_radius_mi` pattern — zero new code; trades dropped at source; 'Closed'
  EXCLUDED on purpose, conservative lifecycle). The corrected-URL retries found the REAL
  portals behind all four first-pass URL-guess rejections — none wireable: **St. Paul's org
  is live but its permits layer STALLED at 2025-06-30** (added to the nightly monitor's
  reprobe list; PAULIE is an address registry, not permits), Ramsey org has 0 permit
  services, Rochester/Olmsted have no public org, Dakota's layer is a year-granularity
  assessor extract through 2025. Receipts: docs/source-registry.md "MINNESOTA WIRE PASS".
  **New standing answer: verifier bulk reads are row-SIZE-dominated** — dense-metro rows
  reach 3.5 MB / 3,160 sites (Minneapolis 55407), so verify-development/geocodes now use
  ADAPTIVE page sizes (halve on failure, floor 1 = the live page's own single-row read
  path, verified servable). Reproducible seed: docs/minnesota-development-reports-seed.sql.
- 🟢 **ILLINOIS IS LIVE UNDER THE SUBSTANCE GATE — 474/474 modeled IL ZIPs cached, 1
  first-party permit source, 445 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Sixth development state: every modeled IL ZIP has a cached row (zipcodes
  v3.0.0 centroids) and a materialized page — **469 pass + 5 coverage_coming honest
  empties; 0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **131 of 474
  ZIPs dev-backed (28%)** via **chicago-building-permits** (Socrata `ydr8-5enu`, the
  city's own permit ledger) — carried by a NEW additive **socrata spatial-scope option**
  (`spatial_zip_radius_mi` + `spatial_point_col` → SoQL `within_circle`, mirroring the
  arcgis pattern) because the dataset has per-record lat/lng but NO ZIP column; noise
<!-- END chunk 10 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
