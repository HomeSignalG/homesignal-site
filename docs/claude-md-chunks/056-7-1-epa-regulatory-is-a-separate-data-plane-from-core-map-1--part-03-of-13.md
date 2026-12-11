<!-- CLAUDE.md lines 4357-4498 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 3 of 13 -->
### ✅ THE EPA WRITE-GUARD JUDGES FRESHNESS BY THE FACILITY CLOCK (2026-09-27) — PARKED
SQL of record: **`docs/dev-epa-facility-clock-and-outcome.sql`**, spliced from the once-per-response
body (never retyped). Pinned by `test/dev-epa-facility-clock-and-outcome.test.mjs`. **Not applied.**
Do not re-apply `docs/dev-refresh-collect-once-per-response.sql` after this file: that body still
passes `d.refreshed_at` (the CORE clock) to `dev_epa_write_refused` and would restore the defect.
- 🔑 **REVERSE COUPLING IS CUT.** Step (e) now writes the EPA plane when core is withheld
  (same write-guard as step (d)). A shape-withheld row cannot iterate sites; it flags a
  stale nonzero count as unavailable. The 74 ZIPs that presented old facilities as current
  can recover, and they can no longer masquerade.
- 🔑 **MISSING `epa.ok` FAIL-CLOSES TO FALSE.** The audit's latent case G coalesced a missing
  key to `true`, so a payload with no `epa` object was treated as a healthy retrieval. Both
  `dev_epa_write_refused` and the `facilities_unavailable` third branch now use
  `coalesce(..., false)`. A genuine zero must carry `epa.ok=true`.
- 🔑 **THE 7-DAY FRESHNESS LIMB WAS READING THE WRONG CLOCK.** Development refreshes on a ~53 h
  sweep, so `d.refreshed_at` stayed inside 7 days forever and a genuine EPA zero could never
  replace a cached nonzero count. Measured 2026-09-27 (read-only): healthy EPA + zero + cached 12
  + core 1 h → refused; 6.9 d → refused; 7.1 d → accepted. `facilities_refreshed_at` was never an
  input. Live: **1,004** ZIPs had a fresh core, a facility layer older than 7 days and a nonzero
  count; **418** were older than 30 days.
- **The refusal predicate is unchanged** — only the clock that "fresh" consults moves. CORE GUARD 2
  still reads `d.refreshed_at`. An EPA failure still cannot block a core write.
- 🆕 **`development_reports.epa_last_outcome`** stores the per-ZIP `epa` object (`ok`, `radius_used`,
  `raw_rows`, `pre_cap`, `kept`, `reason`, `attempts`) plus `collected_at` / `response_id` /
  `write_refused` on every evaluated response — accepted in step (d), withheld/core-refused in
  step (e). `net._http_response` is temporary (1,590 rows at 00:36Z, **0** at 00:37Z). Without this
  column, source-zero / partial-scope / product-filtered / cap-hit are not instrumented.
- The engine now emits `pre_cap` (product-filtered count before `MAX_FACILITIES=40`) so a ZIP at
  exactly 40 can be told apart from a cap-hit after the next deploy.

### ✅ EPA PROBE HARVEST MATCHES THE INGEST ENVELOPE (2026-09-27) — PARKED
SQL of record: **`docs/epa-frs-probe-schema-align.sql`**, a CREATE OR REPLACE of
`epa_frs_probe_tick` only. Pinned by `test/epa-probe-schema-align.test.mjs`. **Not applied.**
`docs/epa-frs-probe-migration.sql` remains the table + original function + cron; do not
re-apply it after this file or the loose `"Results" and not "Error"` harvest returns.
- 🔑 **`{"Results":{}}` IS NOT HEALTHY.** The live probe called a body ok on HTTP 200 + the
  text `"Results"` + no `"Error"`. Ingest used to accept any 2xx and any parseable JSON.
  Both treated an empty Results object as a successful answer. The engine now schema-fails
  that shape; this file makes the probe fail it too. `ok` requires HTTP 200 AND `"Results"`
  AND (`"FRSFacility"` OR `"Facilities"`) AND no `"Error"`. Still text-matched, never
  jsonb-cast (FRS unescaped backslashes).
- Official FRS wraps in Results. A bare `{FRSFacility:[…]}` still counts as retrieval on
  ingest and still fails the probe. That split is deliberate: the probe asks the official
  envelope; ingest accepts the list it can use.
