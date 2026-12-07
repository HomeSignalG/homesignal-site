# WA development feeds, Phase 1: Eastern Washington (2026-12-07)

Scope: Yakima, Kittitas, Benton, Franklin, Chelan, Douglas, Walla Walla, Grant, Lincoln, Stevens, Pend Oreille, Okanogan, Asotin, Whitman, Adams, Columbia, Garfield, Ferry, Klickitat counties; the named cities; PUDs, ports, irrigation districts; BFCOG, YVCOG, Wenatchee Valley/Chelan-Douglas, Palouse, Lower Columbia and Northeast WA RTPOs.
Method: Brief followed. User-Agent `HomeSignalResearch/1.0 (public-data survey)`, about 1 request/second, one host at a time. Research only; nothing in the repo except this file was touched. Scratch: `/tmp/claude-0/-home-user-homesignal-site/9635e8b7-ff60-56b5-adc8-32fdac3a1e5d/scratchpad/eastern/`.

## Bottom line

- KEEP (license confirmed): **0**
- READY-NOT-WIRED (license UNKNOWN): **3** (Yakima city permits, Richland zoning updates, Douglas County road closures)
- REJECT / DATE-FAIL: **13** distinct layers or services (rows below)
- NO USABLE PUBLIC FEED: **37** jurisdictions or bodies (listed in the last section; see "How deep each was checked")
- Registry coverage of this region today: **none county- or city-specific.** Only statewide WA entries apply (listed below).

## ALREADY-IN-REGISTRY (do not re-probe)

| Registry id | Scope | Note |
|---|---|---|
| `wa-ecology-sepa-register` | WA statewide | applies to every county in scope |
| `wsdot-project-delivery-plan-proposed` / `-under-construction` / `-complete` | WA statewide | applies to every county in scope |
| `spokane-county-building-planning-permits` | Spokane + **Stevens** | RETIRED 2026-12-05 (`retired-sources.json`); Stevens County therefore has no live county source |
| `spokane-county-permits-xls`, `spokane-city-permits` | Spokane only | outside this scope |

Checked in `jurisdiction-registry.json` (coverage fields), `retired-sources.json`, `lib/generated/county-sources.json`. `docs/source-registry.md` mentions only the WSDOT pass for Yakima/Benton/Kittitas/Stevens/Whitman pages (honest empties), not any local source.

## Summary table

