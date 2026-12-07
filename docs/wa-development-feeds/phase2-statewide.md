# WA Phase 2: statewide sources (2026-12-07)

Research only. UA `HomeSignalResearch/1.0 (public-data survey)`, ~1 req/s, no parallel calls to one host. Registry checked first: `wa-ecology-sepa-register` and the three WSDOT delivery-plan slices are already wired. No Washington water-rights, well, DNR, RCO, Commerce, OSPI or DOH entry exists in `jurisdiction-registry.json`, `retired-sources.json` or `lib/generated/county-sources.json` (grep, 2026-12-07).

Personal names: for every source below I listed the field names and excluded person/contact fields from any proposed mapping. Per-source notes say which.

## Summary table

| # | Jurisdiction / agency | URL (requested OK) | Format + geometry | Fields (id, status, address/type/desc, dates, ZIP/coords) | Newest date + cadence | Access | Quoted terms (+URL) | (a) commercial | (b) redistribution | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Ecology SEPA Register | https://data.wa.gov/resource/mmcb-z6jf.json | Socrata JSON/CSV, point (lat/lng on 2,702 of 5,195 last-365d rows) | sepanumber, proposalname, proposaltypename, proposaldescription, documenttypecode, documentsubtypecode, leadagencyname, leadagencyissuedate, commentsduedate, publisheddate, siteline1address, sitecityname, sitezipcode, siteparcelnumber, sitelatitudedecimal, sitelongitudedecimal, countyname | publisheddate 2026-12-04; daily | open, no key | `license: null`, attribution "Washington State Department of Ecology" (https://data.wa.gov/api/views/mmcb-z6jf.json); notes "Data Disclaimer - http://www.ecology.wa.gov/copyright.html" | UNKNOWN (see conflict note) | UNKNOWN | ALREADY-IN-REGISTRY (`wa-ecology-sepa-register`); new-field notes below |
| 2 | Ecology Construction Stormwater / NPDES permits (PARIS) | https://apps.ecology.wa.gov/paris/ | Web app, search only | permit lookup UI | n/a | public UI, no bulk, no API found | robots.txt: `Disallow: /paris/DownloadDocument.aspx`, `Disallow: /paris/NotificationService.asmx/GetNotification` | n/a | n/a | NO USABLE PUBLIC FEED (portal-search only) |
| 3 | Ecology Section 401 / shoreline / industrial stormwater / WQ funding lists | data.wa.gov catalog search "401", "shoreline", "construction stormwater", "wetland", "water quality permit", "stormwater permit" | none | none | n/a | n/a | only hit: `d958-q2ci` Municipal Stormwater Permit Outfall Data (2007-2012 sampling results, not projects) | n/a | n/a | NO USABLE PUBLIC FEED |
| 4 | Ecology Water Rights Tracking System (WRTS) table | https://services.arcgis.com/6lCKYNJLvwTXqrmp/arcgis/rest/services/WR/FeatureServer/10 | ArcGIS table, no geometry | WR_Doc_ID, WaRecPrimaryNumber, PriorityDate, WaRecPhaseTypeCode, WaRecPhaseStageTypeCode, WaRecProcessStatusTypeCode, PurposeOfUseTypeCodes, PersonLastOrOrganizationNM, PersonFirstNM | PriorityDate max 2026-11-24; EditDate 2026-12-07; ~279,135 rows | open | "Neither the State of Washington, nor any agency, officer, or employee of the State of Washington warrants the accuracy, reliability or timeliness of any information published by this system..." (https://www.arcgis.com/sharing/rest/content/items/030ac6320d064fc89e0ef60bc1b404a1?f=json) | UNKNOWN | UNKNOWN | READY-NOT-WIRED (needs join to points via layer 7 relate; see section) |
| 5 | Ecology well reports (WR service layer 9) | https://services.arcgis.com/6lCKYNJLvwTXqrmp/arcgis/rest/services/WR/FeatureServer/9 | ArcGIS point | WellTagNr, ProjectName, NOINumber, WellProjectType, WellSubType, WellAddress, CountyName, WellReportReceivedDate, WorkCompletionDate, LatitudeDecimalQuantity, LongitudeDecimalQuantity, OwnerName, ParcelNumber | received 2026-12-06; daily; 1,198,973 rows | open | same item terms as row 4 (item 030ac6...) | UNKNOWN | UNKNOWN | READY-NOT-WIRED (proxy only; OwnerName excluded) |
| 6 | DNR Forest Practices Applications, harvest units | https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Practices/WADNR_PUBLIC_FP_FPA/MapServer/6 | ArcGIS polygon, 69,421 rows | FP_ID, TIMHARV_FP_TY_LABEL_NM, RECEIVED_DT, DECISION_DUE_DT, EFFECTIVE_DT, EXPIRATION_DT, DECISION, CLASSIFICATION, FP_JURISDICT_NM, REGION_NM, CUTTING_OR_REMOVING_TIMBER_FLG | RECEIVED_DT max 2026-12-03; daily | open | CONFLICT, see section: sibling Hub item says redistribution "is expressly forbidden" | UNKNOWN | NO (on item bcfa784a...) | REJECT (conflicting terms; redistribution barred on one item) |
| 7 | DNR Hydraulic Projects (FP) | https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Practices/WADNR_PUBLIC_FP_FPA/MapServer/0 | ArcGIS point, 19,209 rows | FP_ID, HP_ACT_TY_LABEL_NM, HP_STRUCT_TY_NM, HP_WTRTYP_NM, DECISION, FPA_RECEIVED_DT, EXPIRATION_DT, FP_JURISDICT_NM, GIS_LATITUDE_DD/LONGITUDE_DD | FPA_RECEIVED_DT max 2026-11-25 | open | no license text on the layer; same FPA family as row 6 | UNKNOWN | UNKNOWN | READY-NOT-WIRED (but same family as row 6, so hold with it) |
| 8 | DNR Timber sale auctions | https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Mgmt/WADNR_PUBLIC_Product_Sales/MapServer/5 | ArcGIS polygon, 27 rows | COUNTY, REGION, AGREEMENT, SALENAME, MBF, APPRAISEDVALUE, AUCTIONDATE, SALEPACKET | auctions 2026-12-18, 2027-01-27 | open | field DISCLAIMER = http://dnr.wa.gov/sites/default/files/2025-08/psl_ts_viewing_tool_disclaimer.pdf (not fetched) | UNKNOWN | UNKNOWN | READY-NOT-WIRED (proxy; 27 rows) |
| 9 | DNR Active Sales (layer 6) | same service, layer 6 | polygon, 18 rows | TS_NM, TS_EST_START_FY | fiscal year only | open | n/a | n/a | n/a | DATE-FAIL (fiscal-year-only) |
| 10 | DNR Mines and Minerals / IAML | https://gis.dnr.wa.gov/site1/rest/services/Public_Geology/Mines_and_Minerals/MapServer | ArcGIS, geologic reference | layers: Coal, Inactive and Abandoned Mines, Mining Districts | n/a | open | n/a | n/a | n/a | REJECT (historic/abandoned reference, not permits; no surface mine permit layer found in site1/site2/site3 folder lists) |
| 11 | RCO Salmon Recovery Portal projects | https://gismanager.rco.wa.gov/arcgis/rest/services/Public_SRP_Primary_Worksites/MapServer/0 | ArcGIS point | SRPProjectID, ProjectName, ProjectDescription, ProjectType, ProjectStatus, ProjectStartDate, ProjectEndDate, LeadEntityName, ProjectFundedAmt, SRPProjectPublicURL | ACTIVE max start 2026-10-16; daily-ish | open | "WA OCIO Category 1 Data: Public Information." (https://www.arcgis.com/sharing/rest/content/items/0304b6f0a26649a483288d38a57215a2?f=json) | UNKNOWN | UNKNOWN | READY-NOT-WIRED (date quality caveat) |
| 12 | WSDOT Public Transportation Grants | https://data.wsdot.wa.gov/arcgis/rest/services/Shared/TransitData/FeatureServer/4 | ArcGIS point | AgreementNo, Grantee, ProjectTitle, ProjectType, TotalFundingAmount, GrantProgram, ProjectStart, ProjectEnd, Counties | start dates are biennium starts (2025-07-01, 2025-10-01) | open | "For Planning use only..." | UNKNOWN | UNKNOWN | LOCATION-FAIL + DATE-FAIL (points "do not reflect the geographic extent"; Counties field only; period-start dates) |
| 13 | L&I Public Works Intent Project Details | https://data.wa.gov/resource/t9je-9qwa.json | Socrata, no geometry | intent_id, project_id, agencyname, contractname, projectlocation (address+ZIP on 992,130 of 1,342,763), city, bid_due_date, cntrct_award_dt, expected_start_dt | refreshed daily | open | `license: null`, attribution "L&I" (https://data.wa.gov/api/views/t9je-9qwa.json) | UNKNOWN | UNKNOWN | READY-NOT-WIRED (geocoding needed; personal fields; mostly small jobs) |
| 14 | L&I Public Works Project Details | https://data.wa.gov/resource/qp8s-a5uf.json | Socrata, no geometry | project_id, awarding_agency_name, project_name, award_date, date_work_completed, contract_total_amt | award_date max 2026-12-06; 362,315 rows | open | `license: null`, attribution "L&I" | UNKNOWN | UNKNOWN | LOCATION-FAIL (no address, city or coordinates; join to row 13 by project_id is possible) |
| 15 | Commerce Public Works Board awards / capital budget lists | web search only (commerce.wa.gov press releases, PDFs) | PDF / web | n/a | n/a | not requested directly | n/a | n/a | n/a | NO USABLE PUBLIC FEED (PDF lists as found by web search; not verified by direct request) |
| 16 | OSPI school construction (SCAP) | web search only (ospi.k12.wa.us "School Facilities Construction Projects Funding") | web page / PDF | n/a | n/a | www.k12.wa.us robots.txt answered 403 to my request; page not requested | n/a | n/a | n/a | NO USABLE PUBLIC FEED (not verified directly) |
| 17 | RCO grants (PRISM) | https://data.wa.gov/resource/knvg-qm85.json | Socrata, no geometry | jurisdiction, project, budget, start, end | frozen 2018-03-21 | open | `license: null` | UNKNOWN | UNKNOWN | DATE-FAIL / LOCATION-FAIL (2018 snapshot, no location) |
| 18 | DOH drinking water SRF lists; WA State Parks capital projects | data.wa.gov catalog search "drinking water", "state revolving fund", "state parks", "capital projects" | none | none | n/a | n/a | none found | n/a | n/a | NO USABLE PUBLIC FEED |

