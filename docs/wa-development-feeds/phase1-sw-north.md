# Phase 1 — SW + North Puget Sound + Olympic Peninsula WA (research only, 2026-12-07)

Scope: Clark, Whatcom, Skagit, Island, Clallam, Jefferson, Mason, Grays Harbor, Lewis, Cowlitz, Pacific, Wahkiakum, San Juan, Skamania, Klickitat counties; their largest cities; utility/port/district sources; RTC / Whatcom COG / Skagit COG / Cowlitz-Wahkiakum COG / QUADCO TIPs.
Method: ArcGIS REST service roots and layer queries, ArcGIS Hub DCAT feeds, arcgis.com sharing search and item pages, Socrata Discovery API, plain GETs of agency pages. UA `HomeSignalResearch/1.0 (public-data survey)`, about 1 request/second, sequential per host. Nothing written outside this file and the scratchpad.
"Personal names checked" in every receipt means I read the field list and sample rows of that layer for applicant, owner, taxpayer, contact, email, phone and staff-name fields.

## Counts
- KEEP: 1
- READY-NOT-WIRED (license UNKNOWN): 4
- ALREADY-IN-REGISTRY: 5 ids (plus 1 extension note)
- REJECT (terms, stale, or not development): 14 sources
- DATE-FAIL: 20 layers across 10 agencies
- NO USABLE PUBLIC FEED: Whatcom, Clallam, Lewis, Cowlitz, Grays Harbor, Pacific, Wahkiakum, Klickitat, Mason (permits), Skamania (permits) counties; Whatcom COG; QUADCO; ports and PUDs (web pages / news RSS only)

## Summary table

