# Colorado new-source audit and measured chip scorecard (2026-12-10 00:00Z)

Read-only measurement (source audit 2026-12-10 00:00Z; chip scorecard re-measured 2026-12-10 ~15:00Z against the same serving generation). Nothing in production was written. All 146 Colorado ZIP reports in `development_reports` were refreshed after the
get-address-report deploy of 2026-12-07 (oldest refresh 2026-12-07 19:02Z; one full ~53 h cycle). Serving Map 1 generation read:
`n5-national-2026-12-09` (cutoff 2026-12-09 00:41Z).

## Source audit (cache = `development_reports.sites`, rows = `app_projects`, both Colorado ZIPs)

| Source | Verdict | Cached sites / ZIPs | app_projects rows / ZIPs | Newest date | Notes |
|---|---|---|---|---|---|
| centennial-active-development-permits | PASS | 212 / 7 | 212 / 7 | 2026-12-03 | 0 sites without record link or point |
| centennial-active-development-plans | PASS | 124 / 9 | 124 / 9 | 2026-11-20 | |
| jefferson-county-co-planning-zoning-permits | PASS | 1,682 / 13 | 1,682 / 13 | 2026-12-08 | |
| timnath-development-applications | PASS | 74 / 4 | 74 / 4 | 2026-09-16 | newest date is the source's own newest |
| mhfd-projects | PASS | 561 / 75 | 550 / 73 at 00:00Z; equal after rebuild | 2026-12-01 | Gap of 11 closed after the next rebuild (rebuild lag) |
| denver-capital-projects | PASS | 1,583 / 25 | 1,531 / 24 | 2026-12-07 | Gap of 52 closed after the next rebuild (rebuild lag) |
| usfs-timber-harvest-co | PASS | 2 / 1 | 2 / 1 | 2026-04-01 | |
| usfs-hazardous-fuels-co | PASS | 73 / 13 | 73 / 13 | 2026-10-29 | |
| usfs-silviculture-tsi-co | NOT_FETCHED | 0 / 0 | 0 / 0 | n/a | Cause: no records in range. The layer has 139 Colorado polygons completed in the last 365 days (live count 2026-12-10); 0 lie within 5 mi (the entry's `spatial_zip_radius_mi`) of any of the 146 modeled ZIP centroids; nearest is 34.5 mi. Not a connector fault; reachable only when mountain ZIPs (Summit, Eagle, Alamosa and similar) are modeled. |
| colorado-dwr-well-permits | PASS | 73 / 52 | 70 / 49 | 2026-12-02 | Gap of 3 closed after the next rebuild (rebuild lag) |
| colorado-ecmc-approved-permits | PASS | 12 / 1 | 12 / 1 | 2026-03-18 | |
| colorado-ecmc-pending-permits | PASS (cache and app_projects) | 34 / 1 (ZIP 80543) | 0 / 0 at 00:00Z; 34 / 1 at 14:26Z | 2026-11-16 | ZIP 80543's report refreshed 2026-12-09 19:08Z, but its `app_community_meta` row was last materialized 18:31Z, before the refresh. Re-checked 2026-12-10 14:26Z: 80543 was rebuilt at 09:01Z; `app_projects` now holds 34 rows = 34 cached. Lag confirmed. The 34 are not yet in the serving Map 1 generation (cutoff 2026-12-09 00:41Z); they appear with the next generation. |
| colorado-cor4-construction-stormwater | PASS | 809 / 127 | 712 / 117 at 00:00Z; 12 short at 14:26Z | 2026-12-02 | Gap of 97 shrank to 12 after the rebuild; the 12 are NOT lag (see Rebuild lag below) |

Method: `development_reports.sites` grouped by `source_registry_id` for ZIPs `80*`/`81*` with `refreshed_at` after 2026-12-07 16:50Z;
`app_projects` grouped by `registry_id` (record_kind development). Cache-versus-rows gaps are reported, not explained away: the cause
(materialization lag against the report refresh) is inferred from timestamps for 80543 only.

## Measured chip scorecard: drawn and date-backed

Method: for each ZIP, the same three reads Map 1 makes (`app_zip_projects_markers` authoritative and stamped, `zip_mode_report_sites`,
`map1_dc_zip_members`) fetched with the public anon key, run through the shipped modules (`HS.zipChipSites`, `HS.resolveTrackerMarker`)
as the Tab 2 harness does. Serving generation `n5-national-2026-12-09`. The 10-chip standard is the 7 core Types plus Proposed, Approved
and Operating. Two numbers per county and ZIP:

* **Drawn:** a chip counts when at least one pin is drawn for it. Any pin counts, dated or not.
* **Date-backed:** a chip counts only when at least one of its pins has a real filing or issue date (`file_date`) populated on the row.

**colorado-springs-planning-applications has no filing date in the 809xx ZIPs** (0 of 4,120 rows carry `submitted_at`; its registry entry maps
no `file_date` column). Its pins count under "drawn" only. **fort-collins-building-permits is in the same state** (0 of 661 rows dated; its entry
maps no `file_date`), which I found while checking; it affects Larimer. The national data-centre listings (Compute Atlas 33 pins, OpenStreetMap
11 pins) also carry no filing date.

This run replaces the 00:04Z figures in the first draft (600 drawn; 595 on the 144 old ZIPs). Reports refreshed in between and the drawn total
moved by 5.

| | ZIPs | Estimate 2026-12-03 | Drawn | Date-backed |
|---|---|---|---|---|
| Same 144 ZIPs as the estimate | 144 | 407 | 591 (184 above) | 415 (8 above) |
| All 146 ZIPs (with 80033 and 80465) | 146 | n/a | 595 | 419 |

* **Gap to the 10-chip target (1,460):** drawn 865, date-backed 1,041. No ZIP reaches 10 of 10.
* **Drawn pins:** 9,816, of which 8,190 are date-backed.
* **Extra chips (outside the standard):** 50 ZIPs carry at least one drawn extra chip, all Water & drainage (MHFD). Energy, Forest and Wetlands: 0 pins.
* **80033 Wheat Ridge:** 1 drawn, 1 date-backed. **80465 Morrison:** 3 drawn, 3 date-backed.
* **Where the two numbers differ most:** El Paso 139 drawn vs 4 date-backed (Colorado Springs); Larimer 35 vs 12 (Fort Collins, 570 pins in 5 ZIPs, undated); Denver 104 vs 99.
* Files: `docs/colorado-zip-chip-scorecard-measured-2026-12-10.csv`, `docs/colorado-county-chip-rollup-measured-2026-12-10.csv`.

## El Paso: 139 drawn against an estimate of 9

* **Where the chips come from:** 1,012 of El Paso's 1,023 drawn pins (27 ZIPs) come from `colorado-springs-planning-applications`, an existing source (first rows created 2026-08-15). The 3 new-source pins (2 COR4, 1 DWR) are not the cause.
* **Not double counting:** chips are counted once per ZIP, and each pin is a distinct project key in the serving map.
* **Why the estimate was 9:** the 2026-12-03 scorecard counted a chip only when it was fresh-backed. It recorded 129 El Paso chips as cause E (every feeding source stale or failed). The drawn number applies no freshness or date test. 129 + 9 is within 1 of 139.
* **Real or artifact:** the pins are real and drawn, so Map 1 shows them. They are not date-backed: only 4 El Paso chips (3 pins) have a dated row. Read El Paso as "drawn, undated", not as new dated coverage.

## Rebuild lag (checked 2026-12-10 14:26Z)

Method: per ZIP, cached sites in `development_reports` against `app_projects` rows, with `app_community_meta.updated_at` (last rebuild) against the report's `refreshed_at`.

| Source | Gap at 00:00Z | Gap at 14:26Z | Verdict |
|---|---|---|---|
| mhfd-projects | 11 | 0 | rebuild lag |
| denver-capital-projects | 52 | 0 | rebuild lag |
| colorado-dwr-well-permits | 3 | 0 | rebuild lag |
| colorado-ecmc-pending-permits (ZIP 80543) | 34 | 0 | rebuild lag (rebuilt 09:01Z after the 19:08Z refresh) |
| colorado-cor4-construction-stormwater | 97 | 12 | 85 lag; 12 not lag |

The ECMC pending rows are not yet in the serving Map 1 generation (cutoff 2026-12-09 00:41Z); they appear with the next generation.

The 12 remaining COR4 gaps (ZIPs 80011, 80019, 80104, 80134, 80203, 80504 x2, 80525, 80906, 80908 x2, 80921) were rebuilt after their report refresh, so
they are not lag. Each is a row with no coordinates in the published COR4 file (its 18 `no_point` rows). The engine anchors such a record at the ZIP
centroid as an area record, and each of the 12 cached sites sits exactly on its ZIP's centroid. The materializer keeps no pin for an area record, by design.

## Seeded ZIPs: cached sites against app_projects rows

`development_reports.sites` holds three kinds of record; `app_projects` with `record_kind = 'development'` holds only the first.

| ZIP | Development points (cached = app_projects development) | EPA facilities (cached = app_projects facility) | Area records with no source id (government notices, meetings, planning notices) | Cached total |
|---|---|---|---|---|
| 80021 | 24 = 24 | 19 = 19 | 74 | 117 |
| 80026 | 40 = 40 | 0 | 32 | 72 |
| 80027 | 91 = 91 | 21 = 21 | 32 | 144 |
| 80310 | 15 = 15 | 5 = 5 | 32 | 52 |

The area records have scope `area` (29 civic notices and 3 planning notices in 80026) and no point. They are materialized, where they qualify, into
`app_changes` (16, 19, 19 and 19 rows), not `app_projects`. At the seed (2026-12-07 06:44Z, before the 16:50Z deploy) the totals were 83, 56, 112 and 72
cached against 11, 25, 81 and 41 development rows; the seed query counted only `record_kind = 'development'`, so the facility and area records were
never in that figure. Today every point record reconciles exactly. This is not a defect. I did not account for how `app_changes` selects from the area
records (its windows and cap), so the area-record difference (74 against 16, 32 against 19) is not explained row by row.

### How `app_changes` chooses from the area records (traced 2026-12-11)

Read from the live body of `public.app_refresh_zip` (the area-record statements; line numbers are positions in its source). Counts below were taken 2026-12-11 and differ from the 2026-12-10 table because the ZIPs refreshed in between (80021 now has 78 area records, not 74).

1. **Planning & zoning, at most 6.** From the cached area records whose `relevance` is `development` and whose `scope` is not `point`, with a record link. A record must be inside the notice window (`app_notice_in_window`), must not be superseded (`app_notice_superseded`), and the set is ordered newest notice date first, then `md5` of the record, then cut at `limit 6`. Its date is the record's `file_date` when it is a valid ISO date between 2000-01-01 and two years ahead, otherwise the notice date the database already knows, otherwise today.
2. **Government & civic from the cache, at most 6.** From the cached area records whose `relevance` is `civic`, with the same window, superseded and link tests and the same ordering, `limit 6`.
3. **Other Government & civic rows, added later in the same function.** Meetings (up to 8, soonest first) and government notices from `alerts` (up to 48; published within 365 days back and 730 days ahead; upcoming ones first). A later step deletes a row when another row in that ZIP already carries the same `source_ref`. Local news (up to 48, last 14 days) is a separate category.
4. Cached area records are first de-duplicated by `dev_sites_deduped`.

What that gives for the two ZIPs asked about (cache area records against `app_changes` rows):

| ZIP | Cached area records | Planning & zoning in `app_changes` | Government & civic in `app_changes` | Local News |
|---|---|---|---|---|
| 80021 | 78 (71 civic, 7 development) | 6 (7 available, capped at 6) | 12 | 0 |
| 80027 | 34 (31 civic, 3 development) | 2 (3 available; one is outside the window, superseded or a duplicate) | 7 | 8 |

* The big drop (71 civic records to at most 6) is the `limit 6` in step 2. The cap, not a filter, is why 80021 shows 12 civic rows against 71 cached: up to 6 from the cache plus rows from meetings and alerts.
* I did not split the 12 and 7 Government & civic rows between the cache, the meeting mirror and alerts, and I did not test which of 80027's three development area records was dropped, so the cache-versus-alerts split and the 3-to-2 step are inferred from the function text, not measured per row.
* This is the designed behavior, not a defect: `app_changes` is a short feed (at most 6 + 6 from the cache), while `development_reports.sites` keeps every area record the engine returned.