| Jurisdiction / agency | Layer or dataset URL (requested OK) | Format + geometry | Field names | Newest date + cadence | Access | Quoted terms (+URL) | (a) commercial | (b) redistribution | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| City of Yakima, Building Permits (building + planning/land-use cases) | https://gis.yakimawa.gov/arcgis/rest/services/Planning/BuildingPermits/FeatureServer/0 (portal item https://opendata.yakimawa.gov/datasets/9f6f534fd4f04b33b54043b3a59ee618_0, CSV `https://opendata.yakimawa.gov/api/download/v1/items/9f6f534fd4f04b33b54043b3a59ee618/csv?layers=0`) | ArcGIS FeatureServer + portal CSV; point; 2,746 rows | PermitID, PermitType, PermitStatus, ProjectDescription, SiteStreet, SiteCity, SiteState, SiteZipCode, SiteZone, SubmittedOnDate, IssuedOnDate, created_date, last_edited_date | Submitted 2026-12-04, edited 2026-12-06; rows from 2022-10-27; about 100-150 new a month, daily edits | anonymous, no key | Item `licenseInfo`: `null`, `accessInformation`: `null` (https://www.arcgis.com/sharing/rest/content/items/9f6f534fd4f04b33b54043b3a59ee618?f=json). DCAT `license`: empty (https://opendata.yakimawa.gov/api/feed/dcat-us/1.1.json). Sibling layers on the same portal read `<a href='https://creativecommons.org/licenses/by/4.0/'>CCL 4.0 Attribution</a>` / `accessInformation: City of Yakima GIS` (https://www.arcgis.com/sharing/rest/content/items/6e2737625e2b4bc7936188f71ffe9087?f=json) | UNKNOWN | UNKNOWN | **READY-NOT-WIRED** (see robots caveat) |
| City of Richland, Zoning Updates (rezones, annexation ordinances) | https://gisweb24.ci.richland.wa.us/arcgis24web/rest/services/Richland/ZoningUpdates/MapServer/0 | ArcGIS MapServer; polygon; 71 rows | ordinance, Note1 (year), Note2 (zone change, e.g. "AG to R-1-10", "Annexation"), Nickname, Date, UrlLink (ordinance PDF), PagesUpdate, Metadata, Note3 | 2026-06-16 (real); one `TEST` row dated 2026-10-23; about 6-10 ordinances a year | anonymous | Service `copyrightText`, `serviceDescription`, `description` all null (service JSON, same URL `/MapServer?f=json`). City site https://www.richlandwa.gov returned HTTP 403 to my request, so no terms page was read | UNKNOWN | UNKNOWN | **READY-NOT-WIRED** |
| Douglas County, Road Closures | https://services2.arcgis.com/fjst9C4kBtvXuiLQ/arcgis/rest/services/Road_Closure_view/FeatureServer/1 (hub https://explore-douglas-county-data-douglaswa.hub.arcgis.com) | ArcGIS FeatureServer; polyline; 2 rows now | RoadName, ClosureName, Location, Type, Comments, FullClosure, RoadClosureDuration, Active, StartDate, StartTime, EndDate, EndTime, ContactInfo, ExternalDocumnet | Start 2026-09-02/08, End 2026-10-24; edits 2026-12; very low volume | anonymous | DCAT `license`: `''` (https://explore-douglas-county-data-douglaswa.hub.arcgis.com/api/feed/dcat-us/1.1.json); no `rights` field | UNKNOWN | UNKNOWN | **READY-NOT-WIRED** (low value) |
| Benton County (all hub layers incl. Short_Plats, Surveys, Annexation, Zoning) | https://gisdata-bentonco.hub.arcgis.com/api/feed/dcat-us/1.1.json ; https://maps.co.benton.wa.us/server/rest/services/Short_Plats/FeatureServer/0 | polygon | RecordNumber, AuditorsFileNumber, RecordedDate, Link | last edit 2026-09-03 (Short_Plats); RecordedDate null in sample | anonymous | "Benton County authorizes the user access, for non-commercial use only, to the information that has been made available by the County..." (DCAT `license`, https://gisdata-bentonco.hub.arcgis.com/api/feed/dcat-us/1.1.json) | NO | UNKNOWN | **REJECT** (non-commercial) |
| Benton County org (services7), TIP_Project, PL_Permits, BuildingPermitsAll, CUPpermits5years | https://services7.arcgis.com/NURlY7V8UHl6XumF/ArcGIS/rest/services/ (TIP_Project/FeatureServer/0, PL_Permits/.../0, BuildingPermitsAll/.../0, CUPpermits5years/.../0) | polyline / point | TIP_Project: Year2027..Year2032, Funding_Status; PL_Permits: Date, PermitType, FullName, ApplicantName; BuildingPermitsAll: Issue_date, bldg_permit_issued_to, builder phone | TIP: fiscal years only. PL_Permits newest 2020-09-24. CUP 2020-09-14. BuildingPermitsAll last edit 2024-07-12, Issue_date 2107 garbage | anonymous | same county non-commercial grant for the hub; no per-layer license read | NO / UNKNOWN | UNKNOWN | **REJECT** (non-commercial on county hub; DATE-FAIL; personal names) |
| Chelan County, Development Sites, Plats, Stormwater Plans, Road Restrictions | https://atlas.co.chelan.wa.us/arcgis/rest/services/PW/Development_Sites/MapServer/0 (also `/Plats`, `/Stormwater_Plans`, `/RoadRestrictions`, `/Preservation_Program`) | polygon / polyline | Development_Sites: ProjType, ProjNumber, ProjectNam, **ProjYear**, Status, Lots, Owner, OwnEmail, OwnPhone, Agent, AgntEmail, AgntPhone | Development_Sites last edit 2023-09-27 (3,266 rows); Stormwater_Plans 2023-02-28; RoadRestrictions 2023-06-05; Plats Year only; Preservation_Program 0 rows | anonymous | no license text on layers (service `documentInfo` has keywords only) | UNKNOWN | UNKNOWN | **DATE-FAIL** (year-only, 3 years stale), personal names and contact fields |
| Douglas County, STIP view | https://services2.arcgis.com/fjst9C4kBtvXuiLQ/arcgis/rest/services/STIP_view/FeatureServer/0 | polyline; 195 rows | ProjectTitle, PlannedConstYear, STIPYear, Type, Funding, Phase, RoadNumber | only STIPYear/PlannedConstYear; `created_date` 2025-11-19 is data entry | anonymous | `licenseInfo: null` (item 930168c40aa14c09b7e2b4da7730d059) | UNKNOWN | UNKNOWN | **DATE-FAIL** (year-only) |
| Kittitas County, Water Mitigation Certificates | https://gis.co.kittitas.wa.us/kcgis/rest/services/AGOL/Water_Mitigation_Permits_wBP_Data/FeatureServer/0 | point; 331 rows | PERMITID, SUBMITDT, APPROVEDT, APPLICANT, CONTRACTOR, FULLADDR, PERMITSTAT, PSTLADDRESS | newest 2019-10-29 | anonymous | hub disclaimer starts "All maps, data, and information set forth herein ("Data") are for..." (https://data-kitcogis.opendata.arcgis.com/api/feed/dcat-us/1.1.json) | UNKNOWN | UNKNOWN | **REJECT** (stale 2019, applicant names/addresses) |
| Kittitas County hub (55 layers) | https://data-kitcogis.opendata.arcgis.com/api/feed/dcat-us/1.1.json | mixed | none are permits or projects | n/a | anonymous | see above | UNKNOWN | UNKNOWN | NO USABLE PUBLIC FEED |
| Yakima County, planhist_permits | https://services3.arcgis.com/9Qz94N8Zml9hnG84/arcgis/rest/services/planhist_permits/FeatureServer/0 (org `YakimaGIS`) | point; 25,603 rows | File_No, type, SubmittedD, HearDate, DecisDate, ApplicantN, ProjectNam | newest SubmittedD 2019-09-16 | anonymous | item `licenseInfo` none found | UNKNOWN | UNKNOWN | **REJECT** (stale, applicant names) |
| Yakima County, Annexations | https://services3.arcgis.com/9Qz94N8Zml9hnG84/arcgis/rest/services/Annexations/FeatureServer/0 | polygon; 882 rows | TOWN, ANNEX_NAME, ORD_NO_, EFF_DATE (string `m/d/yy`) | edit 2025-06-03; about 30 annexations since 2018 | anonymous | `licenseInfo: null`, `accessInformation: null` (item 6569a6dc51934dacb3623325569c7e37) | UNKNOWN | UNKNOWN | **DATE-FAIL** (two-digit-year strings parse to 2045-2101 for 37 rows) |
| Yakima County hub | https://adopt-a-block-yakima.hub.arcgis.com is the only hub link found; the county "Open Data" hub URL was not found on any page I fetched | n/a | n/a | n/a | n/a | n/a | n/a | n/a | NO USABLE PUBLIC FEED (permits are weekly PDFs per search results) |
| Ellensburg, CD/Annexations | https://gis.ellensburgwa.gov/server/rest/services/CD/Annexations/MapServer/0 | polygon; 244 rows | Ordinance (mostly null), Year, DateCreated | year-only | anonymous | none | UNKNOWN | UNKNOWN | **DATE-FAIL** (year-only) |
| Pullman, Tyler EnerGov history + Building Inventory | https://gis.pullman-wa.gov/service/rest/services/AddressDataManagement/Tyler_EPL_Map_Service/MapServer (layers 1 and 3 History Point/Polygon; 9 Building Inventory) | point/polygon | History: CaseNumber, CaseType, WorkClass, ApplicationDate, ProjectName | History layers: **0 rows**. Building Inventory: 12,403 rows, edited 2026-12-01, but an asset inventory (OwnerName, OwnerPhone, OwnerEmail fields) | anonymous | none | UNKNOWN | UNKNOWN | **REJECT** (history layers empty; inventory is not a change feed and carries owner contact fields) |
| Richland, CapitalImprovementProjects2024 | https://gisweb24.ci.richland.wa.us/arcgis24web/rest/services/Richland/CapitalImprovementProjects2024/MapServer | MapServer | none; layer 0 returns `{'code': 500, 'message': 'json'}`; service description "Capital Improvment Projects 2023" | n/a | anonymous | none | UNKNOWN | UNKNOWN | NO USABLE PUBLIC FEED (service has no layers) |
| Richland ArcGIS Online org (Richland_ITGIS), Energy_Services_Projects_view | https://services3.arcgis.com/5g4JcCVJwbhPOszb/arcgis/rest/services/Energy_Services_Projects_view/FeatureServer/0 | polygon; 6 rows | Name, Status (RTC, Hold), last_edited_date | 2025-11-24; project names only, no start date | anonymous | none | UNKNOWN | UNKNOWN | **DATE-FAIL** (no date field except edit stamp) |