## 1. Ecology SEPA Register (ALREADY-IN-REGISTRY `wa-ecology-sepa-register`)

Fields the registry does not map that are populated (last 365 days, 5,195 rows, count query 2026-12-07):

| field | rows populated | use |
|---|---|---|
| sitelatitudedecimal | 2,702 | already mapped |
| siteparcelnumber | 3,227 | candidate: parcel number for a later parcel join |
| commentsduedate | 3,916 | candidate: real comment-period end; could carry a "Comment period closes" line |
| leadagencyissuedate | 5,195 | candidate: the lead agency's own issue date; max 2026-12-11 (future-dated). Possibly a better "filed/issued" date than publisheddate; check against the registry's `file_date_kind: filed` before switching |
| countyname | all | candidate for county coverage gating |

`documenttypecode` last 365 days: DNS 2,187; ODNS/NOA 1,126; ODNS 656; MDNS 396; CONSULT 281; ODNS-M 199; ODNS/NOA-M 118; EIS 85; DNS/ADOPT 47; NAT 32; DS/ADOPT 30; NEPA 20; DS/SCOPING 14; MDNS/ADOPT 3; CANADA 1. The registry has no stage rule by determination type (it uses `status_const: proposed`). A DNS/MDNS is a determination, not an approval; leave as is. An EIS and DS/SCOPING are earlier-stage notices.