| Jurisdiction / agency | Layer or dataset URL (requested OK) | Format + geometry | Field names (id, status, address/type/desc, dates, ZIP/coords) | Newest date + cadence | Access | Quoted terms (+URL) | (a) commercial | (b) redistribution | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| Island County Assessor: Plats | https://services6.arcgis.com/Q2crTJYujvn27IJC/arcgis/rest/services/Plats/FeatureServer/0 | ArcGIS FeatureServer, polygon, 950 | `PlatNo`, `Plat_name`, `Type` (Plat/Condo/…), `Record_Date`, `Record_Year`, `Map` (PDF link), `AF`; no ZIP (polygon) | Record_Date 2026-07-02; edit stamp 2026-10-08; low volume: 3 recorded since 2024-01-01, 1 since 2025-01-01 | none | "Access Constraints None. Use Constraints None. Please check sources, scale, accuracy, currency and other available information." (https://maps.islandcountywa.gov/WebFiles/DataDownloads/Metadata/Plats.html; item licenseInfo links to that page) | YES | YES | KEEP (low yield) |
| Camas (city): Camas Development Projects | https://services6.arcgis.com/vkqYJw02wbr9rLv8/arcgis/rest/services/Camas_Development_Projects/FeatureServer/19 | ArcGIS FeatureServer, point, 121 | `Case__`, `Project_Name`, `Project_Description`, `Location` (address with ZIP), `Status`, `App_Type`, `Permit_Type_Desc`, `AppDate`, `Tax_Parcel` | AppDate 2026-09-26; 28 cases since 2025-12-07, 65 since 2024-12-07 | none | item 39bccbcce2d342a5b0e53caa3495fe04: licenseInfo `""`, accessInformation `""`; snippet "Locations of recent development projects and permits for the City of Camas" (https://www.arcgis.com/sharing/rest/content/items/39bccbcce2d342a5b0e53caa3495fe04?f=json) | UNKNOWN | UNKNOWN | READY-NOT-WIRED |
| Clark County: DevelopmentInspections | https://gis.clark.wa.gov/arcgisfed/rest/services/DevelopmentInspections/MapServer/0 | ArcGIS MapServer, point, 1,954 | `ExternalFilenum`, `MarketingName`, `Description`, `Statusdescription`, `TypeofWork`, `address`, `CreatedDate`, `Precondate`, `Issuedate`, `Provisionalacceptancedate`, `CompletedDate`, `parcelid` | CreatedDate 2026-11-30; 190 created in 2026, 445 since 2025-01-01 | none | layer description "For complete metadata details see: http://gis.clark.wa.gov/gishome/Metadata/?pid=metadata.layer&dbsID=7333" (page is JS-rendered, no terms text readable); county hub license text: "Clark County does not warrant the accuracy, reliability or timeliness of any information in this system, and shall not be held liable for losses caused by using this information. Portions of this information may not be current or accurate." (https://hub-clarkcountywa.opendata.arcgis.com/api/feed/dcat-us/1.1.json) | UNKNOWN | UNKNOWN | READY-NOT-WIRED |
| Whatcom County: RoadClosures_public | https://services1.arcgis.com/6jEyBm2OMIBxuM1E/arcgis/rest/services/RoadClosures_public_dec1fff94c6a4de49fd2db6af5d9a75d/FeatureServer/1 | FeatureServer, polyline, 19 (+58 block points) | `street`, `reason`, `description`, `laneimpact`, `starttime`, `endtime`, `url`, `travelstatus` | starttime 2026-10-26, created 2026-12-03 (blocks); 13 of 19 reason Construction, 5 not yet ended | none | item d666d50b303c44d39d54333a15e90e27 licenseInfo: "Copyright 2025 Esri … Licensed under the Apache License, Version 2.0 … distributed under the License is distributed on an "AS IS" BASIS" (Esri template software license, silent on the data). County GIS statement (item 42bd4ad32860462198d877740308e038): "USE OF WHATCOM COUNTY'S GIS DATA IMPLIES THE USER'S AGREEMENT WITH THE FOLLOWING STATEMENT: Whatcom County disclaims any warranty … hold Whatcom County harmless …" | UNKNOWN | UNKNOWN | READY-NOT-WIRED (proxy) |
| Clark County: Road Closures | https://gis.clark.wa.gov/arcgisfed/rest/services/Hosted/RoadClosures_public_0f5e6cf1378b4b1b97cf533967f0b7bd/FeatureServer/1 | FeatureServer, polyline, 14 | `street`, `reason`, `description`, `laneimpact`, `starttime`, `endtime`, `url`, `altroute` | starttime 2026-11-09, endtime to 2027-10-31; all 14 reason Construction, 7 not yet ended | none | no licenseInfo or copyright on service; hub text as above | UNKNOWN | UNKNOWN | READY-NOT-WIRED (proxy) |
| Clark County: ProposedDevelopments_PublicView (and ActiveDevelopmentPermits, a 115-row subset with the same schema) | https://gis.clark.wa.gov/arcgisfed/rest/services/DevelopmentPermits/ActiveDevelopmentPermits/FeatureServer/0 | FeatureServer, point | same as registry | Received 2026-11-12 / 2026-12-04 | none | — | — | — | ALREADY-IN-REGISTRY `clark-county-active-dev-permits` |
| Skagit County: Active_Permits_Last_5_Years layer 7 | https://geo.skagitcountywa.gov/server/rest/services/Planning/Active_Permits_Last_5_Years/MapServer/7 | MapServer, point | `PermitNumber`, `CompDescription`, `Applied`, `Approved`, `Issued`, `PermitDetails` | — | none | — | — | — | ALREADY-IN-REGISTRY `skagit-county-active-permits` (extension candidates below) |
| City of Bellingham: Permits | https://maps.cob.org/arcgis3/rest/services/Maps/Permits/MapServer/0 | MapServer, point | — | — | none | — | — | — | ALREADY-IN-REGISTRY `bellingham-trakit-permits` |
| WSDOT project delivery plan (statewide, covers all 15 counties) | https://data.wsdot.wa.gov/arcgis/rest/services/Shared/WSDOTProjectDeliveryPlanCurrent/FeatureServer/0 | polyline | — | — | none | — | — | — | ALREADY-IN-REGISTRY `wsdot-project-delivery-plan-{proposed,under-construction,complete}` |
| WA Ecology SEPA Register (statewide) | data.wa.gov | Socrata | — | — | none | — | — | — | ALREADY-IN-REGISTRY `wa-ecology-sepa-register` |
| City of Vancouver (6 public layers: Capital and Transportation Improvement Projects, Permits and Code Enforcement Data public view, Housing unit permits, Capital Projects, Multifamily Tax Exemption sites, Pavement Moratorium) | https://services.arcgis.com/oNvpY90qsPDizwkN/arcgis/rest/services/Capital_and_Transportation_Improvement_Projects_Publish/FeatureServer (item ae64a18a22c247609601f0a78c960768) and the other five items listed in the receipts | FeatureServer | — | permits item modified 2026-01-23 | none | "License. COV grants you a limited, non-exclusive license to access the GIS Data solely for your personal use. 3. Prohibited Uses. You may not rely on the GIS Data for any legal purpose or other purpose. You may not sell, reproduce, or distribute the GIS Data." (item licenseInfo, https://www.arcgis.com/sharing/rest/content/items/ae64a18a22c247609601f0a78c960768?f=json) | NO | NO | REJECT (terms) |
| Island County: BuildingPermits | https://maps.islandcountywa.gov/arcgis/rest/services/Planning/BuildingPermits/MapServer/0 | MapServer, point, 1,626 (859 are "Appraiser Flag") | `permit_type_description`, `permit_number`, `issued_date`, `primary_parcel_number`, `smartgov_url` | issued_date 2026-02-09, earliest 2024-01-03; nothing after 10 months | none | service description and copyright both read "test" | UNKNOWN | UNKNOWN | REJECT (stale, assessor flags) |
| Island County: Access_Utility_Permits | https://services6.arcgis.com/Q2crTJYujvn27IJC/arcgis/rest/services/Access_Utility_Permits/FeatureServer/0 | FeatureServer, point, 3,996 | `PermitNumber`, `PermitType`, `DateIssued`, `taxpayer` (person names) | DateIssued 2023-09-27 | none | copyright "Island County" | UNKNOWN | UNKNOWN | REJECT (stale 38 months; taxpayer names) |
| Clark County: 11 other layers (see DATE-FAIL table) | various | — | — | — | — | — | — | — | DATE-FAIL / REJECT |
| Whatcom, Clallam, Lewis, Cowlitz, Grays Harbor, Pacific, Wahkiakum, Klickitat counties | none found | — | — | — | — | — | — | — | NO USABLE PUBLIC FEED |

