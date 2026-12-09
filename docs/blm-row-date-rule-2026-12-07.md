# BLM MLRS Land Use Authorization (Rights of Way): date rule per disposition (2026-12-07)

Verdict: **NO DEFENSIBLE DATE RULE. Nothing was built.** The layer has one date field, `CSE_DISP_DT`, BLM does not define what it
means for a right of way, and the measured values contradict any single reading. Receipts below were fetched on 2026-12-07
with the plain user agent `Mozilla/5.0 (compatible; HomeSignalResearch/1.0)`, no login, no key.

## What was fetched (URL, HTTP status)

| URL | HTTP | Use |
|---|---|---|
| `https://nlsdbpubgis.blm.gov/arcgishub/rest/services/HUB/BLM_Natl_MLRS_LUA_ROW/FeatureServer?f=json` | 200 | service; "contains cases with the dispositions of 'Authorized', 'Pending','Closed', and 'Interim'" |
| `.../FeatureServer/0?f=json` | 200 | polygon layer, maxRecordCount 2000, 28 fields |
| `.../FeatureServer/0/query` (Colorado: `GEO_STATE='CO'`) | 200 | count 13,109; every row pulled (7 pages) |
| `.../FeatureServer/0/metadata` | 200 | BLM's own field text |
| `https://blm-egis.maps.arcgis.com/sharing/rest/content/items/d7aa622b202c49e1a74f269a37dbfc4d?f=json` and `.../info/metadata/metadata.xml?format=iso19139` | 200 | item license text, ISO metadata |
| `https://www.blm.gov/sites/default/files/docs/2026-01/OR-IB-2026-006-att1.pdf` | 200 | BLM OR/WA "Leases and Claims Spatial Data Standard" v3.0 (a different dataset; see below) |
| `https://gis.blm.gov/nlsdb/rest/services/HUB/BLM_Natl_MLRS_LUA_ROW/MapServer/...` | 301 to the services root | not a usable path; not relied on |

Note: the earlier research record names the layer `BLM_Natl_MLRS_LUA_ROW`; the host that answers is `nlsdbpubgis.blm.gov/arcgishub`,
not `gis.blm.gov/arcgis` (a guess at the latter returned `Service not found`; it was not used as evidence).

## Fields and what BLM says about them

Fields: ID, ADMIN_STATE, GEO_STATE, BLM_PROD, CSE_DISP, CSE_TYPE_NR, CSE_NR, LEG_CSE_NR, CSE_NAME, CMMDTY, CUST_NM_SEC, PCT_INT_SEC,
INT_REL_SEC, **CSE_DISP_DT** (alias "Case Disposition Date"), CSE_JURIS_CD, CSE_JURIS_DESC, CSE_WIDTH, CSE_LGTH, SRC, QLTY, CSE_META,
RCRD_ACRS, SF_ID, Created, Modified. There is **no application, filed, authorized, start, completion or expiration date field**.

BLM's field text (layer metadata): `CSE_DISP` = "Present status of the case."; `CSE_DISP_DT` = "Case Disposition Date" (nothing more).
`Created` / `Modified` are record create/edit stamps. No data dictionary for the LUA/ROW layer was reachable. The only BLM definition
found, "Disposition date is the date when the geologist closes the case; all final reclamation has been completed", is from
the OR/WA Leases and Claims standard (OR-IB-2026-006 attachment 1, section 7.8, table LSE_CLM_MLRS_POLY). That is another dataset and
must not be applied to rights of way.

## Colorado measurements (13,109 rows; all have `CSE_DISP_DT` except 3 Pending)

| CSE_DISP | rows | dated in last 365 days | dated in future | `CSE_DISP_DT` within 2 days of `Created` | within 2 days of `Modified` |
|---|---|---|---|---|---|
| Authorized | 8,457 | 62 | 2 (2052-12-31, 2029-04-29) | 0 | 93 (33 of the 62 recent) |
| Closed | 4,332 | 41 | 0 | 2 | 147 |
| Pending | 281 (+3 null) | 58 | 0 | **45 (20 of the 58 recent)** | 13 |
| Interim | 36 | 3 | 1 (2055-12-31) | 0 | 1 |

Transmission and energy subsets: `POWER TRANSMISSION FEDERAL LAND POLICY AND MANAGEMENT ACT` 998 rows (Authorized 742, 5 dated in last 365 days);
`Power Transmission Line` 193; Solar Development Lease/Grant 13; Wind Project/Site Test 10; Oil and Gas Pipelines 2,062, Facility Sites 169,
Temporary Use Permits 238.

## Rule per disposition

| CSE_DISP | What `CSE_DISP_DT` is (documented) | Evidence from the data | Stage chip | Defensible? |
|---|---|---|---|---|
| Authorized | Not documented ("Case Disposition Date") | 1,555 rows dated before 1980; 2 future-dated (look like expirations); 33 of 62 recent dates sit within 2 days of `Modified`, which fits an edit stamp as well as an authorization date | Approved or Operating cannot be told apart (no construction or in-service date) | **No** |
| Pending | Not documented | 45 of 284 equal `Created` to the day (record-creation stamp); the 3 null rows | Proposed would be right for the status, but the date is not a real application date | **No** (a record-edit stamp is not allowed) |
| Closed | Not documented | historical | EXCLUDE (closed authorization) | n/a |
| Interim | Not documented | 1 future date (2055-12-31) | EXCLUDE (no basis) | n/a |

No disposition has a documented real event date, so none can feed a stage chip. Stage would have to be guessed from `CSE_DISP`
alone and the date from a field BLM does not define; both fail the real-dates rule.

## Location rule

The geometry is the layer's own polygon (`esriGeometryPolygon`, first-party BLM). BLM states it is "derived from Legal Land Descriptions
... geocoded (mapped) using the Public Land Survey System", with "The minimum data entry requirement for legal descriptions for linear
authorizations is to the nearest 40 acre aliquot level". `QLTY` records how well each case mapped (scores 0 to 25, 100 for edited
geometry; groups 5 and 6 have no geometry or only a county). So coordinates are first-party (supplied by the layer, no township-range
geocoding by us), but they are a section/40-acre footprint, not the project site. That alone would be acceptable as an area marker;
the date and stage are what fail.

## Terms (quoted, item license text)

"These data are provided by Bureau of Land Management (BLM) 'as is' and may contain errors or omissions. ... These data are neither
legal documents nor land surveys, and must not be used as such. ... The BLM should be cited as the data source in any products derived
from these data. Any Users wishing to modify the data should describe the types of modifications they have performed. The User should
not misrepresent the data, nor imply that changes made were approved or endorsed by BLM." Commercial reuse: not restricted by the text
(attribution requested). The terms are not the reason for the verdict.

## Decision

Build nothing. No registry entry, no ingest job. Re-open only if BLM publishes a data dictionary for `CSE_DISP_DT` on the LUA/ROW layer
(or adds an application, authorization or in-service date field). The earlier "Energy & utilities" proposal for BLM rights of way
therefore stays unwired.