- Ingest `frsAt` now treats any status other than 200 as transient (was any non-2xx). A 204
  used to fall through to parse and become a schema miss or, before that, a silent zero.

### ✅ COMMUNITY ZIP TILE MATCHES MAP 1 ON AN UNKNOWN EPA COUNT (2026-09-27)
`lib/community-page.js` used the materializer's `regulated facilities` component score
alone. A refused EPA read with no stored markers (`overlay_unknown` /
`facilities_unavailable`) rendered as **"0 Regulated facilities"** — the same false
zero Map 1 already refuses. The strip now shows an em-dash on that flag, never
inferred from a zero, so a genuine rural empty still reads 0. Pinned by
`test/facilities-unavailable-copy.test.mjs`. Cache keys on `community.html` and
`scripts/gen_zip_pages.py` moved with the file.

### ⛔ PHASE 2 IS NOT DONE — EPA STILL DETERMINES COMPLETION AND INDEXABILITY
Do not assume the decoupling is finished. Still coupled, deliberately, pending a founder call:
- `app_refresh_zip`: `data_quality = (_nd+_nf+_nc)>0` and `indexable = … and (_ndp>0 or _nfc>=3)`
  — `_nf`/`_nfc` are EPA. **766 ZIPs are `pass` only because of EPA facilities; 1,004 are
  `indexable` with zero development records.**
- `app_coverage_states`: `facilities_only` is a CORE coverage state and CI pins it to `⇒ pass`.
- One `sites` jsonb still carries both planes (blocks "removable without a schema migration").
- ~~`Promise.all([devSites, facilitySites])` keeps EPA's 6-step radius back-off on the critical
  path.~~ ✅ **UNIT 4 IS MERGED AND DEPLOYED (v249, see below): the FRS ladder is CAPPED at
  45s+grace, not taken off the write.** The join still waits for both planes — a BOUND, not
  independence — until Unit 3 splits `sites`.

**Fixing these moves ~1,000 pages out of `indexable` — a truthfulness correction, but a visible
sitemap/robots delta. It is a founder decision, not autonomous work under the §3 standing grant.**

⛔ **DECIDED 2026-09-27 — THE FOUNDER REJECTED IT. EPA-only ZIPs STAY INDEXABLE.** Verbatim:
*"Do not unlist ~1,005 map pages just because they have plants and no new construction.
'Nothing is being built' is a valid answer. Those pages stay listed. This was the old Unit 1
idea; it is rejected."* The `_nfc >= 3` limb of `indexable` stays. Checked live the same day:
`app_refresh_zip` still carries it and none of Unit 1's markers; 11,696 of 12,722 ZIPs are
indexable. **Do not re-propose "EPA presence manufactures completeness" as a reason to
unlist a page** — a ZIP with regulated facilities and no new construction is an honest,
useful page, and its answer is "nothing is being built".
Full inventory + rule-by-rule verdict: `docs/epa-regulatory-decoupling-audit-2026-09-07.md`.

### ⛔ PHASE 2 · UNIT 1 IS REJECTED (founder, 2026-09-27) — built and parked 2026-09-07, never applied
The parked SQL now raises `PHASE 2 UNIT 1 IS REJECTED` as its first executable statement, so
running it changes nothing (pinned by checks 0/0b in its test; weakening the raise fails
them). The record below is kept as the dated receipt of what was proposed.
SQL of record `docs/epa-decouple-phase2-unit1-core-completion-markers.sql` (executable, atomic,
**not applied**), pinned by `test/epa-phase2-core-markers.test.mjs` (41 assertions, proven
load-bearing by six mutations). Production still stamps the old expressions; the sitemap,
robots and coverage states are untouched. Full record: audit §14.

- 🔑 **THE AUDIT'S OWN §10.2 RECOMMENDATION IS WRONG ON ITS `data_quality` HALF — do not
  implement it.** `data_quality` is not only a completeness claim, it is the **layout gate** in
  `lib/community-page.js` (`if (status !== 'pass')`), and the non-pass branch renders neither
  Development nor the *"Regulated facilities nearby"* section. Dropping `_nf` there would stop
  **766** pages rendering **real, sourced EPA facility records they hold today** and replace them
  with *"Coverage for this ZIP is being wired."* A page with public records claiming it has none
  is the same dishonesty this workstream exists to remove, reached from the other direction.
  **Unit 1 therefore leaves `data_quality` alone** and gives core its own EPA-free markers —
  `core_project_scan_status` (`not_scanned` · `projects_found` · `no_qualifying_projects_found`)
  and `core_records_present`, both computed from `_has_report`/`_nd`/`_nc` only.