## READY-NOT-WIRED detail

### 1. City of Yakima Building Permits (highest value found)
- **What it is:** one layer holds both building permits (`BLD-*`) and planning/land-use cases (`PLN-*`). 2,746 records, one point each. In the first 2,000 rows pulled, 61 have a null `SiteZipCode` and 0 lack a point.
- **Verified:** 5-row query, count, min/max dates, and a 2,000-row pull (scratch `yakima_bp.json`). `SubmittedOnDate` min 2022-10-27, max 2026-12-04. `IssuedOnDate` populated on 1,704.
- **Status values (counts):** ISSUED 1,456 · PENDING 559 · FINAL PROCESSING 429 · CONDITIONS OUTSTANDING 283 · RE-ISSUED 13 · AWAITING REFUND 4 · INCOMPLETE 1 · IMPROVEMENTS DEFERRED 1.
- **Type values (top):** PLN-SPR 288 (site plan review) · BLD-RES-ROOF-P 276 · BLD-RES-ROOF 203 · BLD-RES-SFR 186 · BLD-RES-SOLAR 185 · BLD-RES-MISC-ALT 167 · BLD-COM-REN 114 · BLD-RES-ADD 96 · PLN-CL1 82 · BLD-COM-NEW 67; also PLN-SEPA 36, PLN-ZON 28, PLN-RZ 2, PLN-ANX 2, PLN-PD 2, PLN-DEV 2, PLN-PRJ 1, BLD-CELL-TWR 28, BLD-COM-DEMO 11, BLD-RES-DEMO 35, BLD-MFH 21, BLD-RES-MFR 40 (the group-by query returned about 66 distinct types; rerun it for the exact list).
- **Type mapping to existing chips (proposal, no classifier change):**
  - BLD-RES-SFR, -MSTR-SFR, -DUP, -MSTR-DUP, -MFR, -MSTR-MFR, -ADU, -ADD, -MFH-* -> Residential
  - BLD-COM-NEW, -ADDN, -SHELL, -TI, -REN, -FND -> Commercial
  - BLD-CELL-TWR, PLN-CELL -> Roads & infrastructure (new label **Utility / telecom** if the chip set allows)
  - BLD-COM-GRADING, BLD-*-DEMO, PLN-ANX, PLN-RZ, PLN-ZON, PLN-PD, PLN-CPA, PLN-SPR, PLN-SEPA, PLN-PRE -> Other project (new label **Land use action** for the PLN-* family)
  - BLD-RES-ROOF(-P), -SOLAR, -SIDING-P, -POOL(S), -CARPORT, -RET-WALL, -MISC-ALT, BD-DAMAGE -> routine work: the national relevance rule (`relevance()` in `national-report.ts`) already leaves these out; do not wire as pins.
