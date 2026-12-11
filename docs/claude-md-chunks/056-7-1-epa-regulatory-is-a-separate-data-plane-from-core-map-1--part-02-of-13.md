<!-- CLAUDE.md lines 4229-4356 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 2 of 13 -->
### Two standing answers this build paid for
- 🔑 **ADDING A COLUMN A HOT-PATH FUNCTION MUST MAINTAIN IS ONE MIGRATION, NOT TWO.** Part 1
  (column + backfill) landed 14:25:50Z and part 2 (the writer) 14:26:57Z; `dev-reports-rolling-
  refresh` runs `*/2`, so its 14:26:00Z tick ran the OLD function in the 67-second gap and
  advanced `refreshed_at` while leaving the new clock at its backfill value. 6 rows.
  **It surfaced as ONE row** failing a table-wide invariant ("overlay held BUT facilities = 0",
  which the split makes structurally impossible) — a count of 1 against 12,722 is exactly the
  anomaly size that gets rounded away. Repaired scoped BY TIME (the two migration versions), so
  the 42 genuine refusals could not be touched; the repair migration raises on collateral damage.
  Control: **0** rows with a behind clock BEFORE the window, which is what proves the backfill
  itself was right.
- 🔑 **NEVER `create table as` A COHORT IN `public`.** `epa_split_probe_20260907` inherited the
  project's default grants and landed **RLS-disabled with `anon` holding `arwdDxtm`** — anon-
  readable AND WRITABLE through PostgREST, the `page_cache` posture this file flags as a defect,
  for a diagnostic with no consumer. Dropped; its findings live in the parked SQL. A cohort that
  will be summarised into a doc should be TEMP or doc-only; one that must persist (the
  gov-notices `gn_*_cohort_*` tables) gets RLS, no anon grant, and a named owner and expiry in
  the same commit.

### ⚠️ PHASE 1 WAS REVIEWED AND THREE DEFECTS IN IT WERE FIXED (PR #1102)
Do not read the Phase 1A/1B sections above as the whole story — they describe the FIRST build.
- 🔑 **A PARKED MIGRATION THAT IS MOSTLY COMMENTS IS NOT A MIGRATION.** The first
  `docs/epa-decouple-phase1b-split-write.sql` reproduced step (d) as a COMMENT. Replaying it
  added the column and skipped the writer — permanently recreating the 67-second hazard the same
  file documents, while looking complete. It is now one executable atomic script (column +
  backfill + predicate + the FULL `dev_refresh_collect` body + repair + invariants), and the
  structural tests read EXECUTABLE statements only.
- 🔑 **THE PARKED BODY NOW LEADS PRODUCTION BY TWO FIXES, AND THAT IS RECORDED IN THE FILE.**
  Live is md5 `bccdb1149f85cc71d31f5e949cb9e47e`. Parity was PROVEN rather than asserted:
  normalizing both bodies and removing the two fixes from the parked copy reproduces live
  exactly (`1f75eb3d5a0205a908ff5e01dcf4d4a5`, 139 lines, both sides). **Apply the file and
  re-record the md5 before any release.**
- 🔑 **A NON-ARRAY `sites` PAYLOAD KILLED THE WHOLE TICK.** `jsonb_array_elements` raises 22023
  and aborts the statement for every ZIP in the 20-minute window, re-failing every 2 minutes.
  The split introduced it (the old code never iterated the payload). Guard:
  `and jsonb_typeof(j->'sites') = 'array'` at the write eligibility boundary — withhold the row,
  never the batch. NOT applied to `d.sites`: steps (a)/(c) already iterate the stored array, so
  a malformed STORED value is pre-existing and out of scope.
- 🔑 **A FLAG EXPRESSION WRITTEN FOR "BOTH PLANES WROTE" IS WRONG ONCE ONE PLANE CAN REFUSE.**
  On the freshness limb (EPA healthy, legitimate 0, row <7d, cached >0) the pre-split
  `facilities_unavailable` expression cleared to FALSE over a preserved count EPA had just
  contradicted. 0 rows at review time; reachable on any EPA recovery. The refusal branch now
  LEADS: no trusted facility write ⇒ the count renders UNKNOWN, never as fact.

