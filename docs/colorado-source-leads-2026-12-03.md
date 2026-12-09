# Colorado source leads: every probe, its result and its reason (2026-12-03)

Rule applied to every lead: add a source to the registry only if it has a real date, a type or description, a location, and public no-cost access
with no restrictive published terms. No approximated dates (Toledo ruling, `docs/maps-go-live-governance.md`). A source needing payment, a login or a token is skipped.
All probes were live reads of the publisher's own public endpoints.

## Added (4, none deployed)
| Source | Layer | Rows | Date field |
|---|---|---|---|
| Centennial permits | `maps.centennialco.gov/arcgis/rest/services/Active_Development_Permits/FeatureServer/0` | 212 in window | APPLICATION_DATE |
| Centennial plans | `.../ActiveDevelopment_Plans/FeatureServer/0` | 80 | APPLY_DATE |
| Jefferson County P&Z | `gisportal.jeffco.us/server2/rest/services/PZ_Dashboard_Permits_V7/MapServer/8` | 607 | INDATE |
| Timnath Development Applications | `services8.arcgis.com/3YIR96vhqaHuYDYU/.../Development_Applications_Status_Public/FeatureServer/0` | 25 | AppDate |

## Rejected, with reason
| Lead | What was probed | Reason |
|---|---|---|
| Larimer County monthly permit reports (Issued, Applied, Certificate of Occupancy PDFs) | `larimer.gov/building/activity-reports`; terms read at `larimer.gov/bocc/legal` on 2026-12-04 | Terms forbid it: Larimer County's legal page says "Re-use, reproduction, or distribution for commercial purposes is prohibited" for materials on the site, and requires a copyright notice on any reproduction. The PDFs parsed cleanly (ISO dates, addresses with ZIP, permit types), but HomeSignal is a commercial service, so the three registry entries, the `pdf_reports` input to the csv connector and its test were removed. They remain in git history (commit `e6b373f8`) if the county ever grants written permission. Runbook if that happens: the parser reads fixed PDF text layout, so a layout change breaks it silently; if row counts drop, re-run `unpdf` text extraction on the newest file and compare the `Permit #:` block count with the rows emitted (the test `larimer-pdf-reports` checked 5,033 of 5,106 blocks). |
| El Paso EDARP | `epcdevplanreview.com/Public` | Same system class as PPRBD: per-lookup form, not bulk; no submittal or hearing date confirmed on detail pages. Not used. |
| Colorado Springs Development Tracker and LDRS | Development Tracker layer, LDRS | No submittal-date field; a year inside an id is not a date. |
| Boulder County hub active-permits layer, CivicData "Building Permits 2020 and After" | compared with `boulder-county-accela-applications` | Add no new ZIPs beyond the wired Accela source and the city permits already in. |
| Weld County Permit Data (`weld.gov` County Data, `gishub.weldgov.com`) | bulk permit table | No bulk dated permit table; only the oil and gas assessments were usable (added above). |
| PPRBD (El Paso County, Colorado Springs, Fountain, Manitou Springs, Monument, Calhan, Woodland Park) | `account.pprbd.org/PublicAccess/PlanList.aspx`, `maps.pprbd.org/permits`, `www.pprbd.org/Information/Subscriptions`, `/Information/Reports` | The anonymous plan list is a per-lookup ASP.NET form (1,222 open plans, with submit and approve dates, address, ZIP, description). The department states that its tab-delimited bulk reports are "available by Subscription only" (Premium web account, $19.95/mo). The page carries no bulk-use permission and no disclaimer, `account.pprbd.org` and `maps.pprbd.org` serve no robots.txt, and `www.pprbd.org/robots.txt` disallows `/Search/`. Reading it in bulk would be a new form-scraping connector and would route around the paid product, so it is skipped. The maps app is an Experience Builder shell with no public service URL. |
| PPACG Planned Developments, PPACG Residential New Home Construction | `services1.arcgis.com/0plDVQODvYjBRQXP` | 231 polygons and 50,787 points. Only integer years (`YrConstPrm`, `Year`) and no date field: same class as Toledo `Program_Year`. |
| Johnstown Development Projects | `services5.arcgis.com/dLSpoSuiU8QkkRAK/.../DevelopmentProject/FeatureServer/0` | 46 rows, last edited 2022-10-03. `HearingDate` is set on 6 of 46 (2020-2021). Stale and 87% undated. Johnstown's own server (`gis.johnstownco.gov/server`) answers HTTP 499 token required, so it is skipped. |
| Westminster CO Current Developments | `maps.cityofwestminster.us/server/rest/services/Planning/CurrentDevelopments/MapServer/0` | 78 rows, the only date (`CPRMEETINGDATE`) is set on 12 of 78. ODP and PDP are plan-boundary archives. The Hub dataset "Development View" (`services6.arcgis.com/MPuUSjgAjbTzKyTJ`) is Westminster, California (Beach Blvd, Brookhurst): a cross-city lookalike, not used. |
| Arvada Development Map | `services1.arcgis.com/eQyVgDz2cjhzbzN7/.../Arvada_Development_Map_(Public)/FeatureServer/0` | 122 rows, no date field (project number carries a year only). The per-project links go to eTRAKiT, which is not scraped. |
| Louisville Planning2020 layers 3 and 4 | `gis.louisvilleco.gov/arcgis/rest/services/Planning/Planning2020/MapServer` | Layer 3: 20 rows, `ApproveDate` 2016-08-16..2023-01-10 on 14 of 20 (stale). Layer 4: 6 rows, no date. |
| Broomfield | `opendata.broomfield.org` (89 datasets) | No development-application or active-project layer exists. `EngineeringProjectAreas` is 3 engineer-assignment polygons. |
| Greeley TrakitProjects | `gis.greeleygov.com/arcgis_svr/rest/services/Data_Services/TrakitProjects/MapServer/0` (161 rows, `APPLIED`/`SUBMITTED` dates, status, address, coordinates) | Published terms. The city's GIS item licence says users "are not authorized by the City to combine this Data with other data with the intent or effect of representing a City business function such as, but not limited to, matters relating to land development, permitting". Showing permitting projects on a public map is that use, so it is skipped. |
| Greeley (other) | Data_Services, OpenData, Public, Hosted folders | No other development or permit layer. |
| Estes Park | ArcGIS Online search, Larimer County REST (`maps1.larimer.org`: Planning has only oil and gas wells, Estes Valley planning area, major subdivisions) | None found. |
| Lafayette | `maps.lafayetteco.gov/arcgis/rest/services/Hosted` | `GovBuilt_Applications_and_Licenses` has 0 rows, no date field, and an owner-name column. None found. |
| Berthoud | `Development_Activity_2_view` (48 rows) | Only completion and warranty dates, null on nearly every row. |
| Wellington, Milliken, Keenesburg, Lucerne, Wiggins | ArcGIS Online by name; Weld County REST | Wellington and Lucerne results were other places (New Zealand, California). Weld County `Planning_Cases_for_Development_Activity_Map_view` (89 rows) has no date field, only a case id with a 2-digit year. None found. |
| Mead | ArcGIS Online by name | Results were Mead, Nebraska. None found. |
| Ignacio | `gis.lpcgov.org/arcgis/rest/services/LPC_Planning_Projects/MapServer/0` (165 parcel rows) | No date field; project number carries a year only. |
| Windsor | `CIP_2026_Public` (26 rows) | `Year` is a text year only, and the layer is capital projects. |
| Fort Collins (Hub, Socrata) | `open-data-fcgov.hub.arcgis.com` (49 datasets), `Current_Development` (41 rows) | The old Socrata site moved to the Hub. `Current_Development` has no date field. `Building_Permits` is already wired and undated. |
| Socrata catalogs | `data.colorado.gov` and Colorado city domains | Statewide aggregates and Grand Junction (outside the scope list). No ZIP-level development source. |
| Erie, El Paso County Planning Project Points, Colorado Springs PlanDevTracker, Fort Collins Building_Permits | see `docs/source-registry.md` | No date field. A year inside an id is not a date. |
| Commercial aggregators (PermitStack, Builty, ContractorRecords) | not probed | Paid. |