## Kept and ready sources

### 1. Island County Assessor: Plats (KEEP, low yield)
- URL: https://services6.arcgis.com/Q2crTJYujvn27IJC/arcgis/rest/services/Plats/FeatureServer/0 (item 132b95e84887402196c439cd371ecb08, modified 2026-12-04). 950 polygons, mostly historical (earliest 1889). The only recent records are 3 since 2024-01-01 (newest "The Galleon Condominiums", Condo, Record_Date 2026-07-02).
- Terms quoted above. The metadata page also carries an Assessor's disclaimer (accuracy of boundaries); it restricts nothing.
- Type mapping: no existing chip fits a plat or condo boundary; closest is Other project. Proposed new type label: **Land division (plat / condo)**.
- Stage rule: a recorded plat (`Record_Date` present) = Approved. Never Operating (recording is not construction).
- Proxy: no, it is the approval record itself. Because it is polygon geometry only and no ZIP column, membership needs the polygon test.
- Personal names: checked. `created_user` and `last_edited_user` are staff user ids; exclude them. No owner or applicant fields.
- Draft source-attribution.json line: `"island-county-plats": {"credit": "Island County Assessor's Office, Plats"}`
- Caveat: at about 1 recorded plat a year this adds almost nothing. Wire only if the founder wants complete Island coverage.