### ✅ `app_refresh_zip()` WRITES ONLY THE `app_projects` ROWS THAT CHANGED (2026-09-25)
SQL of record: **`docs/app-refresh-zip-write-only-changed.sql`**, a splice of the live body (never
retyped). Pinned by `test/app-refresh-zip-write-only-changed.test.mjs`.
- 🔑 **THE HEARTBEAT WAS THE REAPER'S INPUT, SO EVERY ROW HAD TO BE REWRITTEN TO SURVIVE.** Both
  upserts set every column plus `last_seen_at` unconditionally, and stale rows were
  `last_seen_at < _run`. Measured: ~250 rewrites per refresh against ~245 rows per ZIP.
- ⛔ **THE CONDITIONAL UPDATE IS ONLY SAFE TOGETHER WITH THE IDENTITY REAPER.** A stale row is now
  "key absent from this refresh's expected set" (captured from the same `src` CTE that feeds the
  insert, for BOTH the development and the facility statement). Skipping unchanged rows while the
  reaper still reads `last_seen_at` would delete every valid unchanged row.
- **`last_seen_at` now means "last time the materializer WROTE this row's content"**, not "last
  refresh". Readers checked: the fingerprint excludes it; `dc_resident_lineage_ledger` passes it
  through; `geo.n5_shadow_projects_for_zip` (N5, not applied) orders cross-ZIP copies by it. Nothing
  resident-facing reads it.
- ⚠️ **A SKIPPED `DO UPDATE` STILL LOCKS THE ROW.** The first revision relied on
  `on conflict do update ... where is distinct from` alone: physical updates fell ~92%, but WAL
  and dirtied blocks did not (ON CONFLICT locks the conflicting row before evaluating WHERE; 394/394
  unchanged rows sampled carried a fresh `xmax`). Identical rows are now anti-joined out BEFORE the
  insert, so they never conflict. Measure locks with `xmax` taken immediately before the run: a lock
  from a rolled-back savepoint stays on the tuple, and autovacuum clearing aborted `xmax` values
  reads as a false lock.
- The coordinate post-pass condition now lives in `public.app_coord_outlier()`, used by BOTH the
  upsert and the post-pass. Without that, a clamped row would be rewritten on every refresh forever.