## Cause code NS (scorecards)
**NS = no usable public source.** Public data may exist but is undated, restricted (published terms), token-gated, or not bulk-accessible. It is separate from A (a source may exist but is not wired yet). Applied to El Paso, La Plata, Morgan, Broomfield, Larimer (county permit reports restricted by terms) and the Greeley ZIPs.

## Removed on published terms (2026-12-04, terms review)
| Source | Terms found | Action |
|---|---|---|
| Loveland Current Development Activity (`mapserv.cityofloveland.org/.../CurrentDevelopmentActivity/MapServer/0`) | The service's own item info and metadata (`.../MapServer/info/iteminfo?f=pjson`, `.../info/metadata`), read 2026-12-04: "General depictions of the current development activity for the City of Loveland. Not for public use outside of the city." | Entry removed. Not for use outside the city. |
| Weld County oil and gas location assessments (`gishub.weldgov.com`, ArcGIS org `ewjSqmSyHJnkfBLL`) | Weld County's website disclaimer (read 2026-12-04): using or modifying the site's information for personal or commercial purposes is prohibited. The GIS hub's own terms page was not separately read. | Entry removed on the county's stated terms. Reinstating needs the county's written permission. |

## Terms recorded for the sources kept (2026-12-04)
- Jefferson County P&Z permits: county disclaimer page read; all-rights-reserved copyright and an accuracy disclaimer; no ban on commercial use or redistribution; the layer states no licence. Recorded in the entry's `_receipts`.
- Centennial permits and plans: the Website Policies and Disclosures PDF (Administrative Directive 2018-CO-AD-01) was fetched by a plain request (HTTP 200) and read in full; no restriction on reuse or commercial use, an accuracy disclaimer only. Recorded in the entries' `_receipts`.
- Timnath: layer metadata states no use limit. `https://timnath.org/website-accessibility/` answered HTTP 406 to an automated request on 2026-12-04; terms UNKNOWN, no workaround attempted. Recorded in the entry's `_receipts`.