### 2. City of Camas: Camas Development Projects (READY-NOT-WIRED)
- URL: https://services6.arcgis.com/vkqYJw02wbr9rLv8/arcgis/rest/services/Camas_Development_Projects/FeatureServer/19 (121 points). Item modified 2025-03-24 but data edits are current (AppDate 2026-09-26). Not in the registry (the Clark entry covers unincorporated Clark only).
- License: the item states nothing (licenseInfo and accessInformation are empty strings). Mark ready, not wired.
- Status values (8, verbatim): Approved, In Review, On Hold, Public Hearing Scheduled, Review Expired, Review Paused - Pending Applicant Response, Void, Withdrawn.
- App types (verbatim): BLA Boundary Line Adjustment, CA/CAR Critical Area Review, CUP Conditional Use, DR Design Review, FP Final Plat, PLATALT Plat Alteration, SEPA SEPA Review, SHOR Shoreline, SP Short Plat, SPRV Site Plan Review, SUB Subdivision.
- Type mapping: SUB, SP, FP, PLATALT, BLA → proposed new label **Land division (plat / short plat / boundary line)**; SPRV, DR, CUP → classify from `Project_Description` with the shared classifier (Residential / Commercial / Industrial / Civic); SEPA → proxy label **Environmental review (SEPA)**; SHOR and CA/CAR → proposed new label **Shoreline / critical areas**.
- Stage rule: In Review, Public Hearing Scheduled, Review Paused - Pending Applicant Response → Proposed; Approved → Approved; Void, Withdrawn, Review Expired, On Hold → exclude. Never Operating.
- Proxy: SEPA, SHOR, CA/CAR, BLA rows are proxies and must not feed the Residential gate or Commercial evidence rule.
- Personal names: `Applicant` contains person and company names (example: "Tom Tidland: CBI LLC") and must be excluded. `Project_Description` and `Project_Name` can embed owner surnames (example "Tidland Property : Boundary Line Adjustment"), so build the title from `Permit_Type_Desc` plus `Location` only, or add a surname rule. `Website_Notes__PUBLIC_` not checked for names beyond sample; exclude.
- No per-record URL field exists; record links would be dataset-level.
- Draft attribution: `"camas-development-projects": {"credit": "City of Camas, Camas Development Projects"}` (add only once a license statement is on file).

### 3. Clark County: DevelopmentInspections (READY-NOT-WIRED)
- URL: https://gis.clark.wa.gov/arcgisfed/rest/services/DevelopmentInspections/MapServer/0 (1,954 points). Not in the registry. Inspections of land-development construction (site improvements, roads, utilities, stormwater) after approval. Real dates: `CreatedDate`, `Precondate`, `Issuedate`, `Provisionalacceptancedate`, `CompletedDate`; newest CreatedDate 2026-11-30.
- `Statusdescription` (verbatim, 9): Active, Application Incomplete, Build-Out, Cancelled, Draft, Final, Pre-Construction, Provisional Acceptance, Warranty. `TypeofWork` is Public, Private or None (not a Type). 1,510 rows carry `MarketingName`, 1,500 an `address`, 1,513 a `Description`.
- Sample (newest): "Ph 8 preconstruction meeting for Ramble Creek PUD" (Pre-Construction, Public, 18600 NE 50TH AVE, VANCOUVER, WA 98686); "Construction of site improvements for an 18,000 SF skilled trades building at Skyview HS" (Cancelled, Public).
- Type mapping: read `Description` with the shared classifier; Residential subdivision work → Residential; school and public buildings → Civic & public; roads and utilities → Roads & infrastructure.
- Stage rule (founder decision needed on the two middle values): Pre-Construction, Active, Build-Out → Approved (under construction); Provisional Acceptance, Warranty → Approved (accepted, not final); Final → Operating (completed, agency record); Cancelled, Draft, Application Incomplete → exclude.
- Proxy: it is a construction-stage proxy for land developments already in `clark-county-active-dev-permits`. It must not be a second pin on those; join on `MarketingName` / project id and use it only to move the stage. Duplicate rows per file number exist (DIN-2026-00118 appears twice, one with address "No primary address specified").
- Personal names: `Staffuserformattedname` holds county inspector names, exclude. `MarketingName` and `Description` are project names but can carry surnames (see the Clark finding below); apply the same surname rule.
- Terms: no license on the layer. Hub text quoted in the table. The metadata page is a JavaScript application and returned no readable terms.
- Draft attribution: `"clark-county-development-inspections": {"credit": "Clark County, Washington, Community Development"}` (only with evidence on file).

