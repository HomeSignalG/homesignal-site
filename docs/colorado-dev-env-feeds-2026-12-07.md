# Colorado development and environmental-change feeds (2026-12-07)

Goal: back the Map 1 Type and Stage chips for Colorado ZIPs with first-party, public, no-cost,
machine-readable feeds of development AND environmental change. Rules applied to every source:
first-party government only, no login/token/payment, no restrictive terms, a real date, a type or
description, and a location. Every URL below was requested and answered HTTP 200 unless marked
"not fetched". Nothing was deployed or written to production.

Receipts (per-candidate JSON with the quoted terms) were produced by four research passes and
re-probed by the session for every source that was wired.

## 1. Added to the registry (6 entries, 0 connector changes)

| registry_id | Agency | Geometry | Newest date | Last 365 d | Terms (quoted) | Commercial reuse | Chip mapping |
|---|---|---|---|---|---|---|---|
| `mhfd-projects` | Mile High Flood District | polyline, 188 kept of 1,021 | 2026-12-01 | 21 starts | "all materials are provided 'as is' without warranties of any kind ... Users assume all risks associated with its use" | not barred | Utility (Roads & infrastructure); Startup/Design = Proposed, Construction/In Progress = Approved |
| `denver-capital-projects` | City and County of Denver | polygon, 350 kept of 501 | 2026-12-07 start | 34 starts | UNKNOWN: no license text on the item; Terms of Use page has only "Be advised that the information available on this website may not reflect official positions of the city." | UNKNOWN, no bar found | Parks/Arts/Safety/Library/Facilities = Civic & public; Mobility/Transit/Bridges/Storm/Sanitary = Roads & infrastructure; Other = Other project; Not Started/On Hold = Proposed, In Progress = Approved |
| `usfs-timber-harvest-co` | USDA Forest Service (FACTS) | polygon, 2,333 CO | 2026-11-12 completed | 156 | service states no use restriction; self-reported, incomplete | not barred | Industrial; Accomplished = Operating |
| `usfs-silviculture-tsi-co` | USDA Forest Service (FACTS) | polygon, 787 CO | 2026-11-15 completed | 139 | same | not barred | Other project; Accomplished = Operating |
| `usfs-hazardous-fuels-co` | USDA Forest Service (FACTS) | polygon, 29,350 CO | 2026-11-15 completed | 966 | same | not barred | Other project; Accomplished = Operating |
| `colorado-dwr-well-permits` | CO Division of Water Resources (Socrata `wumm-7awb`) | point (lat/lng 99.5%) | 2026-12-04 issued | 1,137 kept categories | dataset license empty; State terms: "Applications using data supplied by this site must include the following disclaimers on their sites: 'The data made available here has been modified for use from its original source, which is the State of Colorado.'" | not barred | Gravel Pit, Dewatering = Industrial; General Purpose = Other project; Permit Issued = Approved, Well Constructed = Operating |

Honest labels: DWR rows are WELL PERMITS, not building permits; USFS rows are completed vegetation
treatments (self-reported, not complete); MHFD and Denver rows are capital projects. Domestic,
monitoring and Geoexchange wells are filtered out (Geoexchange status is "NA" and cannot be bucketed);
contact names are never read.

## 2. Kept as leads, NOT wired (connector cannot read them yet, or a date rule is unresolved)

