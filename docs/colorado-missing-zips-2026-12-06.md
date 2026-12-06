# Colorado ZIPs that could not be audited (measured 2026-12-05/06, read-only)

## 80021 Broomfield (Jefferson): in the registry, no report row
- `canonical_zip_registry`: present (Gold Master 2.4, loaded 2026-11-22). `communities`: "Broomfield (80021)", county Jefferson.
  `app_community_meta`: present, `component_scores` null (never materialized).
- `development_reports`: **0 rows**. `dev_refresh_targets`: **0 rows**. The rolling refresh walks ZIPs that already have a
  report row, so nothing ever reaches it. 80026, 80027 and 80310 are the same class.
- Fix already prepared: `docs/colorado-seed-four-zips-2026-12-03.sql` (not run here; it runs after the four new sources pass).

## 80033 Wheat Ridge and 80465 Morrison (Jefferson): not in the registry
- zipcodes 3.0.0: both STANDARD, active, Jefferson County. `geo.zcta_boundary` has both. Listed in `docs/zip-state-v3.csv`.
- `canonical_zip_registry` and `communities`: **absent**, so no page exists. The registry is the Gold Master workbook, and they were never in it.
- To add them (not done; needs the founder's go): follow `docs/alaska-zip-expansion-2026-10-26.sql`'s order.
  1. homesignal-ingest: add both rows to the Gold Master workbook (`scripts/add_gold_master_zips.py`) and move `CANONICAL_ZIP_N` (12,747 -> 12,749).
  2. This repo: a registry / communities / `development_reports` seed for the two ZIPs under the existing Jefferson County root
     (centroids from zipcodes 3.0.0), fail-closed on the other 12,747 fingerprints.
  3. This repo's count checks (`verify-zip-universe`, production-environment C1b, `gen-gov-notice-coverage`).
- The Tab 14 area-request builder (`docs/zip-request-autobuild.sql`) can also build a ZIP from a request: submitting a request for each is the no-code route.

## 80020 Broomfield: 0 Jefferson source sites is correct
- `communities`: "Broomfield County" root (county Broomfield), not Jefferson. `jefferson-county-co-planning-zoning-permits` covers `{CO, Jefferson}`
  and says "unincorporated areas only". The coverage gate never applies, and no other Colorado source covers Broomfield
  (`docs/colorado-source-leads-2026-12-03.md`). The earlier audit list was wrong to include it.