### 4 and 5. Whatcom County and Clark County Road Closures (READY-NOT-WIRED, proxy, low value)
- Esri's road-closure template. Real `starttime` / `endtime`, reason, description, per-closure `url` sometimes. Whatcom 19 line closures (13 Construction, 5 Construction and not ended); Clark 14 (all Construction, 7 not ended). Many Whatcom rows have null dates.
- Type: Roads & infrastructure; proposed new label **Road work zone (temporary)**.
- Stage rule: not started → Proposed; started, not ended → Approved (under construction); ended → exclude. Never Operating.
- Proxy: yes; these are traffic operations records, not project records. Must not stack on WSDOT or permit pins.
- Personal names: none in the field list (checked).
- License: the only text is Esri's Apache 2.0 template notice, which does not address the data. UNKNOWN for both answers.
- Draft attribution: `"whatcom-county-road-closures": {"credit": "Whatcom County Public Works"}`, `"clark-county-road-closures": {"credit": "Clark County Public Works"}`.

## Findings that matter beyond new sources

1. **Washington Public Records Act exposure in the existing Clark registry entry.** `clark-county-active-dev-permits` titles records with `MarketingName`. The newest rows include "Miller New Single Family Residence", "Henley Residence", "Mischian Residence", "John Demchek Home Business", "Gojak Adult Family Home Sewer Wavier" (queried 2026-12-07 on `ProposedDevelopments_PublicView/FeatureServer/0`, `MarketingName LIKE '%Residence%' OR '% ADU%' OR '%Home Business%'`). These are applicant surnames or full names. The registry file was not edited.
2. **Skagit active-permits extension candidates (same registry id, not re-probed).** Layer 7 has 14 `CompDescription` values and the registry filters to 4. Counts: Floodplain Permit 310, Public Health | On Site Septic 375, Water System Evaluation 196, Access Permit (Public Works) 102, Mechanical (Residential) 480. Real dates exist (`Applied`, `Approved`, `Issued`). Floodplain Permit maps to a new label **Floodplain / stream work**; septic and water system evaluations are proxies.
3. **City of Vancouver publishes six useful layers (capital and transportation projects, 3-year rolling building permits plus code enforcement, housing unit permits, MFTE sites) behind a personal-use-only license.** The earlier registry note says the Vancouver orgs were private; they are public, so a request to the City for commercial reuse would be the only route. This session did not contact anyone.
4. **The Clark Hub (71 datasets) holds no permit or project data**; development data lives only on the `gis.clark.wa.gov/arcgisfed` server.

## Rejected and failed

### Terms
| Source | Exact words | Source URL |
|---|---|---|
| City of Vancouver GIS layers (6 items) | "GIS Data Terms of Use 1. Purpose. The City of Vancouver (“COV”) makes available certain GIS maps, data and metadata (“GIS Data”) to the public as a public service. 2. License. COV grants you a limited, non-exclusive license to access the GIS Data solely for your personal use. 3. Prohibited Uses. You may not rely on the GIS Data for any legal purpose or other purpose. You may not sell, reproduce, or distribute the GIS Data." | https://www.arcgis.com/sharing/rest/content/items/ae64a18a22c247609601f0a78c960768?f=json |
| City of Vancouver: Capital Projects (item b5f1d3f8567740ed8c9febe6b314b950) | "Any sale, reproduction or distribution of this information, or products derived therefrom, in any format is expressly prohibited." | https://www.arcgis.com/sharing/rest/content/items/b5f1d3f8567740ed8c9febe6b314b950?f=json |
| City of Vancouver Hub DCAT | HTTP 403 (`city-of-vancouver-wa-geo-hub-CityOfVancouver.hub.arcgis.com/api/feed/dcat-us/1.1.json`); not retried or worked around | — |

