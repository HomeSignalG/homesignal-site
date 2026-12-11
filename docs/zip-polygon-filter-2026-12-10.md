# Polygon filter before storing: live-fetch dry run, SRID/boundary proof, fail-closed rules, notify-path check (2026-12-10) — DRAFT, FLAG OFF, NOTHING TURNED ON

**This change decides ZIP membership by the polygon boundary only.**

Status: this document accompanies #3312 (`sources/polygon-filter.ts`). It was written by a second session that had built a competing version; the founder chose #3312 and asked for
the live-fetch dry run, the per-connector SRID test, the PostGIS boundary suite and the fail-closed rules to be ported into it. **The flag ships OFF and is not set anywhere. Nothing was
deleted, deployed or enabled, and no database write was made.** Cleanup of rows already stored is **blocked** (§9).

## 1. What this adds on top of #3312

| file | what |
|---|---|
| `sources/polygon-filter.ts` | **refuses `*`** (and any wildcard): a per-ZIP allowlist only, default off; no-point rows are reported **with a reason**; an unknown verdict from the database is an error (fail closed), never a silent "no point" |
| `scripts/zip-polygon-dry-run.mjs` | the live-fetch dry run (§4) |
| `test/zip-polygon-filter.test.mjs` | `*` is refused (10 checks), reasons, unknown verdict, mixed `not_measured`, `no_coordinates` (sections 1g2 and 11) |
| `test/zip-polygon-filter-srid.test.mjs`, `test/zip-polygon-dry-run.test.mjs` | per-connector SRID/type; the dry run's table, read-only SQL, null geocoder and fetch guard |
| `test/zip_polygon_filter_pg/` + `zip-polygon-filter-suite.yml` | boundary points, SRID/type and no-polygon on a disposable PostGIS (runs in CI; not runnable in the authoring sandbox) |

## 2. The flag: a per-ZIP ALLOWLIST, never global (changed from #3312's first version, which accepted `*`)

| secret (function secrets only; nothing in a request body is read) | meaning |
|---|---|
| `ZIP_POLYGON_FILTER_MODE` | `off` (default, also unset or anything unknown), `dry_run`, or `on` |
| `ZIP_POLYGON_FILTER_ZIPS` | five-digit ZIPs only. **`*` and any wildcard are refused**: the ZIP is treated as not listed and the reason says so. A token that is not exactly five digits is ignored (a typo narrows, never widens). |

Flag off: nothing is reached and the response has no `polygon_filter` key. It is independent of `ZIP_SCOPE_BOUNDS_MODE`.

## 3. Behaviour when the flag is on for a ZIP (as built in #3312, with the fail-closed additions)

| record | `on` | `dry_run` |
|---|---|---|
| point inside the polygon, boundary included | kept | kept (reported `would_store`) |
| point outside the polygon | **dropped** | kept (reported `would_drop`) |
| ZIP has no polygon (any verdict `not_measured`) | **stops, HTTP 422, nothing stored** | reported `no_polygon`, rows unchanged |
| no usable point | **dropped**, with a reason | kept, reported with its reason |
| membership cannot be known (RPC error, wrong-length answer, **an unknown verdict**) | **stops, HTTP 503, nothing stored** | reported `membership_error`, rows unchanged |