Personal fields present and still unmapped, as the registry already does: leadagencycontactname, leadagencycontactemail, leadagencycontactphonenumber, applicantname, applicantcontactinfo. Checked: none is proposed.

**Terms conflict worth a founder look.** The dataset's license field is empty and its metadata notes say `Data Disclaimer - http://www.ecology.wa.gov/copyright.html` (https://data.wa.gov/api/views/mmcb-z6jf.json). That URL returned 404; the live page is https://ecology.wa.gov/copyright.html (200). It says:
- "Unless otherwise identified, all content is the copyrighted property of Washington State Department of Ecology. Commercial or political use of this material is prohibited."
- "Commercial and political use of any Ecology Material are specifically prohibited. This restriction includes any commercial publication of material..."
- "Use of data from Ecology's web sites — provided the Washington State Department of Ecology is credited as the data provider and a link is provided to the Ecology data source web page."

The page both prohibits commercial use of "material" and permits data use with credit and a link. I cannot resolve which governs the SEPA dataset. Recorded as UNKNOWN for (a) and (b). The existing wiring already credits Ecology; the founder may want to decide if a link-back to the dataset page is also needed.

## 2. KEEP / READY-NOT-WIRED detail

### Water Rights Tracking System + device points (row 4) READY-NOT-WIRED
- Joins: table `WaterRights_TrackingSystem` (layer 10, WR_Doc_ID) to `WaterRights_Relate` (layer 7: WR_Doc_ID, D_Point_ID) to `WaterRightsDevicePoints` (layer 5, point geometry). Layer 5's own fields are only D_Point_ID, type and update dates, so status and dates live on layer 10 and location on layer 5.
- Newest records: PriorityDate max 2026-11-24; records with PriorityDate on or after 2025-12-01 (stats query): NewApp/AppAccepted 47, NewApp/AppReceived 5, ChangeApplication/AppAccepted 64, ChangeApplication/AppReceived 16, MitigatedPermit/Pending 4, plus ROE/donation records. Total about 300 genuinely pending applications in a year, statewide.
- Stage rule (source's own words): `WaRecPhaseStageTypeCode` AppReceived / AppAccepted (phase NewApp, ChangeApplication) -> Proposed. Phase Permit, Certificate with Stage Final and `WaRecProcessStatusTypeCode` Active -> Approved. Rejected, Withdrawn, Expired -> exclude.
- Type: new label **Water rights filing** (matches the Utah/Idaho/Nevada layer `water_rights_filings`, section 7.12j in CLAUDE.md). Not a pin on the building-permit plane. It is a candidate for the existing `water_rights_sources` mechanism, not the connector path.
- Date: PriorityDate (the application priority date). It is a real filing date.
- Personal names found and excluded: PersonLastOrOrganizationNM, PersonFirstNM (applicant or party; many are individuals). Never map either.
- Not verified: how many of the 300 pending applications have a device point on layer 5, and the point quality (layer 5 has `Position_With_CD`). Not checked in this pass.
- Draft attribution line: `"Washington State Department of Ecology, Water Resources Program (Water Rights Tracking System)"`.

### Well reports (row 5) READY-NOT-WIRED, proxy only
- Newest WellReportReceivedDate 2026-12-06; 1,198,973 rows; WorkCompletionDate max in the data is a bad future value (epoch 102539606400000), so filter dates.
- Fields give real dates (received, completion), address with ZIP in `WellAddress`, and lat/lng. Types: WellProjectType e.g. Water, Decommissioning; WellSubType e.g. "Water (Cased)".
- Proxy label: **Well drilled / decommissioned**. Must not feed the Residential gate or the Commercial evidence rule and must not be pins on top of building-permit feeds. A well record is a drilling event, not a permit or approval.
- Personal fields found and excluded: OwnerName, DrillerLicenseNumber (business licence, still excluded), WellAddress is an owner's home address for domestic wells. **Flag for founder: a domestic well address is a private residence; even without a name, publishing 1.2M residential addresses is a privacy decision.** Do not wire without that decision.
- Draft attribution line: `"Washington State Department of Ecology (Well Reports)"`.

### RCO Salmon Recovery Portal projects (row 11) READY-NOT-WIRED
- Counts by ProjectStatus (stats query): COMPLETED 7,767; DORMANT 1,712; PLANNED 1,639; ACTIVE 998; PROPOSED 406; ALTERNATE 233; APPROVED 71.
- Max ProjectStartDate by status: ACTIVE 2026-10-16, COMPLETED 2026-10-01, APPROVED 2027-07-01, PROPOSED 2029-01-12, PLANNED 2031-09-01. Many start dates fall on the first of a month in future years; **planned and proposed dates are estimates, not real actions**. Use only ACTIVE and COMPLETED with a past start date, or reject.
- Stage rule (source's own words): ACTIVE -> Approved? There is no "under construction" word; ACTIVE is mapped to Approved only because the layer does not say operating. COMPLETED -> Operating. PLANNED, PROPOSED -> Proposed. APPROVED -> Approved. This needs a founder decision.
- Type: new label **Habitat restoration**. Proxy: do not feed Residential or Commercial.
- Personal fields: GrantManagerName, PartnerName, PrimarySponsorName, SecondarySponsorName are names or organisations. Excluded; map only LeadEntityName after checking it is an organisation.
- Draft attribution line: `"Washington State Recreation and Conservation Office (Salmon Recovery Portal)"`.

### DNR timber sale auctions (row 8) READY-NOT-WIRED
- 27 current auctions with AUCTIONDATE (a real scheduled date), county, polygon, volume (MBF) and appraised value. Stage: AUCTIONDATE in the future -> Proposed. Type: new label **Timber harvest (state land)**. Proxy. Small and episodic.
- Terms: the layer field carries a link to a disclaimer PDF that I did not fetch, so license is UNKNOWN.
- Draft attribution line: `"Washington State Department of Natural Resources (Timber Sales)"`.

### L&I Public Works Intent Project Details (row 13) READY-NOT-WIRED, low value
- Real dates: bid_due_date, cntrct_award_dt, expected_start_dt (but max expected_start_dt in the data is year 9434, a data-entry error; filter). Address with ZIP in `projectlocation` on 74% of rows; no coordinates, so geocoding is required.
- Content is public-works contracts of every size, including "Replace Card Reader Power Supply" and flooring repairs. Most are routine work. Would need a size or type filter that the dataset does not offer (contract amount only).
- Personal fields present and excluded: agencycontact, agencyphone, prime_phone_number, email, phone, companyaddress1/2, and every contractor field. These are in the same rows as the project fields, so any wiring must use `$select`.
- Type: **Civic & public** for the awarding agency's own facilities, or new label **Public works contract**. Proxy of award, not an approval.

## 3. REJECT detail and exact words

### DNR Forest Practices Applications (rows 6, 7)
Same service, two ArcGIS items, two different license texts:
- Item `bcfa784ad322426e89d8e64cb0f47d5d` ("Forest Practices Applications", layer 6): "Reproduction or redistribution of copyrighted digital data sets or products derived from outside of licensees' organization or entity is expressly forbidden. The only exception is redistribution to consultants working for the licensee, and then only for purposes, related to work for the licensee. ... None of these data shall be electronically duplicated on magnetic or optical media for use by others, in whole or part, without permission of the appropriate custodial division of the Washington State Department of Natural Resources." (https://www.arcgis.com/sharing/rest/content/items/bcfa784ad322426e89d8e64cb0f47d5d?f=json)
- Item `cb0522525e86444496452496896f6c0d` ("FPA - All Harvest by Classification", same layer 6): "The Washington State Department of Natural Resources (DNR) provides these geographic data "as is."..." (disclaimer only; no redistribution clause) (https://www.arcgis.com/sharing/rest/content/items/cb0522525e86444496452496896f6c0d?f=json)
- Item `9f96c5e189c14f4aa48085559e3d8457` (Active Harvest, layer 4): `licenseInfo` None.

Because one item for the same data expressly forbids redistribution outside the licensee, a public derived CSV is NO on the stricter reading. Verdict: REJECT until DNR or the founder rules. If the founder accepts the disclaimer-only item, the data is strong: harvest polygons with RECEIVED_DT current to 2026-12-03, 132 "Accepted - Under Review" and 13,249 "Approved" among 69,421 rows. Stage rule would be: "Accepted - Under Review" -> Proposed; "Approved" with EFFECTIVE_DT <= today <= EXPIRATION_DT -> Approved; Expired, Closed -> exclude. Proxy; type label **Timber harvest**. The hydraulic projects layer (row 7, culverts and bridges in forest roads, point geometry, 19,209 rows) would take label **Stream crossing / culvert**; same terms issue. Personal names: no name fields found in either layer's field lists (FP_ID, jurisdiction and region only). Applicant fields (APPLICANT_ACT_ID) are an activity id.

### WSDOT Public Transportation Grants (row 12)
"This dataset provides information on projects funded by WSDOT's Public Transportation Division grant programs for the most recent biennium. Awarded projects are represented as points for planning purposes only and do not reflect the geographic extent of specific transit and public transportation investments." Dates are 2025-07-01 / 2025-10-01 biennium starts. Fails location and date.

### Ecology PARIS (row 2) and Ecology permit lists
PARIS is a search application ("Look up a permit: Enter Permit Number, Permit Type, Permit or Facility Name, Address, City, County, ZIP, or Region"), with a "Recently Permitted Facilities" and "Application Status" screen, but I found no bulk download, API or open dataset. data.wa.gov searches returned no construction stormwater, 401, shoreline or wetland dataset. A web search found no bulk export either (it suggested asking Ecology, which the brief forbids). NO USABLE PUBLIC FEED. Note for later: Ecology's page says the 2026 Construction Stormwater General Permit covers more than 2,500 sites statewide.

### DNR Mines and Minerals (row 10)
Layers are geologic reference (Coal, Inactive and Abandoned Mines Lands, Mining Districts, Radon, Asbestos). I found no active surface mine permit layer in the folder lists of gis.dnr.wa.gov site1, site2 and site3, nor in the geo.wa.gov or DNR Hub catalogs (keyword "mine", "mining", "surface"). REJECT as development.

### RCO master expenditure table (row 17)
Dataset `knvg-qm85` "Master Expenditure Tracking Table 3-21-2018", last updated 2018. Fields have project, start and end dates, no location. DATE-FAIL and LOCATION-FAIL.

### L&I Public Works Project Details (row 14)
Real award dates, no location field (project_id links to row 13). LOCATION-FAIL on its own.

### Commerce, OSPI, DOH, State Parks (rows 15, 16, 18)
- Commerce Public Works Board: web search returned press releases and PDF award lists only; no dataset found. I did not request those pages, so the finding is "no data.wa.gov dataset and no machine-readable list found by search", not a verified absence.
- OSPI: OSPI's SCAP project funding page and budget PDFs surfaced by search; no data portal dataset. https://www.k12.wa.us/robots.txt answered 403 to my request, so I did not probe further.
- DOH drinking water SRF and State Parks capital: nothing on data.wa.gov, and the geo.wa.gov catalog holds State Parks mobile maps and a facility inventory (no award or approval dates).
- WSDOT Project Delivery Plan: already wired (three slices in the registry); not re-probed.

## 4. Counts

| Verdict | Count | Rows |
|---|---|---|
| KEEP | 0 | none (every candidate has UNKNOWN or conflicting terms) |
| READY-NOT-WIRED | 6 | 4 water rights, 5 well reports, 7 hydraulic projects (held with 6), 8 timber auctions, 11 RCO salmon projects, 13 L&I intent |
| REJECT | 3 | 6 FPA harvest units (terms conflict), 10 DNR mines, 12 WSDOT grants |
| ALREADY-IN-REGISTRY | 1 | 1 SEPA |
| DATE-FAIL / LOCATION-FAIL | 4 | 9, 14, 17, 12 (also listed above) |
| NO USABLE PUBLIC FEED | 5 | 2, 3, 15, 16, 18 |

## 5. Gaps not verified in this pass
- No probe of Ecology Toxics Cleanup sites, the "Ecology Facilities and Sites" layer (`services.arcgis.com/6lCKYNJLvwTXqrmp/arcgis/rest/services/ECY/FeatureServer/0`, published 2025-08-22), or Ecology 401 certifications beyond the catalog search.
- No fetch of the DNR timber sale disclaimer PDF.
- Water-right device point coverage for pending applications not measured.