### Stale or not development
| Source | Finding |
|---|---|
| Island County BuildingPermits | newest issued_date 2026-02-09 (10 months old), 859 of 1,626 are "Appraiser Flag", description "test" |
| Island County Access_Utility_Permits | newest DateIssued 2023-09-27; `taxpayer` carries person names; description says "issued within the past 6 months" but the data does not match |
| Island County RoadClosures | 1 record (boat transfer), storm-operations layer, not development |
| San Juan County Vacation Rental Permits (gis.sanjuancountywa.gov/arcgis/rest/services/Planning/Vacation_Rental_Permits/FeatureServer/1) | 770 rental licenses, owner and contact name/phone/email fields, no permit date |
| San Juan County Orion/Permits MapServer | titled "Historical Permits", layers 1991-2009 |
| Port Angeles (gis.cityofpa.us/legacy) | Planning layers are zoning/land-use; "Shoreline Permit" layer is 1 empty polygon; StreetSaver newest Install_da 1999, PCI_date 2009 |
| Mount Vernon CityPlats2 (services7.arcgis.com/6P1T5eIC5rmIemSw) | 1,356 plats, newest Recorded_Date 2024-01-29, Revised 2022-09-19 |
| Camas Socrata (performance.cityofcamas.us) | "CD - Land Use Permits and Pre-Apps" updated 2018-03-05; all other datasets budget/finance, 2018-2025 |
| Longview RoadClosures_public | newest start/end 2024-06-13 / 2024-06-18 |
| Washougal CIP (services6.arcgis.com/ZcuYjGGvzsyH5Zu7) | 18 points, completion text "December 2022"; no date field |
| Chehalis Basin Flood Authority Local Projects (services7.arcgis.com/WW5lgea2Y0mYbpH6) | 133 points, End_Date newest 2025-06-30, sponsors include tribes and counties; not a county feed |
| Clark Residential_Developments_2023_to_2024 | 201 rows, static 2023-2024 vintage; PlanningReviews 31 rows newest download 2025-09-10 |
| Ferndale (Michigan) layers | the `CityofFerndale` org in arcgis.com search is Ferndale, MI (Livernois, Marihuana layers); ignored |
| Mason County Permits (services.arcgis.com/vpSGFtTcbZuBubGm) | Mason County, Illinois org, and token required |

### DATE-FAIL (year-only, fiscal-year-only, id-year-only, text-only or null dates)
| Agency | Layer(s) | Why |
|---|---|---|
| Clark County | Utility_Permits (4,596 lines; both ClarkView_Public and PublicWorks copies) | only `CaseCreatedYear`, `ExpirationDate`, and `PublishDt` (bookkeeping, 2026-11-27) |
| Clark County | 6YearTransportationImprovementProgram (12) | `TIPYear` year-only / null, `PublishDt` bookkeeping |
| Clark County | CapitalFacilitiesPlanProjects (45), MitigationProject (324) | no project date |
| Clark County | Hosted/Public_Works_Projects_view (15 points + 15 lines) | `datestart`, `dateend`, `status` all null in the sample rows; `projectcontact` field present |
| Clark County | InfrastructureProjects_public (85 polygons) | 6 of 85 carry planstart/planend, 0 carry actstart; `pocname`, `pocemail`, `pocphone` present |
| Clark County | Surface_Treatments 2024_2025_2026 (1,007), Pavement_Preservation_Projects | `ConstrYear` only |
| Clark County | Annexations (414) | `EffYear` only |
| Skagit County | CountyRoadProjectsPoints (152) / Lines (177) | `Project_Schedule` text "Construction in 2025", `Year_Completed` year; `CreationDate`/`EditDate` are edit stamps; `Contact_Information` holds names and emails |
| Skagit County | Drainage projects (158), Fish passage (65), Restoration (95) | `Date_Completed` string year ("2002"), `Year` integer, no dates |
| Battle Ground | Active_Development_Update (103 polygons, statuses incl. "Under Construction", "Prelim Approval") | no date field; plan numbers carry id-year only (LUDII23-0012) |
| Battle Ground | Capital_Improvement_Projects_2026_WFL1 (Facilities 1, Transportation 14, Parks 8, Stormwater 4, Sewer 4, Streets 152, Water 3) | `Timeline` null; `EngineerEmail` field |
| Ferndale (WA) | iMap_CDDDevelopmentProjects (43 polygons: Name, Status, PermitNum, Lots, Units, DevType), Hosted/iMap_CapitalProjects (24) | no date fields; `completion` blank text |
| Port Townsend | 2025Projects_gdb (69), Discovery_Road_Project, GrantsPossibleProjects (`Year` only) | no dates; `Completed` yes/no |
| Skamania County | Project_Roads (4), Grind_and_Pave_Project_Routes (2) | `From_Date`/`To_Date` null |
| RTC (SW WA RTPO/MPO) | TIP20262029_Corridor/General/PlaceProjects | fiscal-year flags `F2026`..`F2029` only |
| Skagit COG | RTIP2026_Projects, RTIP 2025/2024 | `STIPYear` only |
| Cowlitz-Wahkiakum COG / SW WA RTPO | LineProjects_2050RTPa (200) and sibling RTP layers | `EstPrjComp` text range "Six to Ten Years (2028 - 2033)" |