- Deliberately NOT changed: `app_changes` (no stable identity for every change type),
  `app_community_meta` (`updated_at` is the sweep's ordering key), `app_zip_source_ids`.
- Rollback: `public.app_refresh_zip_def_archive` holds the pre-change body (tag
  `pre-write-only-changed`); execute it and drop `public.app_coord_outlier`.

### ✅ A FAILED SOURCE KEEPS ITS STORED RECORDS; THE REST OF THE REPORT REFRESHES (founder, 2026-11-05) — APPLIED
SQL of record **`docs/dev-refresh-collect-carry-failed-sources.sql`** (+ `-reverse.sql`); applied 2026-11-05 21:30Z
(ledger `20261105213023`), live `dev_refresh_collect` md5(prosrc) `b17263cc…` (was `5afbb783…`).
- **Why:** CORE GUARD 1 refused the WHOLE ZIP write when any source with stored records failed, so one dead source
  froze every other source on the page. Measured that day: 690 of 12,744 reports older than 7 days, 74 older than 30.
- **Now:** `public.dev_with_carried_sources(j)` appends each failed source's stored project records to the response and
  adds them to its counts by the engine's own rules (index.ts COUNTS, decision.ts `isActiveUndecided`). CORE GUARD 1 is
  retired; CORE GUARD 2, the shape guard and the EPA plane are unchanged. A source that sent any record this read is
  never padded with old rows. Failures are still logged (`blocked_update = false`, `detail.carried_forward = n`), and the
  page's source box says that source's latest read did not complete.
- **Proven live** the same day: ZIP 35613 refreshed with all 132 Huntsville records kept while Huntsville was down.
- ⚠️ `blocked_update` is false from this date, so `v_dev_refresh_source_health.blocked_24h` and
  `dev_change_source_fetch_health.blocked_*` count only older rows; read `fetch_failures_*` for current failures.
- Tests: `test/dev_collect_carry_pg` (CI `dev-collect-carry-suite`; rebuilds production's body and reproduces the
  freeze first). ⛔ Any later splice of the collector must start from `b17263cc…`, not from an older docs file.

### ✅ `dev_refresh_collect()` EVALUATES EACH RESPONSE ONCE (2026-09-24)
SQL of record for the collector is now **`docs/dev-refresh-collect-once-per-response.sql`**; it
supersedes the body parked in `docs/epa-decouple-phase1b-split-write.sql` (the ROLLBACK path).
- 🔑 **THE 20-MINUTE WINDOW WAS THE ELIGIBILITY RULE, AND IT REPLAYED EVERYTHING.** Job 14 ticks
  every 2 minutes, so a response stayed "newest in window" for ~10 ticks: measured **1,401
  responses → 12,070 evaluations (avg 8.62, median 10)**, each accepted replay rewriting `sites`
  and re-firing its trigger, and each blocked one re-logging the same `fetch_failed` row.
- **The fix is ONE nullable column, `development_reports.last_collected_response_id`** — processing
  state, not data — set for EVERY evaluated response (accepted or refused) in the same transaction
  as its diagnostics. Eligibility = newest in window AND id > cursor. The window is only a scan bound.
  `dev_refresh_inflight` could not carry it: five other get-address-report producers never write it,
  and `dev_refresh_log_fire_failures()` deletes its rows the tick a response lands.
- ⛔ **RETRY IS A FRESH REQUEST, NEVER A REPLAY.** A refused ZIP keeps its old `refreshed_at`, and the
  UNCHANGED fire side re-fires it after the cooldown. Do not "fix" a refusal by clearing the cursor.
- NULL cursor = not yet evaluated = the safe state, so there is **no backfill**; backfilling to the
  newest id would skip a response that landed after the last tick.
- Pinned by `test/dev-refresh-collect-once-per-response.test.mjs`. Its §1 proves that the new body,
  minus the named additions, **equals** the superseded body.

### ✅ DENSE ZIPS START THE EPA LADDER WHERE THEIR STORED LIST FITS; THE GUARD USES THE FACILITY CLOCK (2026-10-18) — APPLIED
SQL of record **`docs/dev-frs-start-hint.sql`** (migration `dev_frs_start_hint`, spliced from the live bodies).
Engine: `sources/epa-frs.ts::frsStartRung`, `index.ts::facilitySites`. Pinned by `test/epa-frs-start-rung.test.mjs`.
- **Why:** 1,170 ZIPs had an EPA layer >7 days old. At the 40-facility cap, ZIPs whose stored list fits in
  ≤1 mi were 46% stale (41 of 89) against 1.4% for those that need the full 3 mi: each dense ZIP spent 3-4
  process-limit refusals before an answer, and about half of single EPA requests failed that day.
- `public.dev_frs_start_mi(zip)` gives the smallest rung below 3 mi that holds the stored list, only when it
  is at the cap; the fire functions send it as `frs_start_mi`. The engine starts there, and runs the full
  ladder again if the hinted answer has fewer than 40 or is a zero at the smaller circle, so the kept
  nearest-40 is the same answer. A failed hinted read stays "no answer" (never a zero, never a shrink).
- **The clock half of the parked file below is now LIVE on its own:** `dev_refresh_collect` passes
  `d.facilities_refreshed_at` to `dev_epa_write_refused` (4 calls). The rest of that file (epa_last_outcome,
  reverse coupling, the fail-closed `epa.ok`) is still parked; do not replay its full body.
- Not helped: dense ZIPs stored BELOW the cap (e.g. Manhattan 10095 with 9) still walk the full ladder.
- ⛔ **Do not drain `dev_refresh_targets` to "catch up" (checked 2026-10-19).** About 1,423 unfired rows sit
  there and no cron fires them, but the rolling sweep (job 14) already covers them. Measured: 1,380 were
  core-refreshed in the last 53 h and 1,212 have an EPA layer under 7 days old. The other 43 were all
  ATTEMPTED in the last 53 h, and their writes were refused, so firing them again changes nothing. Nationally,
  EPA-stale ZIPs fell 1,170 → 1,061 the same day, at about 200 EPA writes an hour. Draining the queue only adds
  EPA load. Do not clear the table either: `commercial_fire_batch` and `dev_echo_queue_wipe_retries` read it too.

<!-- END chunk 2 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
