# National audit: stored development records with no usable point (Session 45, 2026-12-11)

Read-only. Nothing was built, no data was changed, the polygon-filter flag stays off. Session 45.

## Answer in five lines

1. **51,010 of 2,956,427 stored development rows (1.73%) have no point** (`app_projects.lat` or `lng` null). They sit in **12 sources**. Little Rock alone is 49,821 (97.7%).
2. **Almost none of them have no point in the source.** The 6-ZIP comparison below and a national re-run of the stored clamp (`public.app_coord_outlier`) over the stored `development_reports.sites` show every one of the 51,010 rows **had coordinates when the report was built, and the clamp nulled them**: **50,833 hold projected-coordinate-system numbers in the latitude/longitude fields** (Little Rock 49,821, Bozeman 1,011, Gilbert 1; e.g. latitude 107,123 and longitude 1,179,866), **168 are line projects whose one stored point is over 100 miles from the ZIP centre**, and **9 are out-of-range degrees** (San Marcos, e.g. latitude -6.1).
3. **All 51,010 carry a link, but none a record-level link** (`url_precision` = `dataset` on every one). 50,858 carry an address field. Nothing carries parcel, legal-description, intersection or block wording (1 parcel word, 0 of the rest).
4. Area-scope items are **not** in `app_projects` (6-ZIP proof). Nationally the stored reports hold **691,065 area-scope development items** (670,746 with no permit source), none of them no-point rows.
5. The much larger picture is not "no point" but **"point is not in this ZIP's polygon"**: of 2,956,427 rows, **1,878,443 (63.54%) read `outside`**, 858,823 `member`, 168,151 `not_measured` (ZIPs with no polygon), 51,010 `no_coordinates`.

## Concurrency check (CLAUDE.md), recorded before work