### LOCATION or access failures, and no usable feed
| Agency | What was requested | Result |
|---|---|---|
| Whatcom County | `wcgis.whatcomcounty.us/arcgis/rest/services` (18 folders); `Energov_FS` and `Energov_Prod` folders list 0 services; EnterprisePublishing has Planning (zoning, comp plan, CWSP, ag overlay), Transportation (roads), Environmental | no permit or project layer. Org `services1.arcgis.com/6jEyBm2OMIBxuM1E` (96 services) has no permit/project layers either. Permitting is EnerGov (vendor, not published). |
| Whatcom COG | arcgis.com search for WCOG | only transit/survey items; no TIP layer |
| Mason County | `gis.masoncountywa.gov/arcgis/rest/services` (folders Smartgov, PlanningMapLibrary, CityOfShelton, MasonCoSite) | Smartgov layer = tax parcels with owner names (60,525); Shelton_EnerGOV = addresses, parcels, zoning; no permits |
| Jefferson County | `gisdata-jeffcowa.opendata.arcgis.com` DCAT, 48 datasets | hazards, zoning, parcels, sewer lines; no permits or projects |
| Clallam County | `gis.clallamcountywa.gov/arcgis`, `gis.clallamcountywa.gov/server`, `gisweb…`, `maps…` | none answered (connection failure) |
| Lewis County | `gis.lewiscountywa.gov/arcgis`, `/server`, `maps.lewiscountywa.gov/arcgis` | HTTP 404; no county-owned permit or project layer found in arcgis.com search |
| Cowlitz County | `gis.cowlitzwa.gov/arcgis` | HTTP 404; Cowlitz-Wahkiakum COG org has comp plan and RTP only |
| Grays Harbor, Pacific, Wahkiakum, Klickitat | guessed server roots and arcgis.com searches | none answered or only parcels, flood, or hydrography from other agencies |
| Skamania County | `skamaniacogis` org: shoreline designations, parcel search; `services3.arcgis.com/uKh72TYBlxpm42Cm` (99 services) | `Parcel_Cloudpermit`, `Road_CL_*_Cloudpermit` are Cloudpermit (vendor) parcel/road bases, no permit records |
| Kelso, Longview, Oak Harbor | Kelso org (7 layers), Longview hub DCAT (63 datasets), Oak Harbor hub DCAT (40 datasets) | zoning, land use, utility and street inventories only |
| Anacortes, Burlington, Lynden, Centralia, Chehalis, Aberdeen, Port Townsend (permits), Washougal (permits) | arcgis.com searches and root guesses | no first-party development layer found |
| Whatcom COG, QUADCO (Grays Harbor) | arcgis.com searches | no TIP layer |

### Utilities, ports, districts
| Agency | Result |
|---|---|
| Clark Public Utilities, Grays Harbor PUD, Mason PUD 3, Clallam PUD, Jefferson PUD, Port of Anacortes, Port of Port Angeles, Port of Port Townsend, Port of Skagit | home page answered 200; only WordPress news RSS (`/feed/`) and narrative project pages; no structured dates or locations |
| Cowlitz PUD | `/about/projects/` returned a "Please wait while your request is being verified" bot challenge; not worked around |
| Skagit PUD | HTTP 403 on the home page |
| Port of Vancouver USA, Port of Bellingham | project pages are narrative web pages; no feed |
| Clark Regional Wastewater District, Longview Port, Clark/Cowlitz/Lewis school districts | no public feed found (7 KB static page / not found in arcgis.com search) |
| Mason, Clallam, Jefferson, Skagit, Island, Whatcom transit agencies | GTFS-style route layers only; no capital project layer found |

## Open follow-ups for the founder (no action taken)
- Terms for Camas, Clark County and Whatcom are unstated; wiring any of them needs a license statement on file. Reaching out was not permitted in this task.
- City of Vancouver terms bar commercial and redistribution use; its capital project and permit layers are the largest unserved data in scope.
- Decide the stage mapping for Clark DevelopmentInspections statuses "Provisional Acceptance" and "Warranty".