No-point reasons (`polygon_filter.no_point_reasons`, per source): `no_point_in_source` (the connector emitted `geo_precision: jurisdiction`), `null_coordinates`,
`non_numeric_or_non_finite_coordinates`, `null_island` ((0,0)), `anchor_stand_in` (the point is only the report's own anchor). Community-chain items and the EPA plane are untouched.

Known limit: the test is on each record's stored **point**, the same point Map 1's reader tests. A line or polygon project whose pin is outside the ZIP but whose geometry crosses
it is judged by its pin.

## 4. The dry run: `scripts/zip-polygon-dry-run.mjs`

Fetches one ZIP's candidates through the **shipped** connectors (legacy radius scope, no widening), classifies each point, and prints one table per source.
It writes nothing, at every layer:

- **network**: a guard allows only GET, and POST only to a `.../query` URL; anything else throws.
- **geocoder**: replaced by a function that returns `null` and counts the call, so no cache row can be written. A record that needed a geocode is not a candidate
  (the connector quarantines it); the run reports the count.
- **database**: membership is decided by the canonical SQL in a **read-only** session. `--psql` runs it under `default_transaction_read_only=on` and `BEGIN READ ONLY`,
  after proving the session refuses a write. `--emit-sql` prints the statement, which starts with `set local transaction_read_only = on;`, so a person can run it in a
  read-only tool and feed the answer back with `--verdicts`.
- **files**: only the `--out` directory.

## 5. Dry-run results (2026-12-10, live publishers, canonical SQL on production, read-only; nothing written)

Candidates were fetched live from the publishers (6 requests for 97222, 4 for 60628; hosts `www.portlandmaps.com`, `gis.odot.state.or.us`,
`data.cityofchicago.org`, `services2.arcgis.com`; 0 geocoder calls). Membership came from `public.zip_scope_members` inside `set local transaction_read_only = on`.

**ZIP 97222 (Clackamas County OR; polygon: yes)** — 209 candidates fetched (218 are stored today; the difference is time).

| source | candidates | inside | outside | no point (reason) | no polygon | would store |
|---|---|---|---|---|---|---|
| portland-building-permits | 148 | 0 | 148 | 0 | 0 | 0 |
| portland-commercial-construction-permits | 15 | 0 | 15 | 0 | 0 | 0 |
| portland-commercial-demolition-permits | 14 | 0 | 14 | 0 | 0 | 0 |
| portland-neighborhood-contact-applications | 13 | 0 | 13 | 0 | 0 | 0 |
| oregon-dot-stip-projects | 5 | 2 | 3 | 0 | 0 | 2 |
| oregon-dot-stip-projects-lines | 14 | 2 | 12 | 0 | 0 | 2 |
| **total** | 209 | 4 | 205 | 0 | 0 | 4 |

All 190 City of Portland permits are outside the polygon: 182 lie north of its top edge (45.4633) and 8 lie west or east of it at latitudes within the ZIP's range.

**ZIP 60628 (Cook County IL; polygon: yes)**

| source | candidates | inside | outside | no point (reason) | no polygon | would store |
|---|---|---|---|---|---|---|
| chicago-building-permits | 291 | 154 | 137 | 0 | 0 | 154 |
| idot-annual-program-bridges | 16 | 6 | 10 | 0 | 0 | 6 |
| idot-annual-program-construction | 11 | 0 | 11 | 0 | 0 | 0 |
| cook-county-il-highway-construction-program | 1 | 0 | 1 | 0 | 0 | 0 |
| **total** | 319 | 160 | 159 | 0 | 0 | 160 |

Stored today (same read-only session): 97222 218 rows, 5 inside, **213 outside**, 0 no-point; 60628 318 rows, 161 inside, 157 outside, 0 no-point. The live fetch and the stored
rows agree to within the time between them.

**Rerun, 2026-12-10, `--state OR`** (the pilot's state as the registry and `communities` write it): the live fetch returned the same 209 candidates in the same order (the classification SQL is byte-identical to the first run, so the first run's read-only verdicts apply): 4 inside, 205 outside, 0 no point, same table as above. A first attempt had passed `--state Oregon`, which matches no coverage entry and fetched nothing; the registry's states are two letters.

### No-point rows
Neither pilot has any, and Oregon has none stored (38,445 development rows over 121 ZIPs: 0 with a null coordinate, 0 at (0,0)). Nationally 51,041 of 2,943,546 stored
development rows have no point: `little-rock-permits` 49,821, `bozeman-building-permits` 1,042, `vdot-syip-approved-projects-lines` 105, `caltrans-sb1-projects` 37,
`hdot-active-design-projects` 15, `san-marcos-planning-cases` 9. **With the flag on for a ZIP, a no-point row is not stored** (reason `no_point_in_source` or
`null_coordinates`), because its membership cannot be shown. Their behaviour is pinned by test 4a–4d, not by a pilot.

### ZIPs without a polygon
**706 of 12,753 registry ZIPs have no polygon.** Under #3312 a ZIP on the allowlist with no polygon is **refused with HTTP 422 and nothing is stored** in `on` mode. Today **689 of those 706 carry 168,204 stored
development rows** (`austin-zoning-cases` 37,608, `chicago-building-permits` 30,214, `dallas-specific-use-permits` 22,533, `massdot-highway-projects` 20,258,
`txdot-projects-info-all` 16,898, …). **Do not put any of them on the allowlist** until the question in #3295 (a derived boundary for ZIPs with no Census polygon) is decided.
**Oregon: 201 ZIPs (every registry ZIP that a community lists in Oregon, all 97xxx), 201 have a polygon, 0 do not.**

## 6. SRID, type and the boundary point

- **Polygons**: `geo.zcta_boundary.geom` is `geometry(MultiPolygon, 4269)`; production read 2026-12-10: 33,791 rows, `ST_MultiPolygon` / SRID 4269 only.
- **Points**: every connector hands the engine plain lat/lng degrees; the one membership function builds `ST_SetSRID(ST_MakePoint(lng, lat), 4269)`. NAD83 (4269) vs WGS84 (4326)
  differ by about 1 m over the United States; this is a label, not a reprojection (documented in `docs/zip-scope-bounds-runbook.md` §1).
- **Per connector** (`test/zip-polygon-filter-srid.test.mjs`): ArcGIS (243 entries) always sends `outSR` (default 4326) and **no registry entry overrides it**; the
  county-cases parcel layer sends `outSR=4326`; Carto reads `ST_Y/ST_X` of `the_geom` (4326) with no transform and its only geometry column is `the_geom`; Socrata, CKAN and CSV pass
  numeric lat/lng; TDLR/TABS points come from the Census geocoder. No connector contains `ST_Transform`, proj4, 3857, 102100 or an EPSG code.
- **A point exactly on the boundary (production, read-only, ZIP 97222's own ring, 622 vertices):** every vertex is a member under both the canonical function and `ST_Covers`
  (622 / 622, 0 disagreements); 621 edge midpoints computed in floating point: 325 in, 296 out, **0 disagreements**; 4,976 points 1e-6 degrees from the vertices in 8 directions:
  2,517 in, 2,459 out, **0 disagreements**. (A first probe that passed doubles through `jsonb_build_array` lost the last bit and looked like a disagreement; the engine sends the
  shortest-round-trip decimal text, which is exact. The CI suite sends exact decimals.)
- **CI** (`zip-polygon-filter-suite.yml`, disposable PostGIS, the shipped SQL): every vertex and every edge midpoint is a member, 1e-9 degrees outside is not, 1e-9 inside is,
  `ST_Covers` equals the canonical verdict over a grid that includes the boundary, SRID/type match, no polygon → `not_measured`.

### Is 97222's polygon the right ZCTA?
Yes. Compared with the live Census TIGERweb 2020 ZCTA layer, `ZCTA5 = '97222'`: one ring, **622 vertices** in both; bounding box identical to 1e-8
(-122.660979, 45.420466, -122.576295, 45.463332); the sum of x, the sum of y and the position-weighted sum of x over every vertex are **equal to four decimals**
(-76268.1748, 28266.9823, -23757996.664). The polygon is valid, 8.93 sq mi, in Clackamas County (community rows "Portland (97222)" and Clackamas County); its
centre point and the `zipcodes` v3 pin (45.4373, -122.6147) are both inside it. **So the 213 outside rows are outside the correct ZCTA, not the result of a wrong polygon.**
They are the City of Portland's permits (and ODOT projects) within 3 miles of the pin that lie in neighbouring ZIPs.

## 7. Choice of the second pilot: 60628 (Chicago IL, `chicago-building-permits`)

Criteria, stated before choosing: (1) a **Socrata** or CSV source, so the run exercises a connector family other than Portland's ArcGIS; (2) **another state**; (3) a source that
supplies its own coordinates through a `within_circle` radius scope (so the filter matters); (4) the ZIP has a polygon and is a real street ZIP, not a PO box; (5) a
**moderate, mixed** result so both outcomes are tested (stored today: 318 rows, 161 inside, 157 outside); (6) a few hundred rows, so the whole run is reviewable; (7) not the Denton
canary ZIPs and not 76258. Austin zoning ZIPs were not chosen (the same 561-row set repeats across many ZIPs that have no polygon, and the rest hold up to 785 rows); Cambridge ZIPs were
not chosen (mostly outside); San Diego (CSV) is a candidate for a later run.

## 8. Tests

| test | what it proves |
|---|---|
| `test/zip-polygon-filter.test.mjs` | #3312's original checks plus: `*`, `97*`, `97222,*`, `?` and `9722?` are all **refused** in `on` and `dry_run` even for a ZIP that is also listed; every no-point row has its reason; an unknown verdict stops `on`; any `not_measured` verdict means no polygon; `no_coordinates` is never a member. 4 deliberate breaks (wildcard allowed, `*` = all ZIPs, unknown verdict accepted, reasons dropped) each fail it |
| `test/zip-polygon-filter-srid.test.mjs` (22 checks) | §6, per connector |
| `test/zip-polygon-dry-run.test.mjs` (19 checks) | the table, `--out` required, read-only SQL emitted, nothing written outside `--out`, the fetch guard, the null geocoder |
| `test/zip_polygon_filter_pg/` + `zip-polygon-filter-suite.yml` | the boundary, SRID/type and no-polygon checks on a disposable PostGIS (runs in CI; not runnable in the authoring sandbox) |

## 9. Cleanup of rows already stored is a separate step — NOT done, and BLOCKED

Turning the flag on changes what the **next fetch** returns. It does not by itself remove rows already stored. **What the next refresh does to the stored rows is UNVERIFIED.**
From the live `app_refresh_zip` text (read 2026-12-10, not run): it rebuilds `app_projects` from the cached `sites`, and a row of the ZIP whose `(source_key, source_seq)` is not in
that refresh's expected set is deleted, except rows referenced by `property_company_roles`, `project_facility_refs` or `identity_conflicts` (the runbook §4 describes the same
behaviour for the widening). Whether `dev_refresh_collect` stores a smaller result as a normal refresh, what happens to a ZIP whose filtered result is empty (the CORE GUARD 2 rule keeps
a stored row against an empty replacement), and the N5 serving lag are **not tested**. A canary must measure it before any claim.

### Read-only deletion simulation (97222 and 60628), what was checked and what it shows
Everything below was read with `set local transaction_read_only = on`. **Nothing was run that deletes.**

| what would go (stored rows outside the polygon) | 97222 | 60628 |
|---|---|---|
| stored development rows | 218 | 318 |
| inside the polygon (stay) | 5 | 161 |
| outside (would go) | 213 | 157 |
| no point / no polygon | 0 / 0 | 0 / 0 |
| of the 213 / 157, kept because referenced by `property_company_roles`, `project_facility_refs` or `identity_conflicts` | 0 | 0 |
| ledger projects (`dev_change_project`) for those keys | 198 | 155 |
| existing ledger events (`dev_change_event`) for those keys | 311 | 158 |
| `social_posts` in the ZIP / about those rows | 0 / 0 | 0 / 0 |
| `email_deliveries` for the ZIP's social posts | 0 | 0 |
| `app_changes` in the ZIP (Government & civic / Local News / Planning & zoning) | 14 (6/2/6) | 26 (10/10/6) |

**No ledger event can come from a deletion**, and the simulation shows it on the data:
- `dev_change_event.event_type` is constrained to `first_detected`, `status_changed`, `source_record_updated`. **There is no `removed` type.**
- Events are written only by `dev_change_observe_zip`, and only for a row that is *present* in `app_projects` and new or changed against `dev_change_project`.
- The ledger tables are not touched by a deletion: no foreign key points at them from `app_projects`, no trigger on `app_projects` or `app_changes` deletes, and `dev_change_event` is immutable
  (`dev_change_event_no_update_delete`, `dev_change_event_no_truncate`).
- Simulating the observer over the rows that would **stay** (`dev_change_fp(dev_change_facts(row))` against `dev_change_project.facts_fp`): 60628: 0 would be `first_detected`, 0 changed;
  97222: 0 `first_detected`, 1 changed (a change pending **today**, with or without any deletion). The rows that would go carry 0 / 0 (60628) and 0 / 10 (97222) pending. So the
  deletion can only *remove* pending observations, never add one.

### Everything checked for a path that can notify a user
**Tables**: `app_projects`, `app_changes`, `development_reports`, `app_community_meta`, `app_zip_source_ids`, `identity_conflicts`, `project_facility_refs`, `property_company_roles`
(the three cascade tables), `dev_change_event`, `dev_change_project`, `dev_change_recovery`, `dev_change_run`, `dev_change_scope_ready`, `dev_change_source_baseline`,
`dev_change_zip_cursor`, `dev_change_copy_conflict`, `email_deliveries` (item types in the table: `alert` 214, `meeting` 347, `social_post` 49 — nothing references a project),
`social_posts`, `property_watch`, `property_watch_seen`, `app_watchlist_items`, `emerging_watchlist`.
**Triggers** on those: `app_projects_facility_lifecycle_guard_trg` (insert/update of a facility row only), the `enforce_canonical_zip` triggers, `dev_reports_generation_receipt_trg`,
`trg_development_reports_dc_zip_membership`, `dev_change_event_no_update_delete` / `no_truncate`; **none fires on a delete from `app_projects` or `app_changes`**. DDL event triggers: six, none data-related.
**Functions**: every function in `public`/`geo`/`preservation` that reads `app_projects` or `dev_change_event` **and** calls `net.http_*`, inserts into `email_deliveries`/`social_posts` or calls `pg_notify`: **none**.
**Scheduled jobs (38)**: all read. The ones that can reach a person are `property-watch-run` (every 10 minutes → edge function `run-property-watch`, Resend email), `homesignal-digest-5pm-et` (digest),
`bluesky-publish-dispatch` and `bsky-*` (social), `saleshandy-sync-daily`; the data jobs that touch the stored rows are `app-content-refresh`, `dev-reports-rolling-refresh`, `dev-change-observe`,
`n5-generation-dispatch`, `app-project-pick-refresh`. **Queues**: `dev_refresh_inflight`, `dc_geocode_queue`, `gn_mtgsrc_remat_queue`, `billing_complimentary_pending`, `net.http_request_queue`.

### The ingest repository, read-only (homesignal-ingest `5bd8df0`, read 2026-12-10; nothing run)
| path | what it reads | what it can do | connected to a deletion? |
|---|---|---|---|
| `digest.py` (the 5 PM digest, hourly cron `homesignal-digest-5pm-et`) | `alerts`, `meetings`, `email_deliveries`, `digest_recipients`, `user_subscriptions`, and, for the MAPS email, **published** `social_posts` (`post_text` word for word, bound to `social_posts.zip`) | sends email | **No.** It never reads `app_projects`, `app_changes` or `dev_change_event` (the only mentions of `app_refresh_zip` in it are comments). A MAPS email carries a published post as it was written; removing a project row changes no post and creates no email. |
| `bluesky/generate-maps.mjs` (`bluesky-generate-maps.yml`; schedule `17 11 * * *`, work every 4th day; dispatch is dry by default) | `app_projects` | inserts `social_posts` with `status='draft'`; its own header: it **never approves, schedules or posts** | **Indirectly only:** a smaller `app_projects` set means different drafts, and a draft needs the founder's approval in the Acquisition Dashboard. Not a notification. |
| `bluesky/publish-worker.mjs` | `social_posts` with `status='approved'` only | posts to Bluesky | No. |
| `scripts/send_maps_draft_preview.py` (`maps-draft-preview.yml`, dispatch only) | named drafts | emails the founder's one test address | No (manual). |
| `refresh-development-seo-plane.yml` (05:30 and 17:30 UTC) | the development plane | search-engine freshness notice (IndexNow) | A ZIP's page text changes when rows go. That is a search-engine notice, not a user notification. |
| `ingest.py` | writes alerts/meetings | n/a | Mentions `app_changes` only in comments about rows its own cleanup hides. |

Existing posts about projects that are not in `app_projects` any more are common already and harmless: of 415 `MAPS` posts, the project row is already **missing for 3 of 3 approved, 6 of 127
drafts, 17 of 126 published and 32 of 159 skipped**, because the refresh deletes rows routinely. Five published and fourteen skipped posts are about a row whose point is outside its own ZIP's polygon.
None of those posts changes when a row goes.

**Result: no path found by which deleting these rows notifies anyone.** The one path that emails people about development records is Property Watch (edge function `run-property-watch`), and it is
driven only by `dev_change_event` rows (three types, no `removed` type) for projects in the stored report's nearby set; a row that disappears yields no event. The digest and the MAPS email, now read in
the ingest repository, do not read `app_projects` at all.

**Deletion stays BLOCKED anyway**, because the founder asked for it to stay blocked until this check was done and because the next-refresh behaviour is still UNVERIFIED (above). The ingest check removes
that blocker; it does not lift the block. A cleanup needs its own "go", and a one-ZIP canary that measures what the next refresh really does (including the Property Watch run that follows it) before any claim.

## 10. Not done, on purpose
- The flag is not set; no allowlist exists; `get-address-report` was not deployed (a deploy of `main` carries this code with the flag off).
- No refresh, no cleanup, no delete, no canary. The planned canary order in #3306 (76258, 76247, 76227, 97222) is untouched, and this PR does not name 76258.
- The widening (`ZIP_SCOPE_BOUNDS_MODE`) is not changed. Filtering without widening drops outside rows and also cannot recover a polygon member the radius missed; the two are separate decisions per ZIP.
- No change to Map 1, to N5, or to any database object.