Fetched `origin/main` at `b520ca3` (15:17:58Z, PR #3328 was the newest merge). Searched open and recent PRs and `docs/` for "no-point": the only hit is the 12-10 polygon-filter doc's one paragraph. No audit of this outcome exists and no open PR or branch implements one. **Verdict: GENUINE GAP.** `docs/audits/` did not exist.

## Method

- **Read path:** `db-read.yml` on `ref=main`, `sql_ref=claude/session45-scratch` (a throw-away branch holding `docs/adhoc/*.sql`, never merged; this PR is a separate branch from `origin/main`). Result read from each job log. Runs were sequential; before the first dispatch no `db-read` or full-corpus verifier was queued or running (the only in-progress runs were `pages` and `n5-generation`). The two stale queued rows from 2026-07-02 and 2026-12-07 are old runs, not running work.
- **Which table:** `public.app_projects` (relational, `record_kind='development'`). `development_reports.sites` was read only for (a) the 6-ZIP agreement test, (b) the 109 ZIPs holding a null row, (c) the national area-scope count, which `app_projects` cannot give because it holds no area items. (c) was read by first ZIP digit, one query at a time, never concurrent.
- **Every number below sits beside the query that produced it.** Anything not measured is marked **UNVERIFIED**. Every query carries a CTRL row (a known-nonzero control) so a zero is evidence.
- **Counts moved slightly during the afternoon** (the refresh runs every 2 minutes): total development rows read 2,955,899 (D3, first), 2,956,427 (QA, summed over the ten digit queries) and 2,956,421 (QB, last). The null count was 51,010 in all of D3, QA, QC and QF.
- **Limits:** the output cap is 20,000 characters per job, so per-source results are split by ZIP first digit. `geo.zip_point_membership_in` was called with `geo.zip_membership_boundary(zip)` for each row's own ZIP; ZIPs with no boundary return `not_measured`.

## 1. Reconciliation with the 12-10 figure

`docs/zip-polygon-filter-2026-12-10.md` line 92 says: "Nationally 51,041 of 2,943,546 stored development rows have no point", then lists six sources. **That document does not say how it was measured.** My reproduction, by the definition `lat is null or lng is null` on development rows:

| | 12-10 doc | this audit |
|---|---:|---:|
| rows with no point | 51,041 | **51,010** |
| stored development rows | 2,943,546 | 2,956,427 |
| `little-rock-permits` | 49,821 | 49,821 |
| `bozeman-building-permits` | 1,042 | 1,011 |
| `vdot-syip-approved-projects-lines` | 105 | 105 |
| `caltrans-sb1-projects` | 37 | 37 |
| `hdot-active-design-projects` | 15 | 15 |
| `san-marcos-planning-cases` | 9 | 9 |
| six sources named | 51,029 | 50,998 |
| sources not named (WisDOT 4, Bellevue 4, ADOT 1, Gilbert 1, UDOT lines 1, WYDOT lines 1) | 12 (implied) | 12 |

- The doc's own six figures sum to **51,029, not 51,041**; the 12 missing rows are exactly the six small sources it did not name. So its total included them.
- The whole difference of 31 (51,041 vs 51,010) is Bozeman (1,042 vs 1,011). The other sources match exactly. **It matches in definition and in every source but Bozeman; the doc's method text is absent, so "same method" is inferred from the reproduction, not stated by the doc.**
- The row universe differs by 12,881 rows (2,943,546 vs 2,956,427): refresh drift over the day, not a definition difference (UNVERIFIED which rows).

Queries: D3 (discovery 1, scratch commit `3eef6f9`), QA (sum over digits), QC. Controls: D3 `null` = 51,010 and QC `CTRL total no-point rows` = 51,010; QA's `null` column sums to 51,010; QF's `CTRL app_projects null rows total` = 51,010.

## 2. Per-state and per-source totals

### Per state (QB)
| state | rows | ZIPs | sources | null lat/lng | (0,0) | outside US box | geo_precision=address | record-level URL |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| AK | 963 | 39 | 1 | 0 | 0 | 0 | 0 | 0 |
| AL | 95,062 | 151 | 3 | 0 | 0 | 0 | 0 | 0 |
| AR | 84,273 | 156 | 4 | 49,821 | 0 | 0 | 71 | 0 |
| AZ | 93,198 | 227 | 12 | 2 | 0 | 0 | 450 | 13,602 |
| CA | 148,172 | 504 | 8 | 37 | 0 | 0 | 1,075 | 35,672 |
| CO | 68,903 | 143 | 22 | 0 | 0 | 0 | 1,268 | 8,737 |
| CT | 27,241 | 288 | 3 | 0 | 0 | 0 | 3,671 | 0 |
| DE | 12,446 | 68 | 3 | 0 | 0 | 0 | 0 | 0 |
| FL | 45,989 | 378 | 3 | 0 | 0 | 0 | 0 | 0 |
| GA | 305,709 | 175 | 5 | 0 | 0 | 0 | 0 | 2,318 |
| HI | 8,263 | 88 | 4 | 15 | 0 | 0 | 0 | 139 |
| IA | 803 | 152 | 3 | 0 | 0 | 0 | 0 | 0 |
| ID | 6,292 | 83 | 3 | 0 | 0 | 0 | 0 | 0 |
| IL | 107,424 | 434 | 7 | 0 | 0 | 0 | 1,152 | 73 |
| IN | 2,452 | 193 | 2 | 0 | 0 | 0 | 0 | 0 |
| KS | 174,269 | 186 | 3 | 0 | 0 | 0 | 1,304 | 0 |
| KY | 25,640 | 121 | 5 | 0 | 0 | 0 | 11 | 1,616 |
| LA | 11,939 | 51 | 2 | 0 | 0 | 0 | 1 | 0 |
| MA | 118,372 | 624 | 6 | 0 | 0 | 0 | 8,713 | 0 |
| MD | 13,438 | 256 | 8 | 0 | 0 | 0 | 150 | 0 |
| ME | 611 | 179 | 2 | 0 | 0 | 0 | 0 | 0 |
| MI | 34,540 | 301 | 6 | 0 | 0 | 0 | 0 | 1,378 |
| MN | 45,319 | 167 | 3 | 0 | 0 | 0 | 0 | 0 |
| MO | 36,839 | 241 | 7 | 0 | 0 | 0 | 3,352 | 0 |
| MS | 7,311 | 10 | 1 | 0 | 0 | 0 | 0 | 0 |
| MT | 69,770 | 64 | 4 | 1,011 | 0 | 0 | 0 | 0 |
| NC | 274,460 | 157 | 9 | 0 | 0 | 0 | 2 | 18,576 |
| ND | 1,011 | 9 | 2 | 0 | 0 | 0 | 0 | 0 |
| NE | 3,385 | 145 | 3 | 0 | 0 | 0 | 0 | 0 |
| NH | 734 | 211 | 1 | 0 | 0 | 0 | 0 | 467 |
| NJ | 14,300 | 336 | 2 | 0 | 0 | 0 | 0 | 0 |
| NM | 1,551 | 24 | 1 | 0 | 0 | 0 | 0 | 0 |
| NV | 21,661 | 139 | 6 | 0 | 0 | 0 | 0 | 414 |
| NY | 116,287 | 721 | 6 | 0 | 0 | 0 | 7 | 33,699 |
| OH | 109,630 | 275 | 7 | 0 | 0 | 0 | 765 | 109,588 |
| OK | 1,115 | 156 | 1 | 0 | 0 | 0 | 0 | 0 |
| OR | 39,077 | 128 | 16 | 0 | 0 | 0 | 682 | 18,015 |
| PA | 97,653 | 560 | 11 | 0 | 0 | 0 | 8 | 6,062 |
| RI | 4,577 | 81 | 1 | 0 | 0 | 0 | 0 | 0 |
| SC | 39,880 | 188 | 2 | 0 | 0 | 0 | 0 | 0 |
| SD | 116,076 | 84 | 6 | 0 | 0 | 0 | 0 | 0 |
| TN | 123,170 | 191 | 9 | 0 | 0 | 0 | 0 | 0 |
| TX | 236,787 | 668 | 24 | 9 | 0 | 0 | 78 | 85,286 |
| UT | 10,015 | 281 | 3 | 1 | 0 | 0 | 0 | 0 |
| VA | 115,906 | 176 | 6 | 105 | 0 | 0 | 16,994 | 50,125 |
| VT | 21,437 | 182 | 4 | 0 | 0 | 0 | 0 | 20,520 |
| WA | 49,692 | 353 | 15 | 4 | 0 | 0 | 130 | 23,743 |
| WI | 4,577 | 197 | 2 | 4 | 0 | 0 | 0 | 2,555 |
| WV | 1,303 | 200 | 1 | 0 | 0 | 0 | 0 | 0 |
| WY | 6,899 | 69 | 3 | 1 | 0 | 0 | 10 | 0 |

QB control: `2956421` total rows; `12753 / 0` (ZIPs in the state map / ZIPs mapped to more than one state).

### Per source: location state and membership verdict (QA, ten digit queries)

Totals over all 267 sources with rows: **2,956,427 rows**. Real point (in range, not (0,0), not the report anchor): **2,905,416**. Null: 51,010. (0,0): 0. Outside the US box (lat 17..72, lng -180..-64): 0. Equal to the report anchor: 1. `geo_precision` = `address` (geocoded from the street address): 39,894. `geo_precision` = `jurisdiction`: **0 stored** (D-queries: `jurisdiction` never survives into `app_projects`; no row is labelled that way).

Membership verdict (`geo.zip_point_membership_in` against the row's own ZIP): member 858,823 · **outside 1,878,443** · no_coordinates 51,010 · not_measured 168,151 (ZIPs with no polygon: 127, 39, 0, 0, 55, 1, 87, 219, 97, 64 for digits 0..9, 689 ZIPs). Four verdict values sum to total for every source, and the four location states sum to total for every source (checked in code, both True).

`anchor stand-in`: only **1** row equals its report anchor (East Baton Rouge). The stand-in problem is not the anchor.

Heuristic, not a decision: **79,327 rows** sit at a coordinate (rounded to 5 decimals) shared by 200 or more rows of the same source. That is a possible place-stand-in (a city, address or project centre used for many rows); it is a lead only (CLAUDE.md claims rule 1). Largest: `dekalb-county-building-permits` 20,882, `overland-park-building-permits` 12,494, `ctdot-project-work-areas` 8,720, `chicago-building-permits` 7,467.

Every source with a null row (12):

| source | states | rows | real point | null lat/lng | member | outside | not_measured | no_coordinates | record-level URL | in 200+ clusters |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `little-rock-permits` | AR | 49,892 | 71 | 49,821 | 64 | 7 | 0 | 49,821 | 0 | 0 |
| `bozeman-building-permits` | MT | 1,011 | 0 | 1,011 | 0 | 0 | 0 | 1,011 | 0 | 0 |
| `vdot-syip-approved-projects-lines` | VA | 2,989 | 2,884 | 105 | 546 | 2,338 | 0 | 105 | 0 | 0 |
| `caltrans-sb1-projects` | CA | 15,070 | 15,033 | 37 | 2,819 | 12,214 | 0 | 37 | 0 | 2,429 |
| `hdot-active-design-projects` | HI | 1,848 | 1,833 | 15 | 369 | 1,464 | 0 | 15 | 0 | 297 |
| `san-marcos-planning-cases` | TX | 283 | 274 | 9 | 263 | 11 | 0 | 9 | 0 | 0 |
| `wisdot-highway-program-6yr` | WI | 2,022 | 2,018 | 4 | 514 | 1,504 | 0 | 4 | 0 | 0 |
| `bellevue-permits` | WA | 342 | 338 | 4 | 337 | 1 | 0 | 4 | 0 | 0 |
| `adot-tip-fy2026-2030` | AZ | 685 | 684 | 1 | 130 | 554 | 0 | 1 | 0 | 0 |
| `gilbert-energov-permits` | AZ | 1,009 | 1,008 | 1 | 963 | 45 | 0 | 1 | 0 | 0 |
| `udot-active-projects-lines` | UT | 9,007 | 9,006 | 1 | 2,236 | 6,073 | 697 | 1 | 0 | 0 |
| `wydot-stip-projects-lines` | WY | 265 | 264 | 1 | 124 | 140 | 0 | 1 | 0 | 0 |

The 25 largest sources:

| source | states | rows | real point | null lat/lng | member | outside | not_measured | no_coordinates | record-level URL | in 200+ clusters |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `dekalb-county-building-permits` | GA | 291,791 | 291,791 | 0 | 22,824 | 268,967 | 0 | 0 | 0 | 20,882 |
| `overland-park-building-permits` | KS | 169,934 | 169,934 | 0 | 13,962 | 155,972 | 0 | 0 | 0 | 12,494 |
| `brunswick-county-permits` | NC | 152,477 | 152,477 | 0 | 69,854 | 82,623 | 0 | 0 | 0 | 631 |
| `sioux-falls-building-permits` | SD | 115,627 | 115,627 | 0 | 20,154 | 95,473 | 0 | 0 | 0 | 550 |
| `chicago-building-permits` | IL,IN | 97,692 | 97,692 | 0 | 7,420 | 60,110 | 30,162 | 0 | 0 | 7,467 |
| `huntsville-building-permits` | AL | 94,651 | 94,651 | 0 | 17,766 | 76,885 | 0 | 0 | 0 | 0 |
| `massdot-highway-projects` | MA | 92,512 | 92,512 | 0 | 12,100 | 60,154 | 20,258 | 0 | 0 | 0 |
| `cleveland-issued-building-permits` | OH | 88,549 | 88,549 | 0 | 14,025 | 74,524 | 0 | 0 | 88,549 | 510 |
| `san-jose-permits` | CA | 73,203 | 73,203 | 0 | 10,981 | 62,222 | 0 | 0 | 0 | 367 |
| `arlington-issued-permits` | TX | 70,956 | 70,956 | 0 | 13,307 | 45,389 | 12,260 | 0 | 0 | 3,950 |
| `missoula-addresses-with-permits` | MT | 68,208 | 68,208 | 0 | 13,467 | 54,741 | 0 | 0 | 0 | 0 |
| `nyc-dobnow-approved-permits` | NY | 67,160 | 67,160 | 0 | 65,254 | 1,656 | 250 | 0 | 0 | 0 |
| `phoenix-building-permits` | AZ | 65,592 | 65,592 | 0 | 15,412 | 50,180 | 0 | 0 | 0 | 6,325 |
| `austin-zoning-cases` | TX | 65,256 | 65,256 | 0 | 5,247 | 22,393 | 37,616 | 0 | 65,256 | 205 |
| `penndot-transportation-projects` | PA | 50,950 | 50,950 | 0 | 8,001 | 42,563 | 386 | 0 | 0 | 0 |
| `little-rock-permits` | AR | 49,892 | 71 | 49,821 | 64 | 7 | 0 | 49,821 | 0 | 0 |
| `memphis-dpd-building-permits` | TN | 49,604 | 49,604 | 0 | 12,152 | 37,452 | 0 | 0 | 0 | 288 |
| `fairfax-recent-building-permits` | VA | 45,775 | 45,775 | 0 | 9,314 | 36,461 | 0 | 0 | 45,775 | 1,085 |
| `loudoun-county-residential-permits` | VA | 45,618 | 45,618 | 0 | 45,162 | 456 | 0 | 0 | 0 | 1,693 |
| `minneapolis-ccs-permits` | MN | 44,103 | 44,103 | 0 | 4,662 | 39,441 | 0 | 0 | 0 | 0 |
| `durham-building-permits` | NC | 41,934 | 41,934 | 0 | 9,802 | 32,132 | 0 | 0 | 0 | 1,056 |
| `chattanooga-permits-archive` | TN | 40,438 | 40,438 | 0 | 4,098 | 36,340 | 0 | 0 | 0 | 1,210 |
| `new-hanover-county-building-permits` | NC | 37,296 | 37,296 | 0 | 36,824 | 472 | 0 | 0 | 0 | 215 |
| `miami-building-permits` | FL | 36,125 | 36,125 | 0 | 10,179 | 25,946 | 0 | 0 | 0 | 2,783 |
| `charleston-county-permits` | SC | 36,079 | 36,079 | 0 | 8,380 | 27,699 | 0 | 0 | 0 | 0 |

The full table is `docs/audits/no-point-national-2026-12-11-sources.csv` (one row per source, 267 rows).

Record-level URLs nationally: 432,585 of 2,956,427 rows carry `url_precision=record`; 2,523,837 carry only the dataset/layer URL.

## 3. Why the 51,010 rows have no point (QD, QE, QF)

**Agreement test (QD): `app_projects` equals the scope=point development sites, area items exist only in `sites`.** One ZIP per no-point source plus a control:

| ZIP | source | `app_projects` rows | null lat | `sites` development items | of which scope=area | `sites` facility items |
|---|---|---:|---:|---:|---:|---:|
| 22025 | `vdot-syip-approved-projects-lines` | 14 | 3 | 139 | 125 | 3 |
| 59714 | `bozeman-building-permits` | 83 | 80 | 94 | 11 | 37 |
| 72002 | `little-rock-permits` | 937 | 915 | 937 | 0 | 11 |
| 78666 | `san-marcos-planning-cases` | 333 | 9 | 333 | 0 | 25 |
| 91910 | `caltrans-sb1-projects` | 104 | 1 | 143 | 38 | 4 |
| 97222 | `control-no-null-rows` | 218 | 0 | 265 | 47 | 25 |

In every ZIP, `app_projects` rows = `sites` development items minus area-scope items (22025: 14 = 139 − 125; 59714: 83 = 94 − 11; 72002: 937 = 937 − 0; 78666: 333 = 333 − 0; 91910: 104 vs 143 − 38 = 105, off by one; 97222: 218 = 265 − 47). The one-row difference at 91910 is UNVERIFIED (deduplication, `dev_sites_deduped`, is the likely reason). Nationally the stored `sites` hold 2,958,010 point-scope development items against 2,956,427 `app_projects` rows (a gap of 1,583; **UNVERIFIED which**: dedup and timing are candidates). Therefore: **`app_projects` is the right table for no-point counts; it cannot see area-scope items.**

**QD's `sites` element keys (control ZIP 97222):** `lat, lng, scope, layer, label, n` on every item; development items add `title, address, case_number, record_url, record_url_precision, geo_precision, source_registry_id, source_id, source_class, status_raw, type_raw, file_date, jurisdiction`. Area items have `scope=area` and no `geo_precision`.

**Why null (QE, QF).** `public.app_coord_outlier` (live definition, QE):

```
select lat is not null and coalesce((
     lat not between 17 and 72 or lng not between -180 and -60
     or (_lat is not null and 3959*acos(... great-circle miles from the report centre ...) > 100)), false)
```

`app_refresh_zip` nulls `lat, lng` of any stored row for which that is true. QF re-applied the same function to the scope=point development sites of the 109 ZIPs that hold a null row, for the sources that have any:

| source | null rows in `app_projects` | clamped sites (QF) | projected-looking values (\|v\|>1000) | out-of-range degrees | over 100 mi from ZIP centre |
|---|---:|---:|---:|---:|---:|
| `little-rock-permits` | 49,821 | 49,821 | 49821 | 0 | 0 |
| `bozeman-building-permits` | 1,011 | 1,011 | 1011 | 0 | 0 |
| `vdot-syip-approved-projects-lines` | 105 | 105 | 0 | 0 | 105 |
| `caltrans-sb1-projects` | 37 | 37 | 0 | 0 | 37 |
| `hdot-active-design-projects` | 15 | 15 | 0 | 0 | 15 |
| `san-marcos-planning-cases` | 9 | 9 | 0 | 9 | 0 |
| `bellevue-permits` | 4 | 4 | 0 | 0 | 4 |
| `wisdot-highway-program-6yr` | 4 | 4 | 0 | 0 | 4 |
| `adot-tip-fy2026-2030` | 1 | 1 | 0 | 0 | 1 |
| `gilbert-energov-permits` | 1 | 1 | 1 | 0 | 0 |
| `udot-active-projects-lines` | 1 | 1 | 0 | 0 | 1 |
| `wydot-stip-projects-lines` | 1 | 1 | 0 | 0 | 1 |

**Reconciliation, exact:** clamped sites = 51,010 = null rows (QF controls `CTRL clamped sites total` 51,010 and `CTRL app_projects null rows total` 51,010). Causes: projected 50,833 + over-100-mi 168 + out-of-range degrees 9 = 51,010.

- **Little Rock** and **Bozeman**: the registry maps `lat`/`lng` to attribute columns (`Latitude`/`Longitude`; `LATITUDE`/`LONGITUDE`), and those columns hold projected coordinates. Little Rock ranges: northing 106,794..176,411, easting 1,156,691..1,264,164 (feet-scale values: an Arkansas state-plane style grid). Bozeman: northing 5,054,351..5,064,220, easting 490,728..499,742 (a metre-scale UTM style grid). **Which CRS each uses is UNVERIFIED** (I read the numbers, not the layers' `spatialReference`). `sources/arcgis.ts:958` already sends `outSR=4326` for geometry, so whether the layer's geometry (not the attribute columns) carries a degree point is also **UNVERIFIED** and is the first thing to test.
- **Line projects** (VDOT SYIP lines 105, Caltrans SB1 37, HDOT 15, WisDOT 4, UDOT lines 1, WYDOT lines 1, ADOT 1) and **Bellevue 4**: the single stored point is inside degree range but more than 100 miles from the ZIP's centre, so it is clamped. For a long highway project the connector's one point can be far from every ZIP it touches (UNVERIFIED how that point is chosen). Bellevue's four are permits, so a bad geocode is the likelier cause (UNVERIFIED).
- **San Marcos 9**: stored latitude below 17 (e.g. -6.1; control: 9 of 283 rows). The source is a geocoded one (`geocode_assemble`); UNVERIFIED which step produced the numbers.

## 4. What else each no-point row carries (QC)

Counts per source and state (QC; controls: `CTRL total no-point rows` 51,010, `CTRL zips mapped to >1 state` 0, `CTRL no-point rows with unknown state` 0, 12 sources with a point row for the cross-key join):

| source | state | no-point rows | cause | record URL | dataset URL | address field | address in title/text | key exists with a point elsewhere | district/ward wording | parcel wording | city/county only |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `little-rock-permits` | AR | 49,821 | projected-CRS values 49821 | 0 | 49,821 | 49,821 | 46,213 | 0 | 52 | 0 | 0 |
| `bozeman-building-permits` | MT | 1,011 | projected-CRS values 1011 | 0 | 1,011 | 1,011 | 1,006 | 0 | 0 | 0 | 0 |
| `vdot-syip-approved-projects-lines` | VA | 105 | over 100 mi from ZIP centre 105 | 0 | 105 | 0 | 0 | 105 | 0 | 0 | 0 |
| `caltrans-sb1-projects` | CA | 37 | over 100 mi from ZIP centre 37 | 0 | 37 | 0 | 0 | 28 | 0 | 0 | 9 |
| `hdot-active-design-projects` | HI | 15 | over 100 mi from ZIP centre 15 | 0 | 15 | 15 | 0 | 14 | 0 | 0 | 0 |
| `san-marcos-planning-cases` | TX | 9 | out-of-range degrees 9 | 0 | 9 | 4 | 0 | 0 | 0 | 0 | 5 |
| `bellevue-permits` | WA | 4 | over 100 mi from ZIP centre 4 | 0 | 4 | 4 | 2 | 0 | 0 | 0 | 0 |
| `wisdot-highway-program-6yr` | WI | 4 | over 100 mi from ZIP centre 4 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 4 |
| `adot-tip-fy2026-2030` | AZ | 1 | over 100 mi from ZIP centre 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| `gilbert-energov-permits` | AZ | 1 | projected-CRS values 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| `udot-active-projects-lines` | UT | 1 | over 100 mi from ZIP centre 1 | 0 | 1 | 1 | 0 | 1 | 0 | 1 | 0 |
| `wydot-stip-projects-lines` | WY | 1 | over 100 mi from ZIP centre 1 | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |

Column meanings. **address field**: `app_projects.address` is non-empty and holds a digit. **address in title/text**: a house-number + street-suffix pattern in title, scope text or class (heuristic regex, this audit's, not a product rule). **key exists with a point elsewhere**: another `app_projects` row of the same source has the same `source_key` and a real point (the project is replicated on several ZIPs). **district/ward wording** and **parcel wording** are keyword heuristics. **city/county only**: nothing else matched and the row carries a jurisdiction name.

Totals over the 12 sources: address field **50,858** · address in title/text 47,221 · intersection wording 0 · block wording 0 · parcel wording 1 · legal-description wording 0 · district/ward wording 52 (all Little Rock) · case number 50,861 · key with a point elsewhere **150** · city/county only 18 · **nothing: 0**.

- **Provider ZIP field:** only `little-rock-permits` maps one (`column_map.zip` = `PropertyZip`); a ZIP is not a point (offline registry read, `jurisdiction-registry.json`).
- **Address parts:** `app_projects` stores one `address` string, not parts. Whether the source layers carry parts is UNVERIFIED for these 12 (111 registry entries use `geocode_assemble`, which builds an address from parts).
- **Parcel ID / APN, legal description, tract:** no column for any in `app_projects`; the registry maps a parcel field for 1 source (offline read), none of the 12.
- **Named site:** every row has a title with letters; this says nothing about locating it (a permit type is a title).
- **Why best-route classes b_* are in the CSV:** an exclusive hierarchy (address field > address in text > intersection > block > parcel > legal > key-with-point > district > city/county-only > nothing).

### Record URL (item 4)
All 51,010 no-point rows have an `http(s)` `source_ref` (QC `has_url`); **0 have a record-level URL** (`url_precision=record`), **all 51,010 are dataset or layer URLs** (QC `rec`=0, `dset`=51,010). So they can be listed with a link to the publisher's dataset or layer, not with a link to the record.

### Area-scope items (item 5)
They are not mistaken for no-point rows: `app_projects` stores none (QD), and `sites` area items carry a `lat`/`lng` (all 290 items of control ZIP 97222's sample had both keys; that the value is the report anchor is the v18 design, not measured here) with `scope=area`. QG, by ZIP first digit (controls: 12,753 report rows; 156,047 facility items): **691,065 area-scope and 2,958,010 point-scope development items** in `development_reports.sites`, 0 with null lat/lng.

| source_registry_id on the area item | area-scope items in sites |
|---|---:|
| (none: planning/meeting notices without a permit source) | 670,746 |
| `overland-park-building-permits` | 15,392 |
| `virginia-beach-building-permits` | 1,219 |
| `kcmo-building-permits` | 750 |
| `nyc-dobnow-approved-permits` | 453 |
| `naperville-building-permits` | 406 |
| `spokane-county-permits-xls` | 406 |
| `worcester-building-permits` | 300 |
| `fort-worth-development-permits` | 199 |
| `prince-georges-county-permits` | 163 |
| `sheridan-county-building-permits` | 151 |
| `wa-ecology-sepa-register` | 130 |
| `gilbert-energov-permits` | 114 |
| `montgomery-county-residential-permits` | 94 |
| `hartford-building-permits` | 93 |
| `nyc-dob-permit-issuance` | 75 |
| `boulder-construction-permits` | 68 |
| `anaheim-land-use-cases` | 66 |
| `montgomery-county-commercial-permits` | 61 |
| `cincinnati-building-permits` | 43 |
| `boston-approved-building-permits` | 29 |
| `sd-stip-railroad-crossings` | 21 |
| `tempe-building-permits` | 14 |
| `colorado-cor4-construction-stormwater` | 12 |
| `sd-stip-structures` | 11 |
| `louisville-active-construction-permits` | 10 |
| `allegheny-county-asbestos-permits` | 8 |
| `austin-site-plan-cases` | 8 |
| `little-rock-permits` | 8 |
| `austin-subdivision-cases` | 6 |
| `detroit-trades-permits` | 4 |
| `douglas-county-co-permits` | 3 |
| `montgomery-county-demolition-permits` | 1 |
| `tucson-commercial-building-permits` | 1 |

The 670,746 items with no `source_registry_id` are planning and meeting notices from the ingest feeds. Source-attached area items come from permit sources whose records carry no point (Overland Park, Virginia Beach, KCMO, NYC DOB Now, …). Whether those source-attached area items are rows that would be recovered by a location route is **not measured** here.

## 5. Hand check (QH): what a person would see

The 12 sources are all the no-point sources, so "top 20" is 12. For each, the 30 rows with the lowest `md5(source_key)` (or all, when fewer), id and URL only. **I did not open any record page; the "what would a person see" judgement below is from field presence, UNVERIFIED visually.**

**`adot-tip-fy2026-2030`** (1 rows)

```
urls=https://services6.arcgis.com/clPWQMwZfdWn4MQZ/arcgis/rest/services/lyrTIPAdoptions_Final2630_view/FeatureServer/0 | precision=dataset | ids=104478 | with_address=1/1
```

**`bellevue-permits`** (4 rows)

```
urls=https://data.bellevuewa.gov/datasets/bellevue::bellevue-permits | precision=dataset | ids=26 123544 BZ, 26 126101 GD, 26 111744 BS, 26 126380 LW | with_address=4/4
```

**`bozeman-building-permits`** (1,011 rows)

```
urls=https://gisweb.bozeman.net/arcgis/rest/services/Internal/Building_Permits/MapServer/1 | precision=dataset | ids=2600041650, 2400037334, 2600041162, 89665, 2600041075, 2600041075, 2600041075, 2600041075, 89796, 2600041424, 2600041424, 2600041424, 2600041424, 2600040390, 2600040390, 2600040786, 89739, 89743, 89689, 2600040686, 2600040686, 2600040686, 2600040686, 2600040686, 2500039086, 2600040493, 89662, 2500040094, 2500040094, 2500040094 | with_address=30/30
```

**`caltrans-sb1-projects`** (37 rows)

```
urls=https://rebuildingca.ca.gov/ | precision=dataset | ids=SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, SRA 2019-4, 0000202008, 0000202008 | with_address=30/30
```

**`gilbert-energov-permits`** (1 rows)

```
urls=https://data-tog.opendata.arcgis.com/datasets/cba4345453f94ca5881b7727f069a431_3 | precision=dataset | ids=RESD-2026-00638 | with_address=1/1
```

**`hdot-active-design-projects`** (15 rows)

```
urls=https://services.arcgis.com/HQ0xoN0EzDPBOEci/arcgis/rest/services/HDOT_Active_Design_Projects_Layer_view/FeatureServer/0 | precision=dataset | ids=hwy-p-01-24, hwy-12-21, hwy-12-21, hwy-12-21, hwy-12-21, sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142), sts-1500(142) | with_address=15/15
```

**`little-rock-permits`** (49,821 rows)

```
urls=https://maps.littlerock.gov/server/rest/services/Permits_All/MapServer/0 | precision=dataset | ids=201810164, 202417538, 202320776, 202314267, 202312233, 202216806, 202510560, 202118946, 202410264, 202513485, 202121836, 202313735, 202613666, 202610338, 202510312, 202513107, 202319212, 202213414, 202516454, 202216419, 202013973, 202113307, 202011329, 202314950, 202016368, 202010640, 202515958, 202317632, 202312120, 202010178 | with_address=30/30
```

**`san-marcos-planning-cases`** (9 rows)

```
urls=https://smgis.sanmarcostx.gov/arcgis/rest/services/Planning/PlanningFeatures/MapServer/15 | precision=dataset | ids=428262, PC-26-32, PC-26-42, PC-25-38, CUP-27-03, PC-26-02, PC-26-31, PC-14-13_03, PC-25-43 | with_address=8/9
```

**`udot-active-projects-lines`** (1 rows)

```
urls=https://data-uplan.opendata.arcgis.com/datasets/udot-projects-points | precision=dataset | ids=20919 | with_address=1/1
```

**`vdot-syip-approved-projects-lines`** (105 rows)

```
urls=https://services.arcgis.com/p5v98VHDX9Atv3l7/arcgis/rest/services/SYIP_Approved_Projects/FeatureServer/1 | precision=dataset | ids=118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067, 118067 | with_address=30/30
```

**`wisdot-highway-program-6yr`** (4 rows)

```
urls=https://dotmaps.wi.gov/arcgis/rest/services/agohub/HIGHWAY_PROGRAM_2_4_6_YEAR/MapServer/1 | precision=dataset | ids=11900377, 11900377, 11900377, 11900377 | with_address=4/4
```

**`wydot-stip-projects-lines`** (1 rows)

```
urls=https://services2.arcgis.com/WI04Bd6haCzitbuQ/arcgis/rest/services/ITSM_STIP_Data_Layers/FeatureServer/1 | precision=dataset | ids=B269012 | with_address=1/1
```

What the person sees, per source (from QC): the card has a title, the dataset link and an address line for 50,858 rows, and **no place on the map**. The 168 line-project rows show a project name and the layer link (VDOT, Caltrans and HDOT list the same project repeated on several ZIPs; the repeated ids above are the same project). Little Rock's 49,821 rows show a street address and a permit title, which is a location a person can read but the map cannot draw.

## 6. Five routes that would recover the most rows (no code)

Counts are from QC/QF over the 51,010 no-point rows. They overlap; the last column is what remains after the first route.

| # | route | rows it covers | sources | basis |
|---|---|---:|---|---|
| 1 | **Use the layer's own geometry (or reproject) when the attribute lat/lng are projected-looking** | **50,833** | Little Rock 49,821 · Bozeman 1,011 · Gilbert 1 | QF: all three are projected-looking; the registry reads attribute columns, not geometry. First test: does the feature geometry (already requested with `outSR=4326`) hold a degree point? UNVERIFIED |
| 2 | Geocode the stored address | 50,858 | Little Rock 49,821 · Bozeman 1,011 · HDOT 15 · Bellevue 4 · San Marcos 4 · Gilbert 1 · UDOT 1 · WYDOT 1 | QC address field. Overlaps route 1 almost entirely; it is the independent fallback. 46,213 of Little Rock's also match a street pattern in the title |
| 3 | Take the point from the same project on another ZIP | 150 | VDOT lines 105 · Caltrans 28 · HDOT 14 · ADOT 1 · UDOT 1 · WYDOT 1 | QC `key exists with a point elsewhere` |
| 4 | Do not clamp a line project's point at 100 miles; keep a point inside or on each ZIP it crosses | 168 | VDOT lines 105 · Caltrans 37 · HDOT 15 · WisDOT 4 · Bellevue 4 · ADOT 1 · UDOT 1 · WYDOT 1 | QF over-100-mi class. Bellevue's 4 are permits, so a bad geocode is likelier there |
| 5 | Re-geocode or drop the 9 out-of-range degree rows | 9 | San Marcos 9 (4 with an address) | QF out-of-range class |

**After route 1 (50,833 rows), 177 rows remain:** 168 over-100-mi and 9 out-of-range. Routes 3 and 4 together reach 168 of them; 4 San Marcos rows have an address and 5 have city/county only. **No no-point row has nothing at all** (QC `b_nothing` = 0), and none carries a parcel, intersection, block or legal description, so those routes recover 0 rows nationally and are not worth building from these sources.

**Larger picture, not a no-point route:** 1,878,443 rows (63.54%) hold a real point that is outside their ZIP's polygon, and 168,151 are on ZIPs with no polygon. Those are decisions about membership and polygons (#3295, #3306), not about locating a row, and are untouched here.

## Queries

All run through `db-read.yml`, `ref=main`, read-only, from `claude/session45-scratch`. Each prints a CTRL line.

### Schema read
```sql
select table_schema||'.'||table_name t, string_agg(column_name||':'||data_type, ', ' order by ordinal_position) cols
from information_schema.columns
where (table_schema='public' and table_name in ('app_projects','development_reports'))
   or (table_schema='geo' and table_name in ('zcta_boundary','zip_authoritative_membership'))
group by 1
union all
select 'fn '||n.nspname||'.'||p.proname, pg_get_function_arguments(p.oid)||' -> '||pg_get_function_result(p.oid)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.proname in ('zip_point_membership_in','zip_membership_boundary','app_coord_outlier');
```
### Discovery 1 (D1–D4: kinds, provenance keys, location state, key basis)
```sql
-- D1: record_kind census (control: total)
select 'D1 kind' q, record_kind k, count(*)::text n from public.app_projects group by 2
union all
-- D2: provenance keys, 2% page sample of development rows (positive control: key 'case_number' expected)
select 'D2 provkey(sample 2%)', k, count(*)::text from (
  select jsonb_object_keys(provenance) k from public.app_projects tablesample system (2) where record_kind='development' and jsonb_typeof(provenance)='object') s group by 2
union all
-- D3: lat/lng state overall for development rows
select 'D3 loc', case when lat is null or lng is null then 'null'
  when lat=0 and lng=0 then 'zero0' when lat=0 or lng=0 then 'one_zero'
  when lat not between 17 and 72 or lng not between -180 and -64 then 'outside_us_box'
  when abs(lat-d.home_lat)<1e-9 and abs(lng-d.home_lng)<1e-9 then 'equals_report_anchor' else 'point' end,
  count(*)::text
from public.app_projects p left join public.development_reports d on d.zip=p.zip
where p.record_kind='development' group by 2
union all
select 'D4 sample row cols(src_key_basis)', coalesce(source_key_basis,'(null)'), count(*)::text from public.app_projects where record_kind='development' group by 2
order by 1,3 desc;
```
Result: D1 development 2,955,899, facility 156,050; D3 null 51,010, point 2,904,888, equals_report_anchor 1; D2 keys `url_precision, source_vintage, refreshed_at, jurisdiction, geo_precision, source_class` on all 60,172 sampled rows and `case_number` on 59,996 (2% page sample).
### Discovery 2 (columns, sample keys, geo_precision × null)
```sql
select 'cols '||table_name q, string_agg(column_name||':'||data_type, ', ' order by ordinal_position) v
from information_schema.columns where table_schema='public' and table_name in ('canonical_zip_registry','app_changes') group by table_name
union all
select 'sample nopoint (source_ref,source_key,registry_id,geo_precision)', string_agg(x, ' | ') from (
  select concat_ws(',', source_ref, source_key, registry_id, provenance->>'geo_precision', provenance->>'url_precision', provenance->>'source_class') x
  from public.app_projects where record_kind='development' and lat is null limit 6) s
union all
select 'sample point (source_ref,source_key,registry_id,geo_precision)', string_agg(x, ' | ') from (
  select concat_ws(',', source_ref, source_key, registry_id, provenance->>'geo_precision', provenance->>'url_precision', provenance->>'source_class') x
  from public.app_projects where record_kind='development' and lat is not null limit 4) s
union all
select 'geo_precision x lat null', concat_ws(' ', coalesce(provenance->>'geo_precision','(null)'), lat is null, count(*)) from public.app_projects where record_kind='development' group by provenance->>'geo_precision', lat is null
union all
select 'source_class', concat_ws(' ', coalesce(provenance->>'source_class','(null)'), count(*)) from public.app_projects where record_kind='development' group by provenance->>'source_class'
union all
select 'rows with no provenance object', count(*)::text from public.app_projects where record_kind='development' and (provenance is null or jsonb_typeof(provenance)<>'object')
union all
select 'pos control: pg_size of app_projects', pg_size_pretty(pg_total_relation_size('public.app_projects'));
```
Result: `geo_precision` × null: address/not null 39,360; **point/not null 2,865,524; point/null 51,010**; null/not null 5. No row is labelled `jurisdiction`.
### QA (per source, by ZIP first digit; the template with `d` = 0..9)
```sql
-- QA digit <d>: per-source location state + membership verdict, development rows, zip like '<d>%'
with z as (select distinct zip from public.app_projects where record_kind='development' and zip like '<d>%'),
b as (select z.zip, geo.zip_membership_boundary(z.zip) g from z),
r as (
 select p.registry_id rid, p.zip, p.lat, p.lng, p.provenance->>'geo_precision' gp, p.provenance->>'url_precision' up, p.source_ref,
  case when p.lat is null or p.lng is null then 'null'
       when p.lat=0 or p.lng=0 then 'zero'
       when p.lat not between 17 and 72 or p.lng not between -180 and -64 then 'nonus'
       when abs(p.lat-d.home_lat)<1e-6 and abs(p.lng-d.home_lng)<1e-6 then 'anchor'
       else 'point' end loc,
  geo.zip_point_membership_in(b.g,p.lat,p.lng) v
 from public.app_projects p join b on b.zip=p.zip left join public.development_reports d on d.zip=p.zip
 where p.record_kind='development' and p.zip like '<d>%'),
cl as (select rid, round(lat::numeric,5) a, round(lng::numeric,5) o, count(*) n from r where loc='point' group by 1,2,3 having count(*)>=200)
select 'CTRL total rows prefix <d>' k, count(*)::text v from r
union all select 'CTRL distinct verdicts', string_agg(distinct coalesce(v,'(null)'), ',') from r
union all select 'CTRL prefix zips with no boundary', count(*)::text from b where g is null
union all select 'S '||rid, concat_ws('|', count(*),
  count(*) filter (where loc='point'), count(*) filter (where loc='null'), count(*) filter (where loc='zero'),
  count(*) filter (where loc='nonus'), count(*) filter (where loc='anchor'),
  count(*) filter (where gp='address'),
  count(*) filter (where v='member'), count(*) filter (where v='outside'), count(*) filter (where v='no_coordinates'), count(*) filter (where v='not_measured'),
  count(*) filter (where up='record'), count(*) filter (where up='dataset'),
  coalesce((select sum(n) from cl where cl.rid=r.rid),0)) from r group by rid
order by 1;
```
Output columns per source: total|point|null|zero|nonus|anchor|geo_precision=address|member|outside|no_coordinates|not_measured|url_record|url_dataset|cluster200.
### QB (per state)
```sql
-- QB: per state, development rows by location state (no membership verdict; see QA for that)
with st as (select z, min(state) s, count(distinct state) c from public.communities, unnest(zip_codes) z where level='zip' group by z)
select 'CTRL total development rows', count(*)::text from public.app_projects where record_kind='development'
union all select 'CTRL zips in map / dup-state zips', count(*)||' / '||count(*) filter (where c>1) from st
union all select 'S '||coalesce(st.s,'(unknown)'), concat_ws('|', count(*), count(distinct p.zip), count(distinct p.registry_id),
  count(*) filter (where p.lat is null or p.lng is null),
  count(*) filter (where p.lat=0 or p.lng=0),
  count(*) filter (where p.lat not between 17 and 72 or p.lng not between -180 and -64),
  count(*) filter (where p.provenance->>'geo_precision'='address'),
  count(*) filter (where p.provenance->>'url_precision'='record'))
from public.app_projects p left join st on st.z=p.zip where p.record_kind='development' group by 1 order by 1;
```
Output columns per state: rows|ZIPs|sources|null lat/lng|(0,0)|outside US box|geo_precision=address|record-level URL.
### QC (no-point rows: routes, per source × state)
```sql
-- QC: every development row with no point (lat or lng null), per source x state, with what else it carries
with base as materialized (select * from public.app_projects where record_kind='development' and registry_id in ('vdot-syip-approved-projects-lines','bozeman-building-permits','wisdot-highway-program-6yr','east-baton-rouge-building-permits','little-rock-permits','san-marcos-planning-cases','adot-tip-fy2026-2030','gilbert-energov-permits','udot-active-projects-lines','wydot-stip-projects-lines','bellevue-permits','caltrans-sb1-projects','hdot-active-design-projects')),
np as (
 select p.id, p.zip, p.registry_id rid, p.name, p.address, p.scope_text, p.type_raw, p.source_key, p.source_ref,
        p.provenance->>'case_number' cn, p.provenance->>'url_precision' up, p.provenance->>'jurisdiction' jur,
        coalesce(p.name,'')||' '||coalesce(p.scope_text,'')||' '||coalesce(p.type_raw,'') t
 from base p where (p.lat is null or p.lng is null)),
rids as (select distinct rid from np),
ptkeys as (select distinct q.registry_id rid, q.source_key sk, q.provenance->>'case_number' cn
           from base q where q.lat is not null and q.lng is not null),
st as (select z, min(state) s, count(distinct state) c from public.communities, unnest(zip_codes) z where level='zip' group by z),
f as (
 select np.*, coalesce(st.s,'(unknown)') state,
  (np.address is not null and btrim(np.address)<>'' and np.address ~ '[0-9]') f_addr,
  (np.t ~* '\m[0-9]{1,6}\s+(n|s|e|w|north|south|east|west)?\.?\s*[a-z0-9 .''-]{2,40}\s(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace|trl|trail)\M') f_addrtxt,
  (np.t ~* '(\m(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|hwy|highway|pkwy)\M[^,;]{0,30}(&| and | at |/|@)[^,;]{0,30}\m(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|hwy|highway|pkwy)\M)|\mintersection of\M') f_inter,
  (np.t ~* '\mblock of\M|\m[0-9]{2,5} block\M|\mbetween\M.{3,40}\mand\M') f_block,
  (np.t ~* '\m(apn|parcel|pin|folio|tax ?(lot|map|id|parcel)|assessor)\M') f_parcel,
  (np.t ~* '(\mlots? [0-9a-z-]+.{0,60}\m(block|blk|subdivision|addition|plat|section)\M)|(\mT ?[0-9]+ ?[NS],? ?R ?[0-9]+ ?[EW]\M)|(\msec(tion)? [0-9]+\M)') f_legal,
  (np.t ~* '\m(ward|district|tract|zone|neighborhood|precinct)\M') f_dist,
  (np.cn is not null and btrim(np.cn)<>'') f_case,
  (np.name is not null and btrim(np.name)<>'' and np.name ~ '[A-Za-z]{3}') f_named,
  exists (select 1 from ptkeys k where k.rid=np.rid and k.sk=np.source_key) f_xkey_sk,
  exists (select 1 from ptkeys k where k.rid=np.rid and np.cn is not null and k.cn=np.cn) f_xkey_cn,
  (np.source_ref ~ '^https?://') f_url,
  (np.jur is not null and btrim(np.jur)<>'') f_jur
 from np left join st on st.z=np.zip),
g as (select f.*, case
   when f_addr then 'a_address_field' when f_addrtxt then 'b_address_in_text' when f_inter then 'c_intersection' when f_block then 'd_block_wording'
   when f_parcel then 'e_parcel_wording' when f_legal then 'f_legal_description' when (f_xkey_sk or f_xkey_cn) then 'g_key_exists_with_point'
   when f_dist then 'h_tract_district_ward' when f_jur then 'i_city_county_only' else 'j_nothing' end best from f)
select 'CTRL total no-point rows' k, count(*)::text v from np
union all select 'CTRL zips mapped to >1 state', count(*)::text from st where c>1
union all select 'CTRL no-point rows with unknown state', count(*)::text from g where state='(unknown)'
union all select 'CTRL sources with point rows (pos control, ptkeys)', count(distinct rid)::text from ptkeys
union all select 'S '||rid||'|'||state, concat_ws('|', count(*), count(*) filter (where f_url), count(*) filter (where up='record'), count(*) filter (where up='dataset'),
   count(*) filter (where f_addr), count(*) filter (where f_addrtxt), count(*) filter (where f_inter), count(*) filter (where f_block), count(*) filter (where f_parcel),
   count(*) filter (where f_legal), count(*) filter (where f_dist), count(*) filter (where f_case), count(*) filter (where f_named), count(*) filter (where f_xkey_sk), count(*) filter (where f_xkey_cn), count(*) filter (where f_jur),
   count(*) filter (where best='a_address_field'), count(*) filter (where best='b_address_in_text'), count(*) filter (where best='c_intersection'), count(*) filter (where best='d_block_wording'),
   count(*) filter (where best='e_parcel_wording'), count(*) filter (where best='f_legal_description'), count(*) filter (where best='g_key_exists_with_point'),
   count(*) filter (where best='h_tract_district_ward'), count(*) filter (where best='i_city_county_only'), count(*) filter (where best='j_nothing'))
 from g group by rid, state
order by 1;
```
Output columns: n|url|url_record|url_dataset|address field|address in text|intersection|block|parcel|legal|district|case number|named|key-with-point (source_key)|key-with-point (case number)|jurisdiction|then the ten exclusive best-route counts.
### QD (agreement of `app_projects` and `sites`, 6 ZIPs)
```sql
-- QD: agreement of app_projects with development_reports.sites on sample ZIPs (one ZIP per no-point source + one control)
with pick as (
  (select distinct on (registry_id) registry_id rid, zip from public.app_projects
  where record_kind='development' and lat is null and registry_id in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines')
  order by registry_id, zip)
  union all select 'control-no-null-rows', '97222'),
ap as (select p.zip, count(*) n, count(*) filter (where lat is null or lng is null) nullpt
       from public.app_projects p where record_kind='development' and zip in (select zip from pick) group by zip),
el as (select d.zip, e from public.development_reports d, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e where d.zip in (select zip from pick)),
sd as (select zip, count(*) filter (where not (e ? 'registry_id')) dev_sites,
  count(*) filter (where not (e ? 'registry_id') and (e->>'lat' is null or e->>'lng' is null)) dev_nullpt,
  count(*) filter (where not (e ? 'registry_id') and e->>'scope'='area') dev_area,
  count(*) filter (where not (e ? 'registry_id') and e->>'geo_precision'='jurisdiction') dev_jur,
  count(*) filter (where e ? 'registry_id') fac_sites from el group by zip)
select 'agree '||pick.rid||' zip '||pick.zip k, concat_ws('|','app_projects n='||ap.n,'ap null='||ap.nullpt,'sites dev='||sd.dev_sites,'sites null='||sd.dev_nullpt,'sites area='||sd.dev_area,'sites jur='||sd.dev_jur,'sites fac='||sd.fac_sites) v
from pick left join ap on ap.zip=pick.zip left join sd on sd.zip=pick.zip
union all
select 'sites element keys (sample, control ZIP 97222)', string_agg(k||':'||c, ', ' order by c desc) from (
  select kk k, count(*) c from el, jsonb_object_keys(e) kk where el.zip='97222' group by 1) s
union all
select 'sites scope/geo_precision values (6 ZIPs)', string_agg(concat_ws('/', coalesce(sc,'-'), coalesce(gp,'-'), n), ', ') from (
  select e->>'scope' sc, e->>'geo_precision' gp, count(*) n from el where not (e ? 'registry_id') group by 1,2) s;
```
Result `sites` scope/geo_precision over the 6 ZIPs: point/point 1,690 · area/- 221.
### QE (the live clamp, and the stored coordinates of five sample ZIPs)
```sql
select 'app_coord_outlier body' k, pg_get_functiondef('public.app_coord_outlier(double precision,double precision,double precision,double precision)'::regprocedure) v
union all
select 'sites coords '||rid||' zip '||zip, concat_ws('|','n='||count(*),'distinct pairs='||count(distinct (lat,lng)),
  'lat '||min(lat)||'..'||max(lat),'lng '||min(lng)||'..'||max(lng),'at 0/0='||count(*) filter (where lat=0 and lng=0),
  'equal anchor='||count(*) filter (where abs(lat-hl)<1e-6 and abs(lng-hn)<1e-6),
  'geo_precision='||string_agg(distinct coalesce(gp,'-'),','),'scope='||string_agg(distinct coalesce(sc,'-'),','))
from (
 select d.zip, e->>'source_registry_id' rid, (e->>'lat')::float8 lat, (e->>'lng')::float8 lng, d.home_lat hl, d.home_lng hn, e->>'geo_precision' gp, e->>'scope' sc
 from public.development_reports d, jsonb_array_elements(d.sites) e
 where d.zip in ('72002','59714','78666','91910','22025') and e->>'source_registry_id' in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines')) s
group by rid, zip
union all
select 'app_projects zip '||zip||' '||registry_id, concat_ws('|','n='||count(*),'null='||count(*) filter (where lat is null),'home '||max(d.home_lat)||','||max(d.home_lng))
from public.app_projects p join public.development_reports d using (zip)
where zip in ('72002','59714','78666','91910','22025') and registry_id in ('little-rock-permits','bozeman-building-permits','san-marcos-planning-cases','caltrans-sb1-projects','vdot-syip-approved-projects-lines') group by zip, registry_id;
```
Result (aggregates only): little-rock zip 72002 n=915, latitude 107,123.78..113,763.70, longitude 1,179,866.19..1,188,731.87, none at (0,0), none equal to the anchor; bozeman zip 59714 n=80, latitude 5,061,567.60..5,064,220.08, longitude 493,259.27..496,474.07; san-marcos zip 78666 n=283, latitude -6.15..29.95; caltrans zip 91910 n=58 in degrees; vdot lines zip 22025 n=14 in degrees.
### QF (why null: re-apply the stored clamp to `sites`)
```sql
-- QF: why is a row null in app_projects? Re-apply the stored clamp (public.app_coord_outlier) to the scope=point development sites
-- of every ZIP that holds a null-lat row, for the 12 sources that have any.
with zs as (select distinct zip from public.app_projects where record_kind='development' and (lat is null or lng is null)),
el as (
 select d.zip, d.home_lat hl, d.home_lng hn, e->>'source_registry_id' rid, (e->>'lat')::float8 lat, (e->>'lng')::float8 lng
 from public.development_reports d join zs on zs.zip=d.zip, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e
 where not (e ? 'registry_id') and e->>'scope'='point'),
c as (select *, public.app_coord_outlier(lat,lng,hl,hn) clamped,
  case when lat is null or lng is null then 'null_in_sites'
       when abs(lat)>1000 or abs(lng)>1000 then 'projected_looking(|v|>1000)'
       when lat not between 17 and 72 or lng not between -180 and -60 then 'out_of_range_degrees'
       when 3959*acos(least(1::float8,greatest(-1::float8,cos(radians(hl))*cos(radians(lat))*cos(radians(lng)-radians(hn))+sin(radians(hl))*sin(radians(lat)))))>100 then 'over_100mi_from_zip_centre'
       else 'in_range_near' end cls from el),
ap as (select registry_id rid, count(*) n from public.app_projects where record_kind='development' and (lat is null or lng is null) group by 1)
select 'CTRL zips with a null row', count(*)::text from zs
union all select 'CTRL clamped sites total (all sources, those zips)', count(*)::text from c where clamped
union all select 'CTRL app_projects null rows total', sum(n)::text from ap
union all select 'S '||ap.rid, concat_ws('|','app_null='||ap.n,'sites_clamped='||count(*) filter (where c.clamped),
  'projected='||count(*) filter (where c.clamped and cls like 'projected%'),'out_of_range_deg='||count(*) filter (where c.clamped and cls='out_of_range_degrees'),
  'over100mi='||count(*) filter (where c.clamped and cls like 'over_100%'),'sites_total_in_zips='||count(*),
  'proj lat '||coalesce(min(lat) filter (where cls like 'projected%')::text,'-')||'..'||coalesce(max(lat) filter (where cls like 'projected%')::text,'-'),
  'proj lng '||coalesce(min(lng) filter (where cls like 'projected%')::text,'-')||'..'||coalesce(max(lng) filter (where cls like 'projected%')::text,'-'))
from ap left join c on c.rid=ap.rid group by ap.rid, ap.n order by 1;
```
### QG (area-scope items by ZIP first digit; template, `d` = 0..9)
```sql
-- QG digit <d>: scope split of development sites in development_reports.sites, zip like '<d>%' (read by prefix, sequential)
with el as (
 select d.zip, e from public.development_reports d, jsonb_array_elements(case when jsonb_typeof(d.sites)='array' then d.sites else '[]'::jsonb end) e
 where d.zip like '<d>%'),
dv as (select zip, e->>'scope' sc, e->>'source_registry_id' rid, (e->>'lat') is null or (e->>'lng') is null nopt from el where not (e ? 'registry_id'))
select 'CTRL zips with a report prefix <d>' k, count(*)::text v from public.development_reports where zip like '<d>%'
union all select 'CTRL facility sites', count(*)::text from el where e ? 'registry_id'
union all select 'T scope='||coalesce(sc,'-')||' nopt='||nopt, count(*)::text from dv group by sc, nopt
union all select 'A '||coalesce(rid,'-'), count(*)::text from dv where sc='area' group by rid
order by 1;
```
Results per digit are summed above; the facility-item and report-row controls sum to 156,047 and 12,753.
### QH (30-row samples)
```sql
-- QH: 30 rows per no-point source (deterministic: lowest md5 of source_key). Prints the source id (source_key minus its 'class:registry:' prefix) and the record URL(s) only.
select 'H '||registry_id k,
  concat_ws(' | ', 'urls='||string_agg(distinct coalesce(source_ref,'-'), ' ; '), 'precision='||string_agg(distinct coalesce(up,'-'), ','),
    'ids='||string_agg(regexp_replace(source_key,'^[^:]*:[^:]*:',''), ', ' order by h),
    'with_address='||count(*) filter (where address is not null and btrim(address)<>'')||'/'||count(*)) v
from (select p.*, md5(source_key) h, p.provenance->>'url_precision' up, row_number() over (partition by registry_id order by md5(source_key)) rn
      from public.app_projects p where record_kind='development' and (lat is null or lng is null)) s
where rn<=30 group by registry_id order by 1;
```

## What was not measured

- The CRS of the Little Rock and Bozeman values (UNVERIFIED), and whether those layers' geometry holds a degree point.
- Whether a person opening any of the 600 sampled rows sees the address on the card (field presence only).
- How the 12-10 doc's 2,943,546 and 51,041 were measured (no method in the doc).
- Why `sites` development point items exceed `app_projects` rows by the gap stated in section 3.
- Whether source-attached area items could be located by any route.
- Whether stored points that read `outside` are wrong (a radius copy of a neighbouring ZIP's record is legitimate).

Files: `docs/audits/no-point-national-2026-12-11-sources.csv` (every source, location states and verdicts) and `docs/audits/no-point-national-2026-12-11-nopoint-routes.csv` (source × state × counts × routes, with the cause and the best route).