- **Stage rule (source's own words):** PermitStatus ISSUED / RE-ISSUED / FINAL PROCESSING / CONDITIONS OUTSTANDING -> Approved (permit issued is "Approved", not "Operating", per CLAUDE.md 7.12a; `IssuedOnDate` present on these). PENDING / INCOMPLETE -> Proposed. AWAITING REFUND, IMPROVEMENTS DEFERRED -> exclude. Operating is never inferred; this source has no completion status.
- **Proxy:** no. Building permits and planning cases are the primary record.
- **Personal names:** fields checked: none of the 13 fields holds an applicant, owner, email or phone. `ProjectDescription` is free text; I scanned 2,000 rows for `@` and phone patterns: 0 hits. Sample text names no person. Re-scan the full 2,746 before wiring.
- **Record link:** none in the layer. Building permits resolve to the city's SmartGov public portal (https://ci-yakima-wa.smartgovcommunity.com/Public/DocumentsView, found in the portal "Permits" page item data). A per-record URL is **not** shown by the layer, so `record_url_precision` would be `dataset` (the portal item page).
- **Robots caveat:** `https://gis.yakimawa.gov/robots.txt` reads `User-agent: *` / `Disallow: /`. I made about 8 requests to `gis.yakimawa.gov` (service listing, layer metadata, queries) **before** reading it. `https://opendata.yakimawa.gov/robots.txt` allows `/api/` with `Crawl-delay: 60`. Wire through the portal CSV (`opendata.yakimawa.gov/api/download/v1/items/<id>/csv?layers=0`) at 1 request per 60 s, not through the REST host.
- **Other Yakima items found (not feeds):** "Permits (Building and Land Use)" page links a dashboard (https://yakima.maps.arcgis.com/apps/dashboards/a6067b4483c6471791204e1b0871d684) and SmartGov; "Financials and Capital Projects" page is a Questica OpenBook vendor portal (https://yakimawa.openbook.questica.com): portal-search-only, no bulk or API found, not probed further.
- **Draft source-attribution.json line:** `"yakima-building-permits": "City of Yakima, Washington (Building Permits, opendata.yakimawa.gov)"`. Add only with the license on file (neighbouring layers are CC BY 4.0; this layer's own license is blank, so that is an inference, not a grant).

### 2. City of Richland Zoning Updates
- **What it is:** 71 polygons, one per zoning or annexation ordinance since 2018, each with an ordinance PDF link. About 6-10 a year.
- **Newest real rows:** 2026-17 (2026-06-16, "Columbia Valley Property Holdings"), 2026-13 (2026-04-07, "Bermuda Rd Rezone"), 2026-05 (2026-03-17, "French Meadows", "SAG to R-1-10"), 2025-42 (2025-12-07, "Peach Tree Estates III", "AG to R2S and C-2"), 2025-41 (2025-12-01, "The Estates at White Bluffs"). `Note2` distinct values are zone-change strings ("AG to C-3", "Annexation", ...); 5 are null.
- **Defect to filter:** row `TEST` (Date 2026-10-23, Nickname `TEST`, Note2 `M-2 to C3`) and `2026-XX` (null Nickname, Note2). Drop rows whose ordinance is not `\d{2,4}-\d{2}`.
- **Type / stage:** new type label **Land use action (rezone / annexation)**; existing chip Other project. Stage: Approved (an adopted ordinance; `Date` is the ordinance date). Never Operating.
- **Proxy:** no, but not a pin on a building permit; it is a polygon of an adopted action.
- **Personal names:** `Nickname` holds project or owner names such as "Reents", "Hayden Homes", "JUB- Engineers". Some are businesses, some may be a family name. **Exclude `Nickname`**; describe by `ordinance` + `Note2` + ordinance PDF link instead. `ordinance`, `Note1/2/3`, `UrlLink` hold no personal data in the rows read.
- **Also in the same server:** AnnexBoundaries (85 polygons, `DATEAnnex` string, newest in sample 2010; `MAYOR` and `ATTORNEY` name officials, not residents) not read further.
- **Draft attribution:** `"richland-zoning-updates": "City of Richland, Washington (Zoning Updates)"`.
- **Terms gap:** the city website returned 403, so no terms were read. Needs the license before wiring.

### 3. Douglas County Road Closures
- Two live rows (2nd St SE water-main replacement, 2026-09-02 to 2026-10-24; N Nile Ave closure). `Active` = Yes.
- Type: Roads & infrastructure; stage: Operating while `Active` is Yes and today is between StartDate and EndDate (source's own words "Full Closure", "Active"), else exclude. **Proxy** (temporary closure notice, not a development record); must not feed Residential or Commercial gates.
- **Personal names found and excluded:** `ContactInfo` holds named contractor staff and phone numbers ("Ryan Fransen, Selland Construction (509) 312-2809"). Exclude `ContactInfo`, `LastEditor`, `created_user`.
- Attribution draft: `"douglas-county-road-closures": "Douglas County, Washington (GIS)"`.

## Rejected and failed (exact words)

| Item | Reason | Exact words / numbers |
|---|---|---|
| Benton County hub | non-commercial | "Benton County authorizes the user access, for non-commercial use only, to the information that has been made available by the County pursuant to any and all restrictions, limitations, and prohibitions imposed by Federal and State Public Information laws." (https://gisdata-bentonco.hub.arcgis.com/api/feed/dcat-us/1.1.json, every dataset except City Limits, Addressing) |
| Benton `PL_Permits`, `BuildingPermitsAll`, `CUPpermits5years`, `TIP_Project` | stale or year-only, names | PL_Permits newest `Date` 2020-09-24 with `FullName`, `ApplicantName`; CUPpermits5years 9 rows, newest 2020-09-14; BuildingPermitsAll fields `bldg_permit_issued_to`, `bldg_permit_builder_phone`; max `Issue_date` read as 2107-10-19; TIP_Project only `Year2027`..`Year2032` money columns |
| Benton County `BFCOG_*` layers in same org | traffic counts and boundaries, no projects | listed in https://services7.arcgis.com/NURlY7V8UHl6XumF/ArcGIS/rest/services (BFCOG_TrafficCounts, BFCOG_MetropolitanPlanningArea, ...) |
| Chelan County Development Sites | year-only, 3 years stale, contact data | fields `ProjYear`; max `last_edited_date` 2023-09-27; `OwnEmail`, `OwnPhone`, `AgntEmail`, `AgntPhone` populated in sample ("dollarbillmoorman@hotmail.com") |
| Chelan RoadRestrictions / Stormwater Plans | stale | newest 2023-06-05 / 2023-02-28 |
| Chelan Preservation Program | empty | count 0 |
| Kittitas Water Mitigation | stale, names | newest 2019-10-29; `APPLICANT`, `PSTLADDRESS` populated |
| Kittitas hub layers | not development | Sewer/Water Districts, Zoning, Land Use, Shoreline Master Plan, Channel Migration Zones (all static boundary layers, modified 2024-11-13) |
| Grant County hub (70 datasets) and org | not development | Zoning, Municipal Annexations (modified 2026-02-27, no date field read), UGA, Road Centerlines; no permit, project or CIP layer in https://data-grantcountywa.opendata.arcgis.com/api/feed/dcat-us/1.1.json or the org service list https://services2.arcgis.com/hQZvdtFxRzJpMtdS/arcgis/rest/services |
| Walla Walla County hub (76 datasets) | not development | stormwater/sewer asset layers, Zoning, Land Use, Wetlands; no permit or project layer in https://wallawallacountygis-wwcgis.hub.arcgis.com/api/feed/dcat-us/1.1.json |
| Douglas County hub (126 datasets) | only Road Closures qualifies | rest are zoning, boundaries, stormwater asset layers |
| Whitman County org | not development | 5 services: BOCC districts, precincts, fire districts, 1-10 mile radius map, TaxSifter parcels (https://services3.arcgis.com/eoLFybJXLOtInQXJ/arcgis/rest/services) |
| Pasco (WA) city | static | `Planning/ComDev` layers: Addresses, Zoning, Land Use, LID, Latecomer, Broadmoor Development Area, hazard layers; folder `TIP` answers `{"error":{"code":499,"message":"Token Required"}}` (https://gis.pasco-wa.gov/gs/rest/services/TIP). Note: a search result for "PascoMapper" is **Pasco County, Florida**, not Pasco, WA |
| Wenatchee | no server answer | `https://maps.wenatcheewa.gov/server/rest/services?f=json` returned HTTP 404; permit activity is monthly PDFs per the city's permit-activity page (search result, not fetched) |
| Richland CIP 2024 | broken | layer query returns `{'code': 500, 'message': 'json', 'details': []}`, service has no layers |

## NO USABLE PUBLIC FEED

### How deep each was checked
- **Probed endpoints** (fetched and read): Benton, Kittitas, Grant, Walla Walla, Douglas, Yakima (city, county org), Chelan (county server), Richland, Pasco WA, Pullman, Ellensburg, Whitman org, Wenatchee (404).
- **Web-search only (no endpoint found; nothing probed):** the rest below. "No feed" means no machine-readable endpoint was surfaced by searches, not that I verified absence on the agency's own site. Treat these as open leads for a later pass with a different method (agency site crawl).

| Body | Result |
|---|---|
| Kennewick | search found only a permit search page (third-party directory text); no endpoint; portal-search-only as far as found |
| West Richland, Selah, Sunnyside, Moses Lake, Ephrata, East Wenatchee, Colville, Clarkston | nothing surfaced; unprobed |
| City of Walla Walla | GIS page needs disclaimer acceptance before interactive maps; no bulk endpoint found; unprobed |
| Pullman | EnerGov history layers exist and are empty (see table); inventory only |
| Wenatchee | monthly permit activity PDFs; layer service 404 |
| Franklin, Lincoln, Stevens, Pend Oreille, Okanogan, Asotin, Adams, Columbia, Garfield, Ferry, Klickitat, Whitman counties | no hub or permit layer surfaced; Whitman org has 5 non-development layers; Klickitat has a viewer (imap.klickitatcounty.org per a directory) not probed; Okanogan viewer reportedly legacy |
| Yakima County | permit applications and issuance are weekly PDFs per search results; hub URL not found |
| Kittitas County | permits tracked in SmartGov (vendor) per press release; Water Mitigation layer stale (see above) |
| Grant, Chelan, Douglas, Benton PUDs | search found project PDFs and one OASIS "Transmission Heat Map" (Grant PUD, OASIS, not an open endpoint); no ArcGIS or open data endpoint surfaced; BPUD service-area boundary layers in the Benton org are boundaries only |
| Franklin PUD, Port of Pasco / Benton / Walla Walla / Moses Lake | nothing surfaced (the only Port of Pasco hit was an Ecology facility record) |
| Irrigation districts (Yakima-Tieton, Roza, Sunnyside Valley, etc.) | nothing surfaced; unprobed |
| BFCOG, YVCOG, Chelan-Douglas Transportation Council (the Wenatchee Valley area MPO; I found no separate "Wenatchee Valley TMA" site), Palouse RTPO, Lower Columbia RTPO, Northeast WA RTPO | TIPs surfaced as PDFs (Yakima city TIP PDFs, BFCOG obligation reports on WSDOT's site, CDTC 2025-2028 TIP on a Squarespace page); no map or open data layer. Benton County's own TIP_Project layer is year-only and non-commercial |
| Hanford-area DOE | federal; out of this pass's method (note only: Richland hosts some Hanford legacy layers under `Hosted/Hanford_Legacy_Data2`, not examined) |

## Cross-cutting findings

1. **Eastern WA is almost bare.** Of 19 counties and 16 cities, one city (Yakima) publishes a permits layer with current dates. Everything else surfaced as boundaries, assets, stale (2019-2023) or PDF-only.
2. **License is the blocker, not data.** Yakima Building Permits and Richland Zoning Updates are current and well formed but carry no license text. Benton County publishes the one explicit license in the region and it forbids commercial use.
3. **Yakima's portal pattern is promising:** other layers on opendata.yakimawa.gov are CC BY 4.0; asking is not allowed, so the permits layer stays "ready, not wired" until its license is readable.
4. **ArcGIS Server hosts in this region return 404 for `robots.txt`** (Richland, Chelan, Benton, Kittitas, Ellensburg, Pullman, Pasco): no restriction published. `gis.yakimawa.gov` disallows all; see the Yakima caveat above.
5. **Do not rely on search-result URLs as feeds.** Two search hits were wrong jurisdictions (Pasco County FL ArcGIS org; Kitsap County hub returned for Kittitas). Both were discarded.
