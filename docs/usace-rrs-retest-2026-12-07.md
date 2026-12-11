# USACE Regulatory Request System (RRS) re-test (2026-12-07)

Verdict: **NO_USABLE_PUBLIC_FEED** for Colorado project notices. Nothing was built. Plain user agent
`Mozilla/5.0 (compatible; HomeSignalResearch/1.0)`; no login, key, form or registration.

## (i) Bulk or API route

| URL | HTTP | Finding |
|---|---|---|
| `POST https://rrs.usace.army.mil/api/publicnotice/getPublicNotices` body `{"states":["CO"],"pageNumber":1}` | 200 | the app's own anonymous endpoint; JSON `data.publicNotices[]` and `totalFilteredCount`; fields publicNoticeID, daNumber, projectName, description, actionType, startDate, commentsEndDate, latitude, longitude, county, zipCode, district, state[] |
| same endpoint, no state filter, pages 1 to 3 | 200 | page 4 failed with connection reset (not retried, no evasion) |
| `https://services7.arcgis.com/n1YM8pTrFmm7L4hs/ArcGIS/rest/services?f=json` (USACE ArcGIS org) | 200 | 205 services; the regulatory ones are `usace_regulatory_boundary` (district boundaries), `coe_wetland_regions/subregions` (delineation regions), `CESAM_REG` (Mobile District). No permit-decision or public-notice layer |
| `https://services7.arcgis.com/.../usace_regulatory_boundary/FeatureServer/0?f=json` | 200 | district polygons with address and phone only |
| USACE DCAT (`usace_dcat.json`, 283 datasets, read earlier) | n/a | no Section 404/10 permit or notice dataset |
| earlier probe of the ORM public portal | n/a | search UI only; no feed |

Colorado result from RRS (`states:["CO"]`): **10 notices**, all generic multi-state announcements, none project-specific:
13235657, 13243170, 13243695, 13244273, 13244617, 13244905 (NWO-2026-00009-SPN, 2026 Nationwide Permits regional conditions, start
2026-02-27 to 2026-03-10, states CO,IA,MO,MT,ND,NE,SD,WY); 13526479 and 13526480 (Omaha, Colorado Regional General Permit 5 and 96,
start 2026-10-01); 13543098 and 13543099 (SPA-2026-00009, Albuquerque, "Corps permitting procedures for emergency response and repair",
start 2026-10-02, states AZ,CO,NM,TX,UT). Every one has `county` and `zipCode` null and latitude/longitude equal to the district
office placeholder (Omaha 41.26116,-95.9378; Albuquerque 35.15196,-106.5953). Newest start 2026-10-02. The endpoint lists only open
notices (no history). Same result as the 2026-12-07 first probe.

## (ii) Colorado district pages

Search surfaced `https://www.nwo.usace.army.mil/Missions/Regulatory-Program/Colorado/`, `https://www.nwd.usace.army.mil/missions/regulatory/colorado/`
and an Albuquerque District PDF; a plain request to each returned **HTTP 403** (not evaded), so their notice lists are "not fetched". Search
snippets (not fetched evidence) say the Omaha page lists the Perkins County Canal notice (NWO-2023-00518, Nebraska project, comments closed
2026-04-06) and the Colorado RGPs. Nothing found is a machine-readable Colorado project notice list.

## Terms

`https://www.usace.army.mil/Link-Disclaimer/` and `/Privacy-and-Security/` returned HTTP 403; terms **UNKNOWN** by plain request.
Commercial reuse: UNKNOWN. This did not decide the verdict.

## Verdict and mapping

NO_USABLE_PUBLIC_FEED: the RRS endpoint is real and machine-readable with real dates, but Colorado currently has zero project-specific
notices, coordinates are a district placeholder, and the list holds open notices only. A Section 404/10 decision dataset does not exist
in the public ArcGIS org. No registry entry was written (`use_type` "Wetlands & waters" stays unwired). Re-test when RRS lists a
Colorado notice with a county or ZIP and its own coordinates.
