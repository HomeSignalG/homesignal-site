<!-- CLAUDE.md lines 5608-5659 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 13 of 13 -->
  Nashville-Davidson) wired on the existing connector — found via corrected-URL
  retry: Nashville MIGRATED Socrata→ArcGIS Hub (the old catalog path 404s "Cannot
  GET"; standing answer: that means platform migration, pull the Hub DCAT before
  rejecting). Fresh 2026-07-15, native ZIP + Lat/Lon, status_const issuance ledger,
  12-value construction whitelist of the 34-value domain. **182 pass + 19
  coverage_coming; 0 unsourced, 0 coordless; 31 dev-backed (Davidson), 8,902 dev
  records.** Memphis/Knoxville/Chattanooga rejected with receipts (Memphis no Hub
  ledger, Knoxville private hub, Chattanooga dead Pantheon shell). Receipts:
  docs/source-registry.md "TENNESSEE WIRE PASS". Seed:
  docs/tennessee-development-reports-seed.sql.
- 🟢 **NEW JERSEY / CONNECTICUT / MISSOURI ARE LIVE ON THE EPA FACILITIES FLOOR**
  (DB-verified 2026-07-17). Tier 1 states 4/5/6 — no wireable per-record permit
  source survived recon (full receipts in the respective WIRE PASS sections):
  **NJ** 359/359 cached (355 pass + 4 empty; 354 indexable) — the mandated DCA
  dataset is aggregate-by-design (no address/ZIP), Jersey City is a planning-PDF
  library, Newark Cloudflare-walled; **CT** 288/288 (282 pass + 6 empty; 254
  indexable) — state publishes only aggregates, Hartford's Socrata decommissioned;
  **MO** 264/264 (241 pass + 23 empty; 200 indexable) — KCMO's BLDS ledger STALLED
  2025-05-09 (top reprobe candidate), STL RDX host unreachable dual-egress. All
  three: 0 unsourced, 0 coordless. Seeds: docs/{new-jersey,connecticut,missouri}-development-reports-seed.sql.
- 🟢 **84302 (Brigham City) prototype detail** (DB-verified): facilities 23 · development 41 ·
  proposed 41 · approved 0 · 64 sites · 0 unsourced; the page surfaces upcoming hearings as
  "comment windows open" (a live, date-derived count from each notice's `meeting_date`). Route:
  `homesignalmap.html?zip=84302` (pretty `/development/84302` redirects via `404.html`).
  Same egress caveat as the alerts builds — not eyeballed live from the sandbox; `verify-development`
  CI does the live browser check. City-council planning feeds beyond Box Elder County are the
  deferred engine-coverage item (logged, not blocking).
- 🟢 **`homesignalmap.html` is the full canonical page — THREE map views** (founder's refined
  Leaflet / Three.js / MapLibre page, ported and wired to live data): **2D map** (Leaflet + OSM),
  **3D aerial** (Three.js isometric blocks — built=green, approved=blue, proposed=orange wireframe,
  with orbit / time-of-day / "From home"), and **3D satellite** (MapLibre GL + Esri imagery + AWS
  terrarium terrain). All three share one dataset via `MAP_SITES`; the legend doubles as
  built/approved/proposed filters; the radius selector (½/1/2/3/5 mi) drives the address view.
  Libraries load from **jsDelivr** (CSP: self + jsDelivr for scripts, `worker-src blob:` for
  MapLibre, imagery hosts allow-listed). The **address box stays live** (`{address,radius_mi}`
  unchanged); ZIP mode reads the cache and centers on the centroid with **no "this address" pin
  until the resident searches**. `render()` drops any unsourced site and sets `window.__HS_SITES`;
  the Leaflet map lives in an inner `#mapInner` so the verifier's `#map .leaflet-container`
  selector matches even for an empty ZIP.

---

### ✅ A FACILITY COUNT EPA DID NOT CONFIRM TODAY SHOWS WITH ITS DATE (2026-10-23, Washington audit step 4)
When `development_reports.facilities_unavailable` is true, Map 1's counter and the ZIP page strip used to show a dash.
They now show the stored count with the day it was last confirmed ("· last confirmed Sep 10, 2026"), decided once by
`HS.facilityCount` (`lib/templates.js`). Basis, measured 2026-10-23 over the 2,045 flagged pages: all 1,570 with a stored
count above zero carry a facility clock (`facilities_refreshed_at`) older than the core refresh, i.e. the day of the last
real EPA answer; all 475 with a stored zero carry a clock equal to the core refresh, so a zero is never a confirmed zero
and stays a dash. No clock, or the ZIP has no facility measurement, also stays a dash. The outage note no longer names the
fixed date "2026-08-09" (false of every page flagged since). Tests: `test/facilities-unavailable-copy.test.mjs`
(the rule run on the shipped file), `test/map1-facility-count-dated.browser.test.mjs`.

<!-- END chunk 13 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | last chunk of this piece -->
