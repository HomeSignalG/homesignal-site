# Colorado ZIPs 80033 and 80465: status and add (2026-12-07)

Both ZIPs were found to have no page. Both are real, active, standard ZIPs in Jefferson County, so both are added
the founder's way (workbook first, then registry seed). Nothing here is applied to production.

## Evidence (each line was measured 2026-12-07)

| Check | 80033 Wheat Ridge | 80465 Morrison | Source |
|---|---|---|---|
| In the live registry | no | no | read-only `db-read` run 47872672959: registry 12,751 rows, md5 `fbceba1d42bf56cc59e3d434761b396d`, neither ZIP present, 0 communities claim either |
| USPS type, active | STANDARD, active | STANDARD, active | `zipcodes` 3.0.0 |
| USPS city / county | Wheat Ridge (acceptable: Denver) / Jefferson County | Morrison / Jefferson County | `zipcodes` 3.0.0 |
| Census ZCTA exists | yes, AREALAND 21,601,077 m2 | yes, AREALAND 112,442,350 m2 | TIGERweb `PUMA_TAD_TAZ_UGA_ZCTA` layer 1, HTTP 200 |
| In `geo.zcta_boundary` | yes | yes | `db-read` run 47873039747 |
| County share of the ZCTA polygon | Jefferson 100.0000% (Denver 0.0000%) | Jefferson 100.0000% | polygon intersected with TIGERweb `State_County` layer 1 (longitude scaled by cos latitude) |
| USPS point inside its ZCTA | yes (39.774, -105.0962) | yes (39.6125, -105.1746) | point-in-polygon against the TIGERweb polygon |
| Places (`geo.zcta_place_overlap`) | Wheat Ridge city 90.05%, Arvada city 2.02% | Dakota Ridge CDP 4.98%, Morrison town 3.67%, Lakewood city 3.67%, Indian Hills CDP 0.90% | `db-read` run 47872672959 |

USPS county equals the Census majority county for both, so neither is a hard case (`scripts/zip_request_plan.py` would
also build both). Both go under the existing Jefferson County root (`jefferson-county-co`, 11 ZIPs today).

## Why this is not the Tab 14 queue

The queue (`docs/zip-request-autobuild.sql`, `scripts/zip_request_plan.py`) builds only a ZIP somebody requested through
the coverage modal. Nobody requested these two, so the queue would never reach them. The manual path
(`add_gold_master_zips.py` from a manifest) is the documented route for "a ZIP nobody requested", and is what 80021 used.
The two ZIPs are therefore not recorded in `zip_request_builds`.

## The count: the brief's 12,747 -> 12,749 is wrong; it is 12,751 -> 12,753

The live registry is 12,751 (read above), and the Gold Master `MANIFEST.json` `zip_rows` read 12,751 before this change.
Arithmetic: 12,745 (2026-11-11) + 78521 + the four BOLO ZIPs (80026, 80027, 80310, 80021) + 52638 (queue-built) = 12,751.
After: 12,753.

## Changes

* homesignal-ingest (workbook, first): `data/local_news_gold_master/added_zips_2026-12-07_jefferson_80033_80465.json`,
  the workbook (`add_gold_master_zips.py --apply`, then `restate_gold_master_totals.py --apply`,
  `build_local_news_registry.py`), `MANIFEST.json` (`zip_rows` 12,753; `CANONICAL_ZIP_N` reads it), `source_registry.csv`,
  `adapters/local_news_registry.json`. Endpoints are the five Jefferson County ZIPs' own (NWS CO, Denverite, Colorado Sun,
  Jeffco Transcript, Denver Post sitemap); no new publisher.
* homesignal-site (this PR): `docs/colorado-zip-expansion-80033-80465-2026-12-07.sql` (registry rows, two `level=zip`
  pages under Jefferson, root `zip_codes`, guard self-test 12751 -> 12753; fails closed on the live 12,751 fingerprint),
  and the `verify-zip-universe` default baseline.
* The other count checks are floors (`>= 12745`: production-environment C1b, `gen-gov-notice-coverage`, its tests) and do
  not move. `verify-zip-universe` had a stale default and was already failing daily (12,746 expected, 12,751 live, run
  47767968345); its baseline is now 12,752 (everything hand-added) plus queue-built ZIPs = 12,753 after the apply.

## Order

1. Merge the homesignal-ingest PR (workbook). Its daily plane refresh refuses any registry count other than the
   manifest's, so do not leave a gap: apply the seed the same day.
2. Apply `docs/colorado-zip-expansion-80033-80465-2026-12-07.sql`.
3. Build each page's development report (`get-address-report` with the USPS centre inside the ZCTA) and run
   `app_refresh_zip`, as the seed's footer says.
4. Merge the site PR (the `verify-zip-universe` baseline is correct only once step 2 is done).