| Source | Why not wired |
|---|---|
| ECMC oil and gas permits (`PERMITS_SHP`, `PERMITS_PENDING_SHP` daily zips) | **WIRED 2026-12-07 (ingest #1216 merged; site entries in this PR):** homesignal-ingest `scripts/ecmc_permits_convert.py` converts the zips to public CSVs; registry entries `colorado-ecmc-approved-permits` (Perm_Appr, Approved) and `colorado-ecmc-pending-permits` (Recv_Date, Proposed) read them. Terms and receipts: `docs/corporate-output-ecmc-oil-gas-permits-2026-12-07.md`. ArcGIS REST for the same data needs a token (rejected). |
| EPA ICIS-NPDES, Colorado COR4 construction stormwater | Best land-disturbance signal (1,506 certificates effective in 365 d, `EFFECTIVE_DATE`, ZIP on all). Dates only exist in a 356 MB bulk CSV join; the ECHO REST call has no dates. Needs an ingest job, not a registry entry. **Built 2026-12-07: homesignal-ingest `scripts/colorado_cor4_convert.py` (weekly) publishes `county-permits/colorado-cor4/permits.csv`; registry entry `colorado-cor4-construction-stormwater` (csv, native ZIP column, the file's own point on 1,488 of 1,506 rows). Ingest job merged 2026-12-07 (homesignal-ingest #1215); the `county-permits` bucket already existed (created 2026-12-05), so nothing was held. First real publish dispatched from main 2026-12-07 19:27Z.** |
| BLM MLRS Land Use Authorization (Rights of Way), `BLM_Natl_MLRS_LUA_ROW` | Anonymous FeatureServer, 13,108 Colorado cases incl. transmission, solar, wind, oil and gas. `CSE_DISP_DT` means different things per `CSE_DISP`, locations are PLSS to about 40 acres, and only 16 transmission rows exist. Held until a date rule per disposition is decided. |

## 3. Rejected or no usable public feed

Local (none of the six uncovered counties yielded a keep): Firestone Development Projects (no application date, license unknown), Brighton Planning Development Status (only GIS record dates), La Plata `LPC_Planning_Projects` (year inside the project number only; permit downloads need a login), Broomfield `fiber_to_home_permits` (edit date only; hub is CC BY 4.0 but the catalog holds no permit, site-plan or CIP layer), Greeley second hub (terms bar combining data for permitting), Evans ("designed and intended for City of Evans use only"), Frederick (open license, annexations end 2021), Durango (PDF only, owner names, non-commercial terms), Dacono, Fort Lupton, Morgan, Fort Morgan, Brush, Fountain, Monument, Falcon, Estes Park (no usable public feed; permits behind a login or search page only). Capital-project layers rejected for year/season text or terms: Denver proposed transportation (year only), Lakewood, Greenwood Village, Aurora ("developed solely for internal use only"), Englewood, Thornton, Westminster, Denver Water, Metro Water Recovery.

Statewide and federal: CDOT funded-road datasets and ROW archive (edit stamps or years only), DRCOG/PPACG/NFRMPO/PACOG TIP layers (no real dates), CDPHE/CWRPDA SRF intended use plan (no date or location below county), CDE BEST grants (bot challenge, not evaded), GOCO (year only), USACE Regulatory Request System (works anonymously through the app's own endpoint, but Colorado currently has only 10 generic multi-state notices and no project-specific ones: re-test later), BLM NEPA Register (30 days only, county only), CO PUC dockets (HTML only), BLM Colorado lease sale parcels (month and year), BLM vegetation treatments (newest 2024-12), Colorado Forest Tracker (year only), CSFS portal (no activity layer), HIFLD transmission lines (context only, no dates, no first-party host found).

## 4. Proposed new type labels (for the founder; the classifier is unchanged)

| Proposed label | Would cover | Mapped today to |
|---|---|---|
| Water & drainage | MHFD flood and drainage projects, Denver Storm and Sanitary, SRF-style water/sewer projects | Roads & infrastructure (use_type Utility) |
| Energy & utilities | BLM rights of way (transmission, solar, wind), oil and gas pads, substations | not wired |
| Forest management / tree removal | USFS timber harvest, silviculture, hazardous fuels | Industrial (timber), Other project (others) |
| Wells & water rights (proxy) | DWR well permits | Industrial (gravel pit, dewatering), Other project |
| Wetlands & waters | USACE 404 and 10 notices | not wired |

## 5. Not measured here

Per-ZIP chip gains need the per-source ZIP lists produced by the engine after `get-address-report`
is deployed and ZIPs refresh; the scorecards in PR #3219 are not updated by this change.