- **What Unit 1 changes is `indexable`, and only `indexable`:**
  `((_nd+_nf+_nc)>0 and (_ndp > 0 or _nfc >= 3))` → `((_nd+_nc)>0 and _ndp > 0)`.
  Stored-stamp measurement: **11,704 → 10,699, −1,005, sole cause the `_nfc >= 3` limb on
  1,005 of 1,005, 0 pages newly advertised**, all 1,005 carrying a `development_reports` row.
  *(The "1,004" above was an estimate; −1,005 is exact.)*
- ⚠️ **NAME THE INSTRUMENT WITH THE NUMBER — two correct readings disagree by 463.** The 766
  comes from the STORED stamps (`component_scores`, one self-consistent row read). Recomputing
  the same question live from `app_projects`/`app_changes` returns **303**, and again later
  something else, because `app_changes` is deleted and reinserted per ZIP refresh and `_ndp` is
  stricter than `_nd`. The stamped read is the stable one.
- 🔑 **`_nd`, NOT `_ndp`, decides the scan status.** A ZIP with area-scope development records
  HAS projects — it just has none precise enough to pin. `no_qualifying_projects_found` there
  would be a §11 false negative; pin-precision is `indexable`'s question, not completeness's.
- **Community / Alerts pages are unaffected.** Their robots and sitemap entries come from
  **Rule F** at build time; `gen_zip_pages.py` fetches `indexable` and never reads it. The
  −1,005 is entirely Map 1 / development pages, which stay real, reachable and fully rendered.
- **Unit order is forced:** doing §3's `data_quality` half first would break the CI pin
  `legacy: populated/facilities_only => pass` (`scripts/verify-coverage-state.mjs:64`) by
  construction. Unit 1 leaves that pin true; reworking `facilities_only` is Unit 2, the
  `sites` split Unit 3, and taking EPA off `Promise.all` Unit 4.
- **Six comment sites describe the CURRENT rule and are deliberately untouched** until the
  apply, or the repo would document behaviour that does not exist yet: `gen_sitemap.py:6` and
  `:124`, `verify-development.mjs:140`, `gen_zip_pages.py:383`, `homesignalmap.html:1089`,
  `lib/community-page.js:70`.
- 🔑 **`_nc` IS CIVIC-ONLY BY ORDERING, NOT BY A FILTER — so a BACKFILL needs the filter the
  function never did.** `app_refresh_zip` deletes the ZIP's `app_changes` rows, inserts the
  civic ones, counts `_nc` at line 264, and inserts Local News at line 288. A backfill runs long
  after that ordering has passed. Measured: without `category <> 'Local News'`, **630 of 12,722
  ZIPs** would have been stamped `core_records_present = true` on Local News alone (12,308 vs
  the correct 11,678) — the 2026-08-02 "news is content, not coverage" defect reintroduced in a
  brand-new column. The corrected figure reconciles exactly with Unit 2's partition
  (11,678 + 766 + 278 = 12,722). Invariant `(e0)` raises if any row claims core records on news
  alone.
- ⚠️ **A PIN THAT NAMES THE STRING IT FORBIDS CANNOT ALSO SEARCH THE WHOLE FILE FOR IT.** The
  first pin for the above passed with the filter deleted, because the invariant mentions the
  same string in order to forbid it. Only the narrower pin failed, which is what exposed it —
  **scope a structural pin to the statement it is about.**
- 📌 **OPEN, deliberately unresolved: the area-scope shape.** Test case 4 models `{nd:3, ndp:0}`;
  production's area-scope population is `{nd:0, nc:N}` (an area-scope record materializes as an
  `app_changes` notice, never a development `app_projects` row), so such a ZIP reports
  `no_qualifying_projects_found` while `core_records_present` is true. Recorded as a printed
  SKIP in the test; **no new definition of `projects_found` was spliced.** Founder product call.

<!-- END chunk 3 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
