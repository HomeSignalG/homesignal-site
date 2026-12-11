# First-batch size mappings: decisions, coverage and dictionary findings (2026-12-04)

Founder decisions of 2026-12-04, applied by registry `size` blocks (this PR). 0 and null are "not stated" in every mapping
(`sources/size-field.ts`). The coverage gate is `test/size-mapping-gate.test.mjs`: a `size` block needs a receipt in
`docs/size-coverage/<registry_id>.json` showing at least 20% of the source's records with a usable value in a mapped column.

**What the share is.** Counted at the publisher by read-only count queries (homesignal-ingest `scripts/size_coverage.mjs`, run on a
GitHub runner; raw output `docs/size-coverage/runner-output-2026-12-04.jsonl`): non-null and greater than zero, inside the connector's
recency window where the entry sets one (DeKalb and Sioux Falls: 730 days). It is the publisher's dataset, not HomeSignal's stored subset,
and the connector's status buckets are not reproduced. A text column (DeKalb `squareFootage`) was counted by excluding '', '0', '00',
'0.0', '0.00', '0.000'. Re-measure on stored rows once a stored size field exists.

| Source | Column | Usable / total | Share | Source share (any mapped column) | Decision |
|---|---|---:|---:|---:|---|
| dekalb-county-building-permits | squareFootage | 12,407 / 25,655 | 48.4% | **48.4%** | **Mapped** (floor area). Passes the gate. |
| austin-subdivision-cases | proposed_no_of_lots | 9,418 / 15,381 | 61.2% | | **Mapped** |
| | proposed_no_of_units | 4,230 / 15,381 | 27.5% | | **Mapped** |
| | gross_site_area_acres | 6,746 / 15,381 | 43.9% | **78.5%** (all three) | **Out (founder, 2026-12-04):** the 30-row comparison with legal-description acreage was inconclusive (`docs/size-coverage/austin-subdivision-scope-check-2026-12-04.md`). Revisit only with corroboration. Not mapped. |
| austin-zoning-cases | gross_site_area_acres | 1,508 / 6,974 | 21.6% | 21.6% | **Not mapped.** Clears the gate, but the dictionary does not confirm project scope (below). |
| huntsville-building-permits | NumberOfUnits | 19,225 / 19,225 | 100% | 100% | **Unmapped (founder).** The dictionary does not confirm project scope; in 20 sampled permits the value is 1 every time, including 3 'Multi Apt' permits. |
| | BuildingSize | 6,410 / 19,225 | 33.3% | | **Not mapped**, same reason. |
| sioux-falls-building-permits | DwellingUnits | 1,667 / 26,356 | 6.3% | **6.3%** | **Held; fails the 20% gate.** |
| overland-park-building-permits | SquareFeet | 2,971 / 14,648 | 20.3% | **20.3%** | **Unmapped (founder, 2026-12-04).** Re-measured on stored rows: 20.2% of distinct permits but 16.4% of stored rows (ZIP copies), so it does not clear 20%. |
| | NumberUnits | 1,055 / 14,648 | 7.2% | | Held; fails the gate on its own. |

## What the data dictionaries say (read from the publishers, 2026-12-04)
- **austin-zoning-cases** (Socrata "Zoning Cases"): the column description of `gross_site_area_acres` is **empty**. The dataset description says
  only that the data "contains information about zoning cases submitted for review ... including case status, case number, proposed use,
  applicant, owner, and location." No attachments, no data-dictionary file. **Project scope is not confirmed.**
- **huntsville-building-permits** (ArcGIS layer): the layer description is empty; the service description reads "Map of locations issued
  building permits". The only definition-like text is the field aliases "Number of Units" and "Building Size". No item description. **Project
  scope is not confirmed.** (In 8 sample rows every permit has 1 unit.)
- **austin-subdivision-cases**: `proposed_no_of_lots` "Proposed number of lots", `proposed_no_of_units` "Proposed number of units",
  `gross_site_area_acres` "Area in acres" (whose area is not said; scope `project` is the founder's decision, with the sample evidence
  recorded in the receipt).
- **dekalb-county-building-permits**, **sioux-falls**, **overland-park**: no field definition published. Layer text only
  (Sioux Falls: "Point locations of all residential and commercial building permits"; Overland Park: "Includes all BLD cases with a status of Issued, TCO, or Complete/Finaled in the past two years").

## DeKalb: stored-record share, measured on a sample (2026-12-04)

Read-only dry-run on a GitHub runner (homesignal-ingest `size-discovery`, run 47447009403, `scripts/size_backfill_dryrun.mjs`), against **1,500 stored
DeKalb keys (19,628 stored rows)** read back from the publisher by case number:

| | Permits | Share | Stored rows | Share |
|---|---:|---:|---:|---:|
| Would receive a size (`sqft`) | 845 | **56.3%** | 11,017 | **56.1%** |
| No stated value | 655 | 43.7% | 8,611 | 43.9% |
| Not found at the publisher | 0 | | 0 | |
| Rejected by the scorer | 0 | | 0 | |

- **Publisher-side share: 48.4%** (12,407 of 25,655 records in the 730-day window, table above). The stored-sample share (56.3% of permits) is higher.
  They are different populations (all publisher records in a 730-day window against 1,500 stored keys in three key slices), so they need not match; the
  reason for the gap was not measured.
- **The sample is contiguous key slices, NOT a random sample.** Three pages of 500 distinct `source_key`s, each a keyset range: the lowest 500 keys
  (3067973-3162441), the next 500 (3162443-3163618) and the highest 500 below the 4-prefix (3191353-3192433). Not drawn: keys 3163619-3191352 and the four
  keys starting with 7 or 9. The shares above describe those slices only, not the whole stored table, and no table-wide count was taken.
- The key lists were fingerprint-checked page by page against the database before the run; the committed list is homesignal-ingest
  `data/size_stored/dekalb-county-building-permits.json`.

## What this PR does not do
- No database write, no migration, no deploy. The registry blocks and the connector change take effect only when this merges and the
  edge function is deployed.
- A record now carries `size` in the report-sites payload, but nothing stores it. CORRECTION 2026-12-04: `public.app_projects` DOES have a
  column called `size`, but it is a legacy **text** column, null on every row (pg_stats null_frac = 1; 0 of 479 rows in the 2026 shipped-corpus
  measurement), still written as NULL by `app_refresh_zip` and read for display by `lib/data.js` and `development.html`. It is not reused.
  The new column is `stated_size` (jsonb), parked in `docs/app-projects-size-column.sql`; nothing reaches the quality-of-life score until
  that column and a materializer change exist (separate, approved database changes).
- `app_projects.size` (text) is a legacy column that is unused and must not be written. The new value goes in `stated_size`.
- Connectors other than Socrata and ArcGIS do not read `size`; the gate refuses a `size` block on any other platform.
