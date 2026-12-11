<!-- CLAUDE.md lines 4079-5659 -->
## 7.1 EPA / REGULATORY IS A SEPARATE DATA PLANE FROM CORE MAP 1 PROJECTS ⚖️ FOUNDER DECISION (2026-09-07)

**Map 1 has TWO INDEPENDENT DATA PLANES.** The **core project plane** (project records, ZIP
coverage, Type, Lifecycle Status, location, source/evidence, detail, refresh + completion logic)
is REQUIRED. The **regulatory overlay plane** (EPA/FRS facilities, EPA-linked state/local/tribal/
federal records, purple `R` markers, regulatory freshness and refresh) is an OPTIONAL contextual
layer. The core plane must function fully when EPA is unavailable, empty, wrong, replaced, or
removed entirely.

⚖️ **DISPLAY LANGUAGE — OVERLAY ON TYPE, GLOBAL (founder, 2026-09-07, reversing the
keep-purple pin).** This is **every Map 1**, not a ZIP or a pin. `HS.resolveMarker` is
the sole pin authority for all ~12,722 ZIP reports, address mode, 2D / 3D aerial /
satellite, and the dashboard preview. Regulatory is an **overlay**, never the pin.

An EPA/FRS record whose **class fields** (`type` / `use_type` / `layer` / `category`)
map a project Type draws that **Type shape + operating/lifecycle colour**, with a
**purple R** on the Type pin. Turning Regulatory **OFF** drops the R and **leaves the
Type pin** (membership is `[typeKey, 'facility']`). Unmapped EPA (no classifiable class
field; FALLBACK:other / TERMINAL_NEUTRAL) stay a **purple square, no letter** — and under
the 2026-09-15 ruling below they have no base pin at all, because they match no Type.

⚖️ **REGULATORY IS ALWAYS AN INDEPENDENT VISUAL OVERLAY — FOUNDER RULING 2026-09-15.
It never decides whether a base pin exists.** Stated as the code, because this is the one
place a future session will be tempted to "simplify":

```js
basePinVisible          = recordIsInCurrentLoadedGeographicView
                          && recordMatchesAtLeastOneSelectedType;
regulatoryOverlayVisible = basePinVisible && regulatoryOverlayEnabled
                          && recordHasRegulatoryStatus;
```

Regulatory is **not** a Type, **not** a Type filter, **not** a status filter controlling
marker membership, **not** a condition that can remove / hide / count / classify /
suppress / render a base Type pin, and **not** a condition that can hide, disable, remove
or change the count of a Type chip. The seven Type chips always render, always clickable,
even at zero matches.

- **Reg ON → OFF** removes the R annotation only; **every base pin stays**, same shape,
  same colour, same count.
- **Reg OFF → ON** adds the R annotation only; **no new pin appears**.
- **Type ON → OFF** removes that Type's pins in **both** switch states, identically.

**`HS.categoryVisible` is where this lives, and the regulatory key is now ABSENT from it**
— it filters the membership set down to its Type keys and asks only the Type row. ⛔ **Do
not reintroduce `facility` there in any form**, flat any-of or special limb;
`test/map1-regulatory-not-a-type-bypass.test.mjs` §6 refuses the flat any-of by name, and
§3/§4 refuse the two limbs the superseded three-case rule carried.

**Membership is UNCHANGED** — still `[typeKey, 'facility']`, still one record → one
marker. What moved is which dimension ADMITS the record, never what it IS.

⚠️ **An untyped EPA record (`['facility']` alone — the standalone purple square) therefore
has NO base pin in any switch state.** Measured before shipping so the change is known to
cost nothing: **0 of 216,405 production facility records are untyped** (industrial 154,512
· energy 37,281 · logistics 23,868 · datacenter 744), so that shape is a contract guard,
not a live population.

*The dated measurements that produced this ruling stand as the receipt:* `facility` had
been an EXISTENCE GRANT outranking the Type row, reported twice from live ZIP pages — with
**Data center** the only Type checked, 78617 drew **30** pins and 75009 drew **27**, and
**not one of the 57 was a data centre**. They were EPA industrial/energy records
(`CONCRETE BATCH PLANT CELINA`, `CELINA HOT MIX PLANT`, `SANDHILL POWER PLANT`) drawn with
the Industrial triangle the resident had just unchecked; turning Regulatory off then
emptied the map, which is what "regulatory hides my data centers" looked like. Full
before/after matrix on both ZIPs: `docs/map1-regulatory-type-bypass-2026-09-15.md`.

🛑 **SUPERSEDED — the interim "three cases" rule (#1218, merged `f680eba`, same day).** It
kept two limbs where Regulatory could still decide a base pin: it could REMOVE one (an
untyped record with the switch off) and it could RENDER one (typed EPA records when no
Type was selected, the *"turn OFF every Map 1 type except EPA"* scenario). Both are gone.
Evidence on 542 real 78617 records after the fix: Reg ON→OFF with all types on **542 →
542**; Industrial only **53 → 53**; Data center only + Reg ON **0 pins**; no Type selected
+ Reg ON **0 pins**. The assertions that moved with it are in the seven test files this
change touches — `map1-dual-identity.browser` §4 now asserts an empty map rather than the
old acceptance scenario.

📌 **STILL OPEN, measured and deliberately NOT fixed here: regulatory is STILL a STATUS
bucket.** `STATUS_FILTER_KEYS` contains `'facility'`, and `resolveMarker` stamps
`statusKey:'facility'` / `statusLabel:'Regulated facility'` on every facility branch while
the same object says `lifecycle:'operating'` — two contradictory status answers per record,
already frozen into **29 of 66** rows of `test/fixtures/delvalle-golden/expected.json` as
`popup_lifecycle: "Regulated facility"`. **Zero resident-visible effect today** (no
production surface reads `statusLabel` or `HS.statusVisible`; the page's status dimension
reads `mk.lifecycle` via `bucketOf`, and unchecking "Operating now" correctly removes all 30
EPA pins on 78617), so it is latent. Fixing it regenerates the golden baseline — a separate
unit, not to be bundled with a resident-visible filter change.

Logistics (`LAYER_EXACT`) maps to **Industrial**, not Commercial: that is how
**DE-ANDA TRUCKING** (`type: 'logistics'`) lands on the Industrial chip. It is an
example of the global rule, not a special case. Classification is class-fields-only —
the name is not a Type.

**Considered and rejected as #1121 wrote it:** overlay-on-Type with
`categories: ['facility']` only, so toggle OFF **removed the pin**. That membership
was the defect; the Type-shape + R language is now the ruling. Do not revive
facility-only membership. Dual-identity data centres are unchanged
(`[datacenter, facility]`, octagon + R).

**PHASE 1 IS SHIPPED (A + B). PHASE 2 IS NOT — and the difference matters.**

### ✅ Phase 1A — the EPA recovery path can no longer control the core cron
`epa_recovery_proof_check()` paused `dev-reports-rolling-refresh` (jobid 14, the NATIONAL core
project refresh) when ONE ZIP's EPA facility count came back short, and `epa_recovery_step2()`
refused to resume it until EPA was healthy. Both `cron.alter_job` calls are gone; a **DB
assertion refuses any `epa_*` function that can mutate a cron job**. EPA-only recovery work is
untouched — step2 still refuses to fire the proof while EPA is failing, and
`epa_recovery_repair()` still raises without a passed proof.
SQL of record: `docs/epa-decouple-phase1a-core-cron-switch.sql`.

### ✅ Phase 1B — the core write no longer rides on the EPA write
ONE `update development_reports` set `sites`, `counts` and `refreshed_at` together with the EPA
guard in its WHERE clause, so **refusing the regulatory half refused the core half**. Step (d) now
composes two planes independently. SQL of record: `docs/epa-decouple-phase1b-split-write.sql`.

- 🔑 **THE DISCRIMINATOR IS `x ? 'registry_id'`, and it was proven in BOTH directions before use.**
  Across ALL 3,515,892 stored sites, three independent tests agree with **ZERO disagreements**:
  has-a-`registry_id`-key (215,398), `relevance is null` (215,398), `src` starts with `EPA FRS`.
  On 359 live payloads the registry_id count **equals `counts.facilities` on 359 of 359**, so the
  split REPRODUCES the engine's number rather than recomputing it. Control: 3,300,494 non-facility
  sites, so the zero means something.
- ⚠️ **THE REFUSAL SEMANTICS ARE NOT RELAXED — only its BLAST RADIUS changed.** A failed or
  untrustworthy EPA read still never overwrites a stored facility layer with zero. When it fires,
  stored facility sites and count carry forward verbatim, `facilities_unavailable` still reports
  the count as UNKNOWN rather than 0, and the overlay clock does not advance.
- 🆕 **`development_reports.facilities_refreshed_at`** exists because the split created a NEW
  honesty gap: core now advances while EPA is down, so a shared timestamp would have started
  claiming the facility layer was refreshed when it was not. Backfilled to `refreshed_at`, the
  correct historical value (before the split the planes could only move together).
- **The old combined-zero guard is SUBSUMED, not dropped** — `cachedDev>0` → CORE GUARD 2 fires;
  `cachedDev=0` → the core write is 0-over-0 and the facility half is caught by the EPA refusal.
  Both limbs are pinned; removing either fails `test/dev-refresh-plane-split.test.mjs`.

### What it was costing, measured live during a real FRS outage (2026-09-07)
Both probes were failing (429 / peer-reset) while the audit ran, so this is measured, not modelled:
**51 ZIP refreshes refused in ONE HOUR, 46 of them holding project data, 6,532 core project
records fetched from first-party permit sources and discarded.** Structural exposure: **11,565 of
12,722 cached reports (90.9%)** carry `counts.facilities > 0`; 10,344 also carry projects. The
refusal also froze `refreshed_at`, so **2,533 of the 2,563** rows attempted-but-not-written in 48h
carried cached facilities — EPA outages were rendering as core staleness.

### Verified after apply (one `dev_refresh_collect()` run, 78 rows written)
Cohort frozen beforehand in `public.epa_split_probe_20260907`. **26 EPA-refused → all 26 advanced
their CORE plane (was 0), all 26 held the overlay clock, all 26 preserved facility count AND sites
exactly, 0 zeroed.** 52 wrote both planes. **2 core-blocked** (22192, 22307 — `ArcGIS error: Token
Required`, protecting 373→33 and 40→21, `epa_refused` FALSE on both, so the core guard fires
independently of EPA). 26+52+2 = 80; 26+52 = 78 = rows written. Exact. Table-wide after:
`counts.facilities` ≠ stored facility-site count on **0 of 12,722**; overlay clock ahead of core on
**0**; legitimately behind on **32** (the split, visible in the data).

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

### ✅ PHASE 2 · UNIT 2 IS APPLIED (2026-09-07) — `facilities_only` has LEFT the CORE enum
Migration `20260907200252 epa_decouple_phase2_unit2_coverage_state_split_from_d25efff`, applied
from `docs/epa-decouple-phase2-unit2-coverage-state-split.sql` at `main` `d25efff`. DDL of
record `docs/coverage-state-model.sql` updated in the same change. Pinned by
`test/epa-phase2-coverage-state-split.test.mjs` (53 assertions). **Independent of Unit 1, which
is still PARKED.** Full record: audit §15.

- **Live after apply** (measured, not recalled): view md5 `20df44e40d53699183aadd4d8dbe3e8e` →
  `a2fda9feca0bcc3d0ca412cd9b54b2b8`; `security_invoker=true` intact; `facilities_only` absent
  from `pg_get_viewdef`; `anon`/`authenticated` select intact; columns APPENDED —
  `… news_items, regulatory_overlay_state, facilities_refreshed_at, facilities_unavailable`.
  The six keyed probe ZIPs read exactly as expected (01001/01002 `populated`+`overlay_records`;
  03224/03268 `honestly_empty`+`overlay_records`, `data_quality` `pass`; 01034/02543
  `honestly_empty`+`overlay_unknown`).
- 🔑 **A MIGRATION WHOSE VERIFICATION CANNOT RUN IS NOT VERIFIED — IT IS ONLY LONG.** The first
  Unit 2 file ran FIVE unfiltered aggregates over this view and could never finish, so it was
  reviewed, mutation-tested, byte-fidelity-checked and **never once executed**. `EXPLAIN` proved
  the plan CORRECT (index scans on both laterals) at cost **9,334,858**: 12,722 ZIPs × ~622
  `app_projects` rows ≈ **7.9M index+heap reads PER PASS** against a **3,214,081**-row table.
  One pass >60s warm; the slice `zip < '15000'` alone >50s; five passes >300s, past the DB's own
  **120s** `statement_timeout` — not merely past a client cap. **Do not put an unfiltered
  aggregate over `app_coverage_states` inside a migration.** #1116 replaced them with six KEYED
  probes (49 ms) plus catalog reads; pin `14f` forbids the general shape, not just the old line.
- ⚠️ **`honestly_empty` NO LONGER IMPLIES `coverage_coming`.** A core-empty ZIP whose overlay
  holds records is legitimately `data_quality = 'pass'` — `data_quality` still counts EPA
  because it is the LAYOUT gate (Unit 1 leaves it alone). `scripts/verify-coverage-state.mjs`
  already states the composed pair.

- **The defect:** `app_coverage_states.coverage_state`'s fifth branch is
  `WHEN fac_markers > 0 THEN 'facilities_only'`, so a ZIP whose CORE plane is genuinely empty
  is reported as `facilities_only` **because EPA has records for it** — rule #1 in the
  presence direction, and rule #11 outright (delete the overlay and a core enum value goes
  with it). The health ladder above it is already core-correct: Phase 1B gave the overlay its
  own clock, so `refreshed_at` is core-only.
- **The split:** `coverage_state` keeps `populated | honestly_empty | unsupported_source |
  failed_ingest | temporarily_unavailable | stale_data`; a new `regulatory_overlay_state`
  carries `overlay_records | overlay_empty | overlay_unknown | overlay_unsupported` with
  `facilities_refreshed_at` and `facilities_unavailable` beside it. `create or replace view`,
  columns APPENDED, so no grant or dependent is lost.
- 🔑 **`overlay_unknown` EXISTS BECAUSE "WE COULD NOT READ EPA" AND "EPA HAS NOTHING" ARE
  DIFFERENT FACTS** — the same rule Phase 1B applied to `counts.facilities`, now applied to
  the state.
- 🔑 **ONE RENDERED SENTENCE CHANGES, ON UP TO 226 PAGES, AND IT IS A CORRECTION.** The
  honest-empty copy claims *"We checked … the EPA facility registry … and found no qualifying
  records yet."* Measured: of the 278 ZIPs empty on both planes, **226 carry
  `facilities_unavailable = true`** (1,197 ZIPs carry it overall) — the read was REFUSED, so
  they assert a verified absence they never verified. The sentence is now gated on the overlay
  agreeing; those pages fall through to the existing *"Coverage for this ZIP is being wired"*
  copy. A dedicated "could not reach the EPA registry" sentence is a founder copy decision and
  was deliberately not invented.
- **The 766 keep their banner, in the same words.** `lib/community-page.js` re-keys it on the
  composition (`honestly_empty` + `overlay_records`) **while still accepting `facilities_only`**.
- ⚠️ **EVERY READER MUST SURVIVE BOTH SHAPES, AND `select('*')` IS LOAD-BEARING, NOT LAZY.**
  Naming a column PostgREST does not have 400s the whole request, and both readers swallow
  that into a null — a named column list would silently blank the coverage copy AND the
  `data-coverage-state` attribute between the code shipping and the migration landing.
  Likewise `scripts/verify-coverage-state.mjs` normalizes both shapes: deleting
  `facilities_only` from a `VALID` set there would have turned that DAILY job red on merge,
  days before the change it describes.
- **The SQL fails closed on a VACUOUS split** — keyed to 03224 since #1116; if that ZIP is not
  core-empty-with-overlay-records it raises rather than reporting success over nothing.
- ✅ **`docs/coverage-state-model.sql` was updated in the same change as the apply.** Unit 1's
  six comment sites are deliberately still untouched — Unit 1 is not applied.
- 📌 **OBSERVED WHILE MEASURING, NOT ACTED ON, NOT EPA'S FAULT: 3,575 of 12,722
  `development_reports` rows are older than 72 h** and 580 sit in the `failed_ingest` shape,
  so `verify-coverage-state`'s "zero unintentionally STALE ZIPs" assertion is failing in
  production. Both crons are `active` and the newest core write is minutes old — this is
  rolling-refresh THROUGHPUT against a 12,722-ZIP corpus, and Phase 1B made core writes more
  frequent, not less. Separate work; do not re-derive it.
  - ⚠️ **CORRECTED 2026-09-15 — THE SECOND HALF OF THAT SENTENCE IS WRONG, AND THE WAY IT WAS
    WRONG IS THE LESSON. `verify-coverage-state` IS NOT FAILING AN ASSERTION; IT HAS NOT RUN
    ONE.** The stale-row COUNT stands (it is a dated measurement and is left as written). What
    does not stand is "the assertion is failing": the job dies on its FIRST read, before any
    invariant is evaluated. Measured — `app_coverage_states` LEFT JOINs a per-ZIP LATERAL
    aggregate over `app_projects` (3.19M rows / 2.9 GB) whose visibility map is **0.1% set**
    (`relallvisible` 210 of `relpages` 370,510), so it cannot go index-only despite
    `app_projects_zip_kind_date_idx (zip, record_kind, …)` covering it, and pays ~144 random
    heap fetches per ZIP. `EXPLAIN ANALYZE` on one 1000-row page: **55.6 s cold, 33.1 s warm**
    (86,678 page reads even warm). The `anon` role carries **`statement_timeout = 3s`**
    (`pg_db_role_setting`), so Postgres logs `canceling statement due to statement timeout`
    and PostgREST returns **500** in ~3 s.
  - 🔑 **THE INSTRUMENT IS WHY THE RECORD WAS WRONG, not carelessness in reading it.** The
    reader threw `REST <path> -> 500` and **discarded the response body**, where PostgREST had
    put SQLSTATE `57014` and the message naming the timeout. A read failure and an assertion
    failure produced the same shape of red, so the plausible one got written down. Fixed: the
    body is surfaced, `57014` drives an adaptive page ladder, and a read failure now prints
    `INFRASTRUCTURE:` plus "NOTHING WAS VERIFIED". **A verifier that cannot say which half
    broke will have its failures misfiled, and the misfiling is invisible.**
  - ⚠️ **A SMALLER CONSTANT PAGE SIZE DOES NOT FIX IT — page cost varies ~17x across the ZIP
    range.** A 50-row page measured **206 ms** at the range start and **3,516 ms** at
    `zip > '40000'` (dense ZIPs carry 275 `app_projects` rows against 127), so any fixed size
    is simultaneously too slow for one end and wasteful at the other. The reader uses the
    `verify-development` ladder (halve on failure, floor 1, recover after clean pages).
  - 📌 **THE DURABLE FIX IS DATABASE-SIDE AND IS DELIBERATELY NOT BUNDLED — it is a founder
    call.** Setting the visibility map (a `VACUUM` on `app_projects`, plus autovacuum tuning
    so it stays set against the `*/2` refresh churn) makes that lateral an index-only scan and
    takes the whole read back to roughly its historical ~1 min. Until then the job is bounded
    at 30 minutes rather than 15 and runs ~19 min (measured — the ladder pays 3 s for each page
    that trips the cap before halving, so it is slower than the ~7 min the raw per-ZIP cost
    predicts). **Do not read the raised bound as the fix.**
  - ✅ **RESOLVED, AND THE ORIGINAL CLAIM TURNS OUT TO BE RIGHT — say both halves.** First full
    run after the repair (`35001393633`, 18m50s, all 12,722 ZIPs): **every structural invariant
    PASSES** — validity on both planes, no duplicate ZIPs, all five impossible-combination
    checks, planes independent (**741** core-empty-with-overlay-records ZIPs), all three legacy
    `data_quality` rules, news-is-not-coverage (9,430 ZIPs carry Local News, 194 carry news and
    nothing else), full-universe classification, no coordinate-bearing `app_changes`,
    determinism 3/3, and 22/22 desktop+mobile render checks. **2 fail, and they are REAL:**
    `zero FAILED materializations` (19350, 19390, 19701, 19702, 19703 — `failed_ingest`) and
    `zero unintentionally STALE ZIPs` (05001, 10460, 11420, 19013, 19317). Plus **167** ZIPs
    inside the designed 7-day transient hold, which is INFO, not failure.
    ⚠️ **So the sentence this block corrects was right about WHICH assertion and wrong about
    WHY — and could not have known either.** It was inferred from a 500 that never reached an
    assertion; being correct by inference is not the same as being measured, and the two are
    indistinguishable in the record until someone makes the instrument run. The stale-ZIP
    failure is the rolling-refresh throughput item already logged above — still separate work,
    now with a working detector behind it.
  - ✅ **CORRECTED AND FIXED 2026-09-15 — THE STALE-ZIP FAILURE WAS NOT THROUGHPUT. IT WAS THE
    CLASSIFICATION BOUNDARY, AND THE SCHEDULER WAS HEALTHY THE WHOLE TIME.** The line above
    hands the stale-ZIP failure off as "the rolling-refresh throughput item" — that attribution
    is wrong, and it is the third time in this block that a plausible cause was recorded ahead
    of a measured one. SQL of record: `docs/coverage-state-recent-attempt-window.sql`; migration
    `coverage_state_recent_attempt_window_72h`; pinned by
    `test/coverage-state-attempt-window.test.mjs` (36 assertions, proven load-bearing by six
    mutations measured on EXIT CODE).
    - **The ladder's `failed_ingest` and `temporarily_unavailable` branches both required an
      attempt within 48h** to mean "still being actively retried"; anything else fell through to
      `stale_data`, which asserts there is **no recent failed-attempt evidence**. 48h was right
      for the scheduler the ladder was written against — 250 rows/tick every 15 min, a ~16.7h
      sweep against a 24h SLA (`docs/dev-reports-rolling-refresh.sql`), so 48h was ~2x it.
      **The scheduler changed and the classification did not follow.** Measured from `cron.job`
      jobid 14: `*/2 * * * *` → `dev_refresh_tick(8, 20)` = 8 × 30 = **240 attempts/hour** ⇒
      **12,722 / 240 = 53.0h per sweep**. 53.0h > 48h, so for ~5 hours of every sweep an
      on-schedule ZIP has no attempt inside the window and is named `stale_data`.
    - 🔑 **THE BAND IS WHAT PROVES IT, AND IT IS WHY "THROUGHPUT" WAS THE WRONG READ.** Measured
      before the change: `never_attempted` **0**, attempted ≤24h **5,760**, ≤48h **11,520**,
      oldest attempt **53.03h** — a perfectly uniform 240/hr sweep reaching every ZIP. All **25**
      `stale_data` ZIPs sat in a **48.00h..51.94h** band with **ZERO outside it**, and **25 of 25**
      carried `last_refresh_attempt_at > refreshed_at`, i.e. every one HAD the retry evidence the
      state denies. `temporarily_unavailable` (164) and `failed_ingest` (94) both topped out at
      ~47.9h, pressed against the same ceiling — one population crossing a boundary as the sweep
      hand goes round. A throughput fix would have chased a sweep that was already on schedule.
    - **The correction is two constants, 48h → 72h, in those two branches and nothing else.** The
      72h/7d `refreshed_at` thresholds, the content branches, the overlay plane, the column list
      and the grants are untouched (column order and both grants re-verified after the apply;
      `security_invoker=true` intact, owner `postgres`, view md5 `7bf6e8ae…` → `902d707d…`).
      72h must exceed 53.0h or the defect persists by construction, and leaves ~19h for retry
      interleaving and jitter.
    - ⚠️ **IT DOES NOT WEAKEN VERIFICATION — IT SHARPENS IT, and the 3 are the proof.** Exactly
      25 rows changed state: **22 → `temporarily_unavailable`** (last success 4.18..6.43d, inside
      the designed self-releasing 7-day hold) and **3 → `failed_ingest`** (last success
      **19.21..23.54d**). The 7-day bound is measured from `refreshed_at` and is untouched, so it
      remains the backstop — nothing broken can hide. Those 3 had been failing for 19–23 days
      while being retried, buried among 22 false positives the boundary itself manufactured. The
      instrument went from **25 findings of which 0 were real to 3 of which 3 are real**. After:
      `stale_data` **0** · `temporarily_unavailable` 187 · `failed_ingest` 97, and **97 of 97**
      genuinely carry a last success older than 7d.
    - **Of the five ZIPs named above as STALE, only 10460 and 11420 are attributable to this
      change** (attempt 51.67h / 51.40h — outside 48h, inside 72h, success 6.43d / 6.42d → now
      `temporarily_unavailable`). 05001 was genuinely refreshed (success 0.03d → `populated`);
      19013 and 19317 happen to sit at 0.6h / 0.17h since their last attempt, so they read
      `temporarily_unavailable` under either window at this instant. **The five `failed_ingest`
      ZIPs (19350, 19390, 19701, 19702, 19703) were NOT rescued** and still fail — all five carry
      a last success of 7.33–11.63 days. That is the correct outcome: the noise cleared, the real
      signal did not.
    - **RESIDENT-VISIBLE SURFACE: NONE, measured rather than assumed.** `lib/community-page.js:97`
      renders `stale_data`, `temporarily_unavailable` and `failed_ingest` through **ONE** banner
      whose text is derived from `refreshed_at` ("Records on this page were last verified N days
      ago"), never from which of the three it is — and all 25 rows are inside that group before
      AND after, so the copy is byte-identical on all 25 pages. `lib/coverage-copy.js` does not
      read `coverage_state` at all ("THE GATE IS LIVE CONTENT"). The `data_quality` layout gate is
      untouched. What changes is the `data-coverage-state` attribute on 25 pages, an instrument.
    - 🔒 **THE COUPLING IS NOW ENFORCED, NOT COMMENTED — that is the durable half.** The defect
      was a constant that silently stopped matching the scheduler, so "keep these in sync" as a
      comment is precisely what already failed. Migration invariant **(d)** computes the implied
      sweep from the live `cron.job` row (`zips / (batch × fires_per_hour)`) and RAISES if the
      window is shorter; `scripts/verify-coverage-state.mjs` asserts the window against the
      **observed** sweep daily, from rows it already fetches, so the next cadence change fails
      loudly **naming the scheduler** instead of relabelling healthy ZIPs one page at a time. A
      `stale_data` failure now also prints the attempt-age band and the retried count, because a
      genuine abandonment and this boundary defect are otherwise indistinguishable in the log —
      which is the whole reason this was misfiled as throughput for a week. The cron read is
      wrapped so a permissions error warns rather than rolling back a correct view, and an
      unevaluated check says `NOT EVALUATED` rather than passing silently.
    - ⚠️ **NOT FIXED, AND DELIBERATELY SEPARATE: the sweep is 53h against a design that called
      for ≤24h.** The cron carries `dev_refresh_tick(8, 20)` where the shipped design was 250/tick
      every 15 min. Whether 240/hr is the intended cadence is a founder question (it may well be a
      deliberate cost control — cf. the ingest repo's Actions-budget cuts). This change makes the
      classification honest about the scheduler that actually exists; it does not speed it up, and
      the new invariants will fail loudly if the two diverge again.
- 🔒 **`create or replace view` DROPS reloptions — MEASURED, not recalled, and it is a
  privilege escalation.** The live view carries `security_invoker=true` and is owned by
  `postgres`. Probe on this database: create WITH the option → `security_invoker=true`; bare
  `create or replace view` WITHOUT it → **`(none)`**. So the first draft of the Unit 2 file
  would have turned an anon-readable view into one running with the OWNER's rights, bypassing
  RLS on `app_community_meta`, `development_reports`, `app_projects` and `app_changes` — the
  `page_cache` posture, arrived at by omission, with nothing in the SQL reporting it. **Always
  restate `with (security_invoker = true)` on a replace**, schema-qualify every source relation
  so `search_path` cannot re-point it, and assert `'security_invoker=true' = any (c.reloptions)`
  after the replace.
- ⚠️ **A `pg_get_viewdef` SLICE MUST NOT DEPEND ON KEYWORD CASING.** `position('CASE' in def)`
  returns the wrong substring the day the renderer changes case, and an EPA term inside the
  isolated ladder then goes unseen — a guard that stops guarding without failing. Lower the
  haystack once and keep every needle lower case.
- ⚠️ **A SAMPLER MUST USE THE PAGE'S OWN CONDITION, NEVER ITS COMPLEMENT.** The verifier picked
  the honest-empty page with `overlay !== 'overlay_records'`, which also admits
  `overlay_unknown` — where the page deliberately suppresses that sentence. It would have
  asserted copy the page is right not to show and turned the DAILY job red on a correction. The
  complement is still correct in the LEGACY `data_quality` rule (both empty and unknown are
  `coverage_coming`), so the pin forbidding it is scoped to the sampler, not the file.
  The `overlay_unknown` sample is gated on `SPLIT_LIVE` and names its skip reason.


### ✅ PHASE 2 · UNIT 4 IS MERGED AND DEPLOYED — v249 (2026-09-07) — code, no SQL
`Promise.all([devSites(...), facilitySites(...)])` at both call sites in
`supabase/functions/get-address-report/index.ts` is replaced by `sources/planes.ts::resolvePlanes`,
which runs the two planes concurrently under **separate, capped deadlines, then still waits for
both** (`max(core, overlay+grace)` — a bound, not independence). Pinned by
`test/epa-plane-deadlines.test.mjs` (44 assertions, including a composition grep of both call
sites and a pin that the overlay is handed the same instant the outer guard is derived from,
proven load-bearing by mutation). **Units 1 and 3 are untouched; `data_quality`,
`indexable`, `coverage_state`, the crons and N5 are untouched.**

- 🔑 **UNIT 4 NEEDED NO SQL, AND THAT IS THE FINDING — NOT AN OMISSION.** A deadline miss is
  routed into the refusal path a 429 already takes: `epa.ok:false`, which is the **single**
  field `public.dev_epa_write_refused()` reads (`not (… and coalesce((_j->'epa'->>'ok')::boolean,
  true))`). So a timed-out EPA read already preserves the stored facility sites and count, holds
  `facilities_refreshed_at`, stamps `facilities_unavailable = true`, and renders as
  `overlay_unknown` — with **zero** DB change. `reason` is observability only; grepped, and
  nothing anywhere switches on its value, so adding `"deadline"` to the union is additive.
  **Inventing a new state would have been the defect.**
- **The asymmetry is the design, and it is asserted in both directions.** CORE miss → **THROW**
  (`CoreDeadlineError`), because a partial core written as complete is fabrication by omission and
  the refresh layer already keeps the previous cached row on a failed report — the same contract
  `devSites`' paginated read already has. OVERLAY miss → the unavailable value, **never** a throw,
  so EPA can no longer fail a core report either.
- ⚠️ **THE UNBOUNDED SHAPE IS MIXED, NOT A PURE HANG — the first version of the test was wrong
  and the code corrected it.** Three transient failures at ONE radius already return early (the
  2026-08-27 "a transient failure must not shrink the search area" rule), so a pure hang was
  never the 18-attempt case. The real worst case INTERLEAVES two slow transients with a fast
  process-limit refusal, which breaks to the next smaller radius and RESETS the transient counter.
  Measured on the shipped module with an injected clock: **18 attempts / 360,000 ms undeadlined**,
  against a stop near the 45 s budget with one. That control is what makes the bounded number
  mean something — a bounded run and a run that was never long look identical without it.
- **`OVERLAY_DEADLINE_MS` (45 s) is deliberately ABOVE `FRS_ATTEMPT_TIMEOUT_MS` (30 s).** A budget
  under one full attempt would cut off slow-but-SUCCESSFUL reads and manufacture
  `overlay_unknown` out of healthy ones — losing real facility records, which is the same harm as
  a false zero reached from the other side. Pinned: a 29 s successful read still succeeds.
  `CORE_DEADLINE_MS` (60 s) is the longer *budget*. Overlay routinely outlives core *completion*
  (core is hundreds of ms); the join duration is `max` of the two races, not their sum.
- ⚠️ **THE JOIN IS A BOUND, NOT INDEPENDENCE.** Both planes start together and the caller still
  waits for the overlay up to 45 s + 2 s grace. Until Unit 3 splits `sites`, the report cannot be
  written without an overlay verdict. What Unit 4 removes is the unbounded 18×30 s FRS ladder and
  an overlay throw failing the core report. A miss is the existing 429 refusal path.
- ⚠️ **ECHO / CWA ENRICHMENT IS STILL ON THE PATH AFTER FRS, AND IS OUT OF SCOPE.**
  `echoEnrich` + `cwaPermitEnrich` are two sequential 25 s pairs. On a deadline miss `fac` is
  empty and both no-op. On a slow-but-successful FRS read they can still add EPA.gov I/O after
  the 45 s budget. Do not fold them into this unit.
- **The deadline is an ABSOLUTE instant, enforced twice from ONE budget.** `resolvePlanes` computes
  `overlayDeadlineAt = now + overlayMs` and hands it to the overlay; the outer hard stop is
  `overlayMs + OVERLAY_GRACE_MS` on the same clock. Pinned by §3i (the handed instant) plus §3a
  (the outer wait). A mutation that hands `now + overlayMs*10` while leaving the outer timer
  alone was previously survivable — the ladder tests never received the join's value. With no
  `deadlineAt` the ladder is byte-for-byte its previous self — ONE code path, asserted, so the
  deadlined and undeadlined ladders cannot diverge.
- ✅ **DEPLOYED — `get-address-report` v248 → v249**, squash `6558112` (#1120), shipped by
  `deploy-edge-functions.yml` run `34164020261` on `f3002e3`. The Supabase CLI bundles the
  MULTI-FILE source on the runner, so **`dist/get-address-report.bundle.mjs` was never involved
  and is still stale from `9c52841`** — the ~30 KB MCP inline-bundle ceiling does not apply to
  this path. ⚠️ **That workflow has no ref/SHA guard: it always ships whatever `main` is.** It ran
  on `f3002e3` (#1119 had merged on top), not on the merge commit — safe only because the
  edge-function tree hash is identical at both (`776c463c…`), which was checked, not assumed.
  The deployed artifact was then read back and greps clean: `resolvePlanes` at both call sites
  with `deadlineAt`, `facilitiesUnavailable` → `ok:false`, the cooperative stop, `Math.min(
  FRS_ATTEMPT_TIMEOUT_MS, remaining)`, 45_000/60_000/30000 — and the only `Promise.all([devSites`
  left is inside a comment quoting what it replaced.
- 🔑 **THE OVERLAY-MISS OUTCOME IS PRODUCTION-PROVEN ON v249; THE 45s CAP ITSELF IS NOT — say
  which.** A batch of 6 facility-dense ZIPs fired concurrently drove **2 of 6 into the refusal
  path live**: 59044 and 48186 returned `epa.ok:false, reason:"transient", attempts:3,
  radius_used:null, counts.facilities:0` — **with HTTP 200 and core records present**
  (proposed 1 / approved 1, development 1). Not an empty core, not a failed report. The payload's
  zero was then fed to the REAL predicate: `public.dev_epa_write_refused(true, <payload>, …)` →
  **true** on both, stored `counts.facilities` still **40**, `facilities_unavailable` **true**.
  Re-fired a minute later both read `ok:true` with 40 back — preserve, hold unknown, recover.
  ⛔ **`reason:"deadline"` never fired, so the 45s cap was NOT exercised in production.** FRS
  refused FAST (3 transients at one radius → the 2026-08-27 early return), it did not hang slow;
  the three bracketed calls all returned inside a 15s client timeout, which times the FAST path
  and bounds nothing about a hang. **The cap is evidenced by the deployed source plus
  `test/epa-plane-deadlines.test.mjs` §7/§8 under an injected clock — there is no production
  receipt for it and none can be manufactured without an inject the engine does not have.**
  ⚠️ **The 84302 happy-path smoke (200 / ok:true / radius 3 / 23 facilities) proves the change is
  INERT when EPA is healthy. It is not, and was never, evidence of the bound.**
- ⚠️ **THE PROBE INSTRUMENT FAILED TWICE BEFORE IT WORKED, AND BOTH ARE REUSABLE LESSONS.**
  (a) **Not every canonical ZIP is pinned in `ZCTA_CENTROIDS`** — 8 dense ZIPs returned
  `422 no pinned centroid for ZIP <zip>; pass {zip,lat,lng}` in 0.0s. Drive centroids from
  `development_reports.home_lat/home_lng`, never assume the pin. (b) **12 concurrent requests on
  ZIPs carrying ~19,000 development records each COLLAPSED pg_net**: `net._http_response` emptied
  to 0 rows and request ids reset to 11, losing that batch entirely. Choose probe ZIPs by
  FACILITY density (what stresses FRS), never by record count (what only inflates the payload).
  (c) **`net._http_response.created` is NOT a response-arrival clock** — every delta read exactly
  0.0s. Bracket wall time with `timeout_milliseconds` instead.
- ⚠️ **A MUTATION HARNESS THAT COUNTS `FAIL` LINES CANNOT SEE A CRASH.** One mutation (letting an
  overlay rejection propagate) reported **0 FAIL lines** and looked survivable; it was aborting the
  run at §4 on Node's unhandled-rejection default, before printing anything. **Measure a mutation
  on the EXIT CODE.** The test now pre-attaches a catch so that regression prints four named
  failures instead of a stack trace — a crash hides every later section.
- ⚠️ **A SUITE THAT NEVER READS `index.ts` CANNOT SEE A CALL-SITE REVERT.** Replacing both
  `resolvePlanes` joins with `Promise.all([devSites, facilitySites])` left every helper assertion
  green (measured). §0 now greps the two call sites. **The composition is the load-bearing pin.**
- ⚠️ **DO NOT READ THE `verify` BADGE AS A TYPE-CHECK.** `verify-edge-function` is pre-existing
  dead (last changed on `main` in #1060): `git fetch --depth=1 origin main` then
  `git diff origin/main...HEAD … || true` yields an empty diff when there is no merge base, and
  the location regex cannot match Deno's ANSI-coloured `at file://` lines. Measured: 16 real
  `deno check` errors, gate printed "0 error location(s)" and PASS. Zero of those 16 are in
  `planes.ts` / `epa-frs.ts`. Repairing the gate is a **separate session**. Under a working gate
  this PR would go red: the pre-existing `SupabaseClient` never-generic moved onto the new
  `devSites(...)` lines. Do not repair the gate inside Unit 4.


### Status
- 🟢 **THE PLACE CONTEXT MAP NOW FITS ITS IFRAME — the filter panel could be SCROLLED out of
  the frame by a zoom click** (browser-measured 2026-09-15; founder-reported from a live ZIP
  page, `community.html?zip=78617`). A resident clicked the embedded map's zoom control and
  the STATUS / PROJECT TYPE / REGULATORY panel vanished. **Nothing hid it and no filter state
  changed — the embed DOCUMENT scrolled.**
  - 🔑 **TWO CORRECT NUMBERS WERE WRONG TOGETHER, which is why no structural pin could have
    caught it.** `.map-frame` is a hard **600px** and the panel measures **288px** at desktop
    widths (**412px** at 390px wide), so the embed document stood **957px tall inside a 520px
    iframe — 437px of overflow, on every embed, at every width**. The panel sits ABOVE the
    map, so the panel was the half that left. Leaflet focuses its own container on any
    interaction, the browser scrolls that 600px container into view, and **scrollTop went
    0 → 343 — exactly `.map-frame`'s offset**. Zoom-OUT did not restore it and the next click
    re-hid it, so the controls read as gone. A wheel-up over the map did scroll it back
    (`scrollWheelZoom:false`), which is the only reason it was recoverable at all.
  - **The fix is geometric and embed-scoped:** in `.hs-embed` the card is a flex column one
    frame tall and `.map-frame` takes what the panel does not, so there is no overflow and
    nothing to scroll; where the panel genuinely does not fit (narrow widths) it scrolls
    **inside its own box** under a 45dvh ceiling. **The panel is never hidden** —
    `test/place-context-map.test.mjs` pins that, and it is a founder decision. Both hosts'
    iframes went `clamp(320px,58vw,520px)` → **`clamp(560px,58vw,720px)`**
    (`lib/community-page.js`, `property.html`), so the map gets 363px at desktop / 252px on a
    phone instead of 217px / 78px.
  - ⚖️ **SUPERSEDED FOR THE ZIP HOST, 2026-10-02 (founder: "a map should be on this page …
    at the top and small but you can click on View Development Map … to expand to full map
    development page").** The ZIP page map is now shown to EVERY visitor, signed in or not,
    at development.html's preview size `clamp(300px,42vw,400px)`, with "View full Development
    Map →" (`#zipMapFull`) under it on the parent. This reverses the 2026-09-10 A-022 posture
    that kept the map signed-in only (#1141 closed); ZIP health keeps that gate. The map fits
    the small frame the same way development.html's does: the panel scrolls inside its own
    box and the map keeps its 160px minimum, measured at 868x400 and 358x300 (fits-frame §1,
    §2h, §4c–4e). `property.html` keeps its 560px floor (§4a). A signed-out visitor sees the
    pins and controls but not the ZIP outline, because `public.app_zcta_boundary` is still
    not granted to anon (`docs/app-zcta-boundary.sql`); changing that grant is a separate
    database decision. Pinned by `test/zip-map-preview.browser.test.mjs`.
  - **Full-page Map 1 is UNTOUCHED** — measured `.map-frame` still 600px at 1280x900, and the
    change is four `.hs-embed` rules. Pinned by `test/place-context-map-fits-frame.browser.test.mjs`
    (24 checks), proven load-bearing by three mutations: reverting the CSS reproduces the
    defect exactly (**8 fail, scrollTop=343, all three headings off-screen**), reverting the
    iframe floor to 320px fails §4a, and making the fit-frame rules GLOBAL fails §5 (the full
    page's map drops 600 → 532px) — the over-flagging direction, so the pin cannot pass a
    change that shrinks Map 1's own page.
  - ⚠️ **OBSERVED, NOT CHANGED: the FULL page scroll-jumps on a zoom click too** — same
    focus-scroll (scrollTop 0 → 656 at 1280x900). It is benign there (the panel stays in
    view, and a page scroll brings it back at shorter heights) and pre-existing. Not folded
    into this fix.
  - ⚠️ **The sandbox cannot reach `jodytracks.com` or jsDelivr** (egress policy 403), so every
    number here is from the repo's own browser harness against the shipped page with Leaflet
    served locally — not from production. Confirm on the real site.
- 🟢 **MAP 1 RESIDENTIAL — QUALIFICATION IS NOW TOTAL, AND SOURCE PROVENANCE CAN QUALIFY A
  RECORD** (DB-verified 2026-09-06; full receipt `docs/map1-residential-total-qualification-2026-09-06.md`).
  Corrects the four defects the independent adversarial audit proved against `48214b3`.
  - ⚠️ **THE PREVIOUS BUILD'S CLAIM "qualification = rail count = rendered population" WAS FALSE.**
    `zipAuthMergeSites` dropped report sites only at `scope='point'`, so **41,661 area-scope
    development sites — 2,288 of them Residential candidates across 90 ZIPs — reached the rails,
    `devCount` and all three map views un-qualified.** Gating the two places a site is BUILT was
    not enough because a cached report site has no `app_projects` row: the site IS the record.
    **Standing answer: the gate belongs at `render()`**, the ONE funnel every user-facing
    Residential population comes out of, plus `renderProperty()` which does not pass through it.
    A site ADAPTER (`residentialEvidenceFromSite`) reads the same three evidence fields off a
    report site so there is one contract, never a second copy. After: 1,666 routine + 340
    unresolved removed, 282 genuine developments kept, **0 bypassing**.
  - 🛑 **CORRECTED 2026-09-27: "one contract" was not true. The draw-time check dropped records
    the builder had qualified.** The adapter read the class field as `site.type_raw`. The ZIP-mode
    builder carries it as `permit_class` (a data-centre-only field), and address mode doesn't carry
    it at all. So a record qualified on its class field alone was built as Residential, then judged
    UNRESOLVED in `render()` and never drawn.
    - **Measured over all 12,722 ZIPs** (`residential-measure.yml` run `36347224473`; 12,016
      measurable, 706 not measured, 0 unavailable): **19,838 Residential projects across 54 ZIPs
      were built and not drawn.** Examples: 76227 (5,426), 75068 (4,108), 76226 (2,077). All
      18,646 `denton-county-dev-permits` records were among them.
    - **Fix (#1411):** both builders call `HS.residentialGateAtConstruction`. It records the fields
      the rule judged (`type_raw`, `name`, `registry_id`) on the site as `residential_evidence`,
      and the draw-time adapter returns that object. The rule and `permit_class` are unchanged.
    - **After the fix, nationally:** in every ZIP and slice, built = qualified by the rule on the
      full row = kept by `render()`'s check (shipped modules, not a browser). That is 49,551
      projects: proposed 4,642 · approved 35,442 · operating 9,467.
    - **Real browser, same run, on the 54 ZIPs:** the page drew 20,653 of 20,653 assigned
      projects, where the pre-fix check drew 815. The count was taken from the page's own
      Leaflet markers.
    - **Why the census missed it:** it stopped at the builder and never ran `render()`'s check.
      It now does, and fails when drawn ≠ assigned.
  - ⚖️ **FOUNDER RULING 2026-09-06 — source provenance MAY qualify a record, but only where the
    corpus is demonstrably bounded to a development class.** 8 granted, **each re-proved from its
    own production `type_raw` census** (austin-subdivision-cases, austin-site-plan-cases,
    chester-county-pa-act247-plans, delaware-county-pa-subdivisions-land-developments,
    york-county-pa-planning-subdivisions, fairfax-active-site-construction,
    seattle-land-use-permits, casa-grande-active-development-sites) — **1,930 → 12,243 qualifying
    of 12,922**. **5 REJECTED on the same evidence and they must not be "restored":**
    `dallas-specific-use-permits` (530 `type_raw` values that are USES — Videoboard 1,067, Bus
    Passenger Shelter 914, Billiard Hall 655), `slc-planning-petitions` (34 of its 44 residential
    rows are `Routine and Uncontest Home Occ`, a home-occupation licence),
    `slo-county-planning-permits` (Zoning Clearance 6,605, SolarAPP+, Vacation Rental),
    `burlington-vt-zoning-permits` (`type_raw` is a ZONING DISTRICT), `arlington-permit-applications`
    (occupancy class). A drafted **Montgomery County** family rule for worktype `CONSTRUCT` (2,041
    rows) was killed by its own sample: sheds, decks and bike sheds. **Provenance sits BELOW
    row-level routine evidence** — Fairfax's 68 real pools are still pools.
  - 🔑 **A PROJECT NAME IS NOT AN ACTIVITY, and the fix is FOUR WORDS, not a general relaxation.**
    Measured across the ten development registries, the routine words firing from `name` but not
    `type_raw` are dominated by ` addition ` (**261**, every sampled hit a subdivision NAME — in
    American plat vocabulary an "Addition" IS a subdivision) with ` tree ` a distant second (5 —
    "The Woods at Rose Tree", York's plan "Cherry Tree"). **` pool ` was deliberately NOT demoted:
    all 68 of its hits are real pools**, and demoting it would have restored the exact noise the
    rule exists to remove. The label-vs-activity split is **generated from the registry's own
    `column_map.title` column names** (`scripts/residential-name-kind.mjs`, 55 of 239 families) and
    pinned against drift by a test that re-derives it.
  - **Vocabulary + precedence:** `subdivide`/`subdivided`/`subdividing`/`resub` added from
    production text (space-delimited, so `resub` cannot match `resubmission`); unambiguous
    multi-word construction phrases now match anywhere in ACTIVITY text, not only at its head
    (Naperville's `RESIDENTIAL Single Family New Construction - Lot 168` was UNRESOLVED); and
    **strong routine evidence now outranks every development rule**, which removes the
    `DEV_ANYWHERE` leak the audit measured at 144 records.
  - 📌 **MEASURED, NOT FIXED — do not re-derive.** **4,237 multifamily records sit under another
    Type by `type_map` config, not by keyword fallback**: `nashville-building-permits-issued`
    `Building Residential - New` → **Development, 3,517 rows** (genuinely Residential) and Austin's
    `Commercial Multi Family` → Commercial, 718 (mixed-use). Correcting them is a
    Commercial/Development taxonomy change, deliberately out of the Residential unit.
  - 📌 **INGESTION FOLLOW-UP REQUIRED — 449,071 rows (35.0%)** come from families whose only
    mapped class field is a building USE/OCCUPANCY/UNIT type (Brunswick 133,241 · Sioux Falls
    81,609 · Huntsville 71,872 · San Jose 59,561 · **Loudoun 45,618, which also maps NO
    `file_date` at all and is therefore 100% undated** · Durham 35,202 · seven smaller). Whether a
    work-class column exists upstream **cannot be verified from the sandbox** (no egress to the
    source hosts), so nothing was guessed. The next operation is a field-list probe per layer, then
    a `column_map` addition — config, no code.
  - **What "one card" guarantees, stated exactly: ONE QUALIFIED SOURCE OBJECT = ONE CARD**, never
    one real-world project. Nothing merges two source records describing the same building, and
    nothing should — DeKalb's `1881` townhome development files New Construction, General Combined
    Plumbing and Electrical Combined Line separately, and only the first qualifies.
- 🟢 **PHOENIX BUILDING PERMITS wired — `phoenix-building-permits` (arcgis, registry 86 → 87);
  Maricopa development pages 40 → 97** (DB-verified 2026-07-28). The City of Phoenix Planning &
  Development Department's **own** MapServer (`maps.phoenix.gov/pub/rest/services/Public/Planning_Permit/MapServer/1`),
  70,791 rows, point geometry, spatial 3-mi ZIP scoping (no ZIP column). **Config only — no
  connector, engine or schema change.** ⚠️ **Corrects the ARIZONA WIRE PASS**, which recorded
  "Phoenix: no first-party per-record permit dataset" — true of the CKAN *catalogue*, false of
  the city; **standing answer: an empty open-data catalogue is not evidence a city publishes
  nothing — probe the city's own GIS host before recording a rejection.** Both vocabularies are
  complete and each sums to EXACTLY 70,791: **4 `PERMIT_STAT`** (DONE 42,488 → operating ·
  OPEN 28,222 → proposed · EXPR 64 + VOID 17 → excluded) and **238 `PER_TYPE_DESC`** (not the
  brief's "250+"), enumerated three agreeing ways — groupBy `n DESC`, groupBy `n ASC` (the
  Mesa/Gilbert `$limit`-truncation defence) and `returnDistinctValues` → **0 unclassified**.
  Go-live: **78 ZIP pages carry 96,352 Phoenix records**, and across every one of them
  **0 missing `record_url`, 0 missing coordinates, 0 unclassified, 0 non-`point` scope**.
  Bidirectional gate proof with live receipts: Phoenix rides **AZ/Maricopa pages ONLY**
  (78 ZIPs, cache-wide), while 85701 (Pima) and 85122 (Pinal) returned 0 through the deployed
  engine; `test/phoenix-connector.test.mjs` asserts the stronger unit fact that an
  out-of-coverage ZIP **never fetches** the layer. Prior sources unchanged (Tucson 24+26 ZIPs,
  Mesa 25, Scottsdale 13, Gilbert 9, Casa Grande 3, UDOT 104).
  ⚠️ **`recency_days` is 365, NOT the brief's 1095 — the brief's own 3.5 MB ceiling was
  measured, not assumed.** Deployed at 1095 first and measured live via `pg_net` with nothing
  persisted: 85003 **7.16 MB**/9,375 records · 85008 4.74 · 85015 4.65 · 85032 3.62 — every
  probe ZIP over the ceiling, so the named contingency could not satisfy the constraint it was
  given for. At 365 the same ZIPs land at 2.84 / 1.80 / 1.79 / 1.51 MB, and the choice is
  verified against **all 136 modelled Maricopa ZIPs** (not a sample): worst case 85006 at
  3,954 records → **3.21 MB cached, 0 of 136 rows over 3.5 MB**. The window is exact — oldest
  surviving `file_date` 2025-07-28. **Two more standing answers:** (a) **`record_url_precision:
  "none"` does not exist** — the connector's type is `"record" | "dataset"` and the
  anti-fabrication gate requires every site to carry a URL; both Phoenix per-record URL patterns
  were probed and neither discriminates (`/pdd/search/permits/<num>` renders
  `<title>P&D Online - Error</title>`; `?permitNumber=<num>` returns the same search shell as
  the bare path), so it is `dataset` precision on the city's own permit search. (b) **`use_type`
  is a CLOSED six-value vocabulary** (`lib/map.js::TYPE_EXACT`), so the brief's "Other" bucket is
  written as **`Development`** — the generic member that maps to the "Other project" circle;
  an off-vocabulary `"Other"` would miss `TYPE_EXACT` and fall through to keyword guessing.
  Self-describing values were resolved against the layer's **own `PER_TYPE` department code**
  (a live `PER_TYPE × PER_TYPE_DESC × SCOPE_DESC` crosstab): `F####` is the Fire range, and
  **63 of its 136 values are not `FP `/`FIRE`-prefixed** (DEDICATED FUNCTION MONITORING F175,
  PRE-ACTION SYSTEM F107, PRIVATE FIRE FLOW TEST F810 …). 🛑 **CORRECTED 2026-12-04 (founder):
  the fire range is NOT Civic/Public.** Fire-prevention (FP) types are a code-compliance class, not a
  subject, and all 96 stay mapped to "other project". A permit is Civic by its SUBJECT: its own title
  names a school (`HS.projectType.civicSubjectName`, opt-in `civic_subject` on this entry), or the source itself
  states a Civic/Public class (AVIATION FACILITY). Nothing else is inferred; see
  `docs/maps-go-live-governance.md` §0ab. Where the fire permit's SUBJECT is industrial (INDUSTRIAL
  OVEN, WRECKING YARDS, HIGH PILE COMBUSTIBLE STORAGE …) the subject wins, and solar PV (5,558 rows)
  is Utility, not a fire inspection.
  ⚠️ **CI status, so nobody re-investigates: `verify-development` FAILED (run 30319267075) but
  NO Phoenix page is in its failure list** — 390 lines over 165 ZIPs, the only Arizona-range
  entries being 85724 + 85745, **both Tucson/Pima**; **0 of the 136 Maricopa ZIPs failed**. It is
  pre-existing and *improving* for AZ (the pre-change run 30305825744 had **8** failing 85xxx
  ZIPs, all Tucson/Pima → now 2), with the 97→390 growth entirely in Dallas 75xxx / NV 89xxx /
  San Diego 92xxx from PRs #413-415; 385 of the 390 lines are the `counts.* !== rendered rail`
  class already red on `main` (three consecutive ~3 h failures) that `claude/verify-development-fa…`
  owns. **`verify-geocodes` was CANCELLED at 6:00:18 — GitHub's hard 6 h job cap, not a failure**
  — and had nothing to check here regardless: **all 96,352 Phoenix records are
  `geo_precision:"point"` with 0 geocoded**, and source-supplied geometry is never fenced. The
  containment check was run directly instead: pins span lat 33.2907–33.8892 / lng −112.3078–−111.7597
  against the publisher's declared extent 33.2905–33.8929 / −112.3044–−111.7589, and the **2
  records of 96,352** outside it are real (11580 W INDIAN SCHOOL RD ≈ 115th Ave, ZIP 85392, two
  TCO cases) — **new standing answer: a declared ArcGIS `extent` is cached metadata, not a
  containment guarantee; a small overshoot is not a geocoding defect.**
  Receipts: docs/source-registry.md "PHOENIX BUILDING PERMITS".
- 🟢 **AUSTIN ZONING CASES wired — `austin-zoning-cases` (socrata, registry 85 → 86)**
  (live-verified 2026-07-28). City of Austin's own portal, dataset `edir-dcnf`, 6,919 rows,
  fresh (`data_portal_update` 2026-07-27). Config only. **New standing answer (so no session
  re-derives): a Socrata entry using `spatial_zip_radius_mi` MUST also set `spatial_point_col`
  — without it the connector QUARANTINES the entry and emits ZERO records**
  (`sources/socrata.ts`: `if (spatial && (!deps.zipCentroid || !entry.spatial_point_col))`).
  That is the Arlington / `harris-county-permits` failure class: config that looks complete,
  passes every unit test, and silently produces nothing. Austin publishes a Point column
  `location` alongside its flat `latitude`/`longitude`, and the exact SoQL was verified before
  wiring — `within_circle(location, 30.2672, -97.7431, 4828)` → 2,201 rows with real coords and
  links. Both vocabularies are complete and sum to EXACTLY 6,919: **22 `detailed_status`**
  (operating 5,386 · exclude 902 · approved 337 · proposed 294, none in two buckets) and
  **12 `sub_type`** → 0 unclassified. `link` is 100% populated so `record_url_precision` is
  `record` (a real per-case `abc.austintexas.gov` URL, never a template). Smoke (deployed run
  30316761128): 78701 451 → 2,318 sourced · 78702 682 → 2,489 · 78704 907 → 2,416, with
  **1,818 / 1,753 / 1,448 Austin records and 100% of them pinned, 0 missing `record_url`,
  0 unclassified**; rows land at 2.18–2.35 MB, under the working ceiling. Gate proof: rides
  TX/Travis pages ONLY. ⚠️ **Correction to the brief's expectation:** the 1,019 rows with no
  lat/lng do NOT "list without pinning" — a row with no `location` can never satisfy
  `within_circle`, so it drops at source; hence 100% pinned rather than an 85/15 split.
  Receipts: docs/source-registry.md "AUSTIN ZONING CASES".
- 🟢 **POLYGON WIRE PASS #2 — NDOT · Dallas SUPs · Henderson ×2 wired (registry 81 → 85)**
  (live-verified 2026-07-27). **Config only** — all four are polygon layers riding the
  `featurePoint()` centroid path from the pass below. `nvdot-project-boundaries` (STATEWIDE NV,
  563), `dallas-specific-use-permits` (TX/Dallas, 1,338, **525-value `SPECIFICUSE` type_map**),
  `henderson-residential-permits` (NV/Clark, 28,391) and `henderson-commercial-permits`
  (NV/Clark, 8,490). Every vocabulary enumerated live; **each set sums exactly to its layer
  count**. Smoke (deployed run 30314664115, 7 ZIPs, all 200): 75201 · 75202 Dallas both 0 → ~400
  sourced; 89002/89011/89012 Henderson 0-1 → 4,400/3,933/4,888; 89101 Las Vegas 369 → 420; 89501
  Reno 65 → 137. **Across all 14,028 records from the four new sources: 0 missing `record_url`,
  0 missing coordinates, 100 % `scope:"point"`, 0 unclassified except the 2 NDOT rows whose
  `Project_Type` is null** (logged, never guessed). Bidirectional gate proof: Dallas rides ONLY
  TX/Dallas, Henderson ONLY NV/Clark, NDOT ONLY NV (Clark + Washoe).
  **Four standing answers (so no session re-derives):** (a) **`extra_where` can NEVER work around
  a `where=1=1` failure** — `buildWhere()` always prefixes the spatial zipClause `1=1` and ANDs
  `extra_where` after it, so the connector sends `1=1 AND (…)` regardless; the reported NDOT
  "1=1 → HTTP 500" quirk did not reproduce anyway (200/563, and 200/52 features on the exact
  connector query shape). (b) A server reported as returning **0 counts from groupBy may simply
  work** — Henderson's did, and that surfaced 2 STATUS values and 3 CASETYPE values the brief had
  missed. (c) **A `null` is not the string `"None"`** — Dallas's 3 "None" rows are JSON null and
  fail closed. (d) **Never let a keyword default swallow self-describing values**: the brief's
  Dallas rules would have labelled `Electrical Substation`, `Power Plant`, `Quarry`, `Meat
  Packing`, `Multifamily`, `College`, `Airport` and `Nursing Home` as **Commercial**, and
  `use_type` drives the pin SHAPE — the added keywords are recorded verbatim in the entry's
  `_receipts`. Henderson is wired **https** (workbook said http); the repo's own
  `official-links` guard caught it and https returns identical counts.
  ✅ **Henderson row size RESOLVED — `recency_days: 1095` on both entries** (live-verified
  2026-07-27): 89012 **4.68 → 1.00 MB**, 89002 4.18 → 1.30, 89011 3.72 → 1.54, all far under
  3.5 MB, with 0 missing coords / 0 missing `record_url` and control ZIPs (75201, 89101)
  unchanged. `APPLICATIONDATE` was chosen over `ISSUEDATE` because it is 100% populated
  (28,391/28,391 and 8,490/8,490 vs ISSUEDATE's 27,280) AND is when the permit process STARTED;
  it is `esriFieldTypeDate`, so the `DATE '<cutoff>'` literal applies (no Anaheim string-compare
  workaround). The window is exact — oldest surviving `file_date` is 2023-07-28, the 1,095-day
  boundary. ⚠️ **New standing correction: the "3.5 MB / 3,160-site Minneapolis 55407"
  high-water mark quoted across these docs is STALE.** With Henderson trimmed, the real ceiling
  is **CLEVELAND — 44127 at 5.98 MB / 5,511 sites** (plus 44104/44115/44102/44103/44113 all
  above 5 MB). Recency is not the lever there: `cleveland-issued-building-permits` is already
  windowed to 365 days and supplies 5,471 of 44127's 5,511 sites by itself — it is raw permit
  density in a 3-mile circle, so the levers are `spatial_zip_radius_mi` or an `out_fields`
  projection. Not touched (out of scope, and radius changes what residents see); logged with
  numbers. Receipts: docs/source-registry.md "POLYGON WIRE PASS #2".
- 🟢 **POLYGON / POLYLINE GEOMETRY PASS — the ArcGIS connector can now PIN non-point layers;
  5 sources wired (registry 76 → 81 entries)** (live-probe + unit-verified 2026-07-27). Until
  now `sources/arcgis.ts` flattened **point geometry only**, so every polygon/polyline layer
  produced records with **no coordinates** — listed, never pinned on the 2D / satellite / focus
  views. New `featurePoint()` resolves a pin from the feature's OWN geometry: point `{x,y}`
  (unchanged) → the server's centroid → polygon `rings` via a signed (shoelace) area-weighted
  centroid, holes subtracting and multipart parts combining → polyline `paths` at half the
  cumulative length of the longest path (a point ON the line). No geometry still yields no
  coordinates — the record stays area-scoped, never a fabricated pin. **The derivation is not a
  convenience approximation: it reproduces ArcGIS's own `returnCentroid` to 2.6e-5° (~2.9 m) and
  8.3e-6° (~0.9 m) on the two layers that publish both.**
  **New standing answer (so no session re-derives): `returnCentroid` is OPT-IN per registry
  entry (`return_centroid`), NEVER derived from "geometryType is not `esriGeometryPoint`."**
  Three live behaviors: a **polyline layer HARD-REJECTS it** (HTTP 200 carrying
  `{"error":{"code":400,…"Return geometry centroid is only supported on layer with polygon
  geometry type."}}` — TxDOT), classic ArcGIS Server **MapServer layers silently ignore it**
  (rings, no `centroid` key — Houston/Harris/Fort Worth/NRH/Washoe), and only hosted AGO
  FeatureServers honor it (Clark, Douglas). The literal "not a point → add the param" rule would
  have broken the statewide TxDOT source and still pinned only 2 of 9. Wired: **`txdot-projects-info-all`**
  (polyline, statewide TX, 85,422 rows, 16 verbatim `PROJ_STG` values — mapped instead of
  `PROJ_STAT`, whose 'Active' spans Planning→Construction and could not be bucketed without
  guessing), **`houston-plat-applications`** (36,774), **`harris-county-plats`** (573, statuses
  right-padded upstream → trimmed both sides by the connector), **`fort-worth-zoning-cases`** (96),
  **`clark-county-active-projects`** (236, the only `return_centroid: true` entry). **4 rejected
  with receipts:** Houston layer 0 "Final Plats" is a **proven subset** of layer 1 (same AppIds +
  AppNos; wiring both would have double-emitted ~25,777 plats per Houston page — the engine-v22
  duplicate class, uncatchable by exact-identity dedup across two `source_registry_id`s); Washoe
  Accela **stalled at 2016-10-27**; North Richland Hills "Special Use Permit" has **no status and
  no date column** (1990s adopted zoning overlays); Douglas County NV Major Projects has
  **free-text prose statuses** and content frozen ~2020. `SA-PC` is a geometry-less Table, out of
  scope by instruction. Regression: `test/arcgis-geometry.test.mjs` drives the **shipped**
  connector over a real captured feature — which needs Node type stripping, so `unit-tests` CI
  moved **20 → 22** (full 57-file suite green). **Live go-live smoke** (deployed run
  30312463714, six ZIPs re-run through the live engine, all 200, persisted via
  `dev_refresh_collect`): 76104 · 76110 (Tarrant) · 78617 (Travis) · 89101 · 89106 (Clark NV) ·
  **77393 (Harris — lifted off the facilities floor for the first time, 0 → 35 sourced records,
  all from TxDOT)**. **The invariant that proves the build: across all 175 records from the three
  new sources — 132 TxDOT polyline, 41 Clark polygon, 2 Fort Worth polygon — 0 missing
  `record_url`, 0 missing coordinates, all `scope:"point"`**, with geographically correct spreads
  (TxDOT lat 30.128–32.792 Austin→Fort Worth; Clark 36.072–36.210 Las Vegas). ⚠️ **Open
  follow-up: `houston-plat-applications` + `harris-county-plats` are correctly wired but have no
  surface — Harris County has exactly ONE modeled `level=zip` page (77393), whose centroid
  30.329/−95.4635 is in Conroe, ~50 mi north of Houston and outside Harris County** (Tarrant has
  99, Travis 86, Clark 76). Not the Arlington missing-ZIP-scoping bug: live envelope probes
  return 5,542 plat applications within ±3 mi of downtown Houston and 61 Harris plats county-wide.
  The unlock is a **Harris County ZIP expansion** (the NYC-borough / Boston-Suffolk /
  Philadelphia-County precedent); until then both entries sit dormant behind the coverage gate.
  Receipts: docs/source-registry.md "POLYGON / POLYLINE GEOMETRY PASS".
- 🟢 **TEXAS DEV-COVERAGE PASS — `frisco-active-building-permits` WIRED; TX development pages
  110 → 118** (DB-verified 2026-07-27). Recon over the five TX counties with the most
  facilities-only pages. **Config only — no connector, engine or schema change.** The City of
  Frisco's own ArcGIS Server (753 active permits, point geometry, per-record eTRAKiT links,
  single verbatim status `ISSUED`, 4-value Type vocabulary → 0 unclassified) lifts **8 pages**
  off the facilities floor: 75035 (281 dev), 75034 (232), 75036 (232), 75078 (151), 75056 (69),
  75024 (45), 75033 (21), 75025 (13). Coverage declares **both Collin and Denton** (Frisco
  straddles the line); bidirectional gate proof — Frisco records ride ONLY those 5 Collin + 3
  Denton pages. 0 unsourced, 0 coordless, 0 unclassified. **Two standing answers applied:**
  `recency_days` is deliberately ABSENT because `Issued_Date` is a STRING (`M/D/YYYY`) and
  `recency_days` emits a `DATE` literal (Anaheim); `isoDay()` already parses `M/D/YYYY`
  (`arcgis.ts:541`). **New standing answer: a dead host in an AGO search result is not a dead
  source** — Frisco's search-result host (`mapcache.friscotexas.gov`) fails DNS; the live server
  was recovered by walking the city's own app item → web map → `operationalLayers`. Rejections
  with receipts (docs/source-registry.md "TEXAS DEV-COVERAGE PASS"): Denton County's own permit
  layer **stalled at 2023-06-09** on both server copies; Fort Bend's permitting web map **403
  access-restricted**; Montgomery surfaced only a **Midland TX cross-city lookalike**; McKinney's
  EnerGov layers carry **no usable filing date** (founder call, logged); El Paso re-probed **200
  from pg_net but its WAF still 403s the edge runtime** — unchanged, still the largest TX prize
  at 145 pages.
- 🟢 **DUPLICATE DEVELOPMENT RECORDS ELIMINATED — engine v22 + materializer safeguard + one-time
  cleanup** (DB-verified 2026-07-23). The arcgis/socrata connectors page with resultOffset/$offset but
  no guaranteed-unique total order, so one source row could be emitted on several pages of a single
  fetch — 4,759 exact-identity duplicate groups / 9,631 excess copies across 273 cached
  `development_reports` rows (worst: one Minneapolis permit cached 510×), inherited verbatim by the
  Maps materializer. **Standing answer (so no session re-derives): the dedup identity is
  title|label|case_number|record_url|url|file_date|decision_date|lat|lng|bucket|scope|relevance|
  registry_id|source_registry_id|source_id — file_date and case_number MUST stay in the key** (same
  case re-issued on a new date = a distinct real filing, e.g. NYC DOB renewals; same-title per-unit
  permits, e.g. Mesa 85234's 27 distinct cases, are separate real records — never collapse either).
  Fix: engine v22 `dedupeExactPermits` at report assembly (counts computed downstream, so they stay
  accurate); production migration `dev_sites_exact_identity_dedup` (`dev_sites_deduped()` +
  `app_refresh_zip` reads every cached site through it); one-time order-preserving cleanup of exactly
  the 273 rows (696,500 → 686,869 elements = −9,631 exactly, nothing else lost) + re-materialization
  of exactly those ZIPs. After: 0 duplicate groups cache-wide. SQL of record:
  `docs/maps-dedup-migration.sql`.
- 🟢 **ALL 136 modeled Utah ZIPs are LIVE** (DB-verified) — statewide across Box Elder, Utah,
  Salt Lake, Davis, Weber, Tooele, and Cache counties, on the **multi-county engine (v11)**.
  Every modeled UT ZIP has a cached `development_reports` row: **local EPA facilities** (national
  floor) + its **own county's planning notices**. **0 unsourced across all 136, 0 count
  mismatches** (facilities == mapped point sites). **46 ZIPs carry planning content** (Box Elder +
  Utah County + Eagle Mountain — full pages, e.g. a Utah County ZIP shows its 91 hearings/notices);
  the rest are **facilities-only** (valid — the national floor). 84684/84685 were absent from the
  `zipcodes` dataset and **quarantined** (excluded, not guessed). Centroids pinned to `zipcodes`
  PyPI v3.0.0; each in the sitemap (zero-touch generator). Full tree (reproducible refresh script):
  `docs/utah-development-reports-seed.sql` (supersedes the Box Elder subset seed). Same egress
  caveat — `verify-development` CI does the live browser check on all 136. **The frontier is now
  ingest feeds, not code**: a county gets *full* pages once its planning feed is wired in
  `homesignal-ingest`; until then it ships facilities-only. Box Elder regression-verified identical
  to v10 (84302 → facilities 23 · development 41).
- 🟢 **EPA-facilities under-return FIXED — engine v13 (FRS radius back-off + transient retry)**
  (DB-verified). Found this build: the facilities query used a fixed 5-mile FRS `search_radius`;
  in dense/suburban areas that exceeds FRS's process limit, so FRS returns an **error object** the
  old code read through `?? []` as **0 facilities** — silently zeroing **90 of 136** cached UT ZIPs
  (not just downtown cores: Provo 84606, all of SLC/Ogden, Davis/Weber suburbs). A second latent bug:
  FRS emits invalid JSON (unescaped `\` in facility names) that made `r.json()` throw into the same
  `catch → []`. **Standing answer (so no session re-derives): NEVER treat an FRS non-200 / error /
  parse-fail as "0 facilities."** `frsFacilities()` now starts at the needed radius and (a) shrinks
  ONLY on the deterministic process-limit `Error` (floor 0.25 mi), (b) RETRIES the same radius on a
  transient 5xx/parse fail (shrinking there undercounts — a flaky FRS 502 made Box Elder read 23→18),
  (c) escapes FRS's invalid backslashes before `JSON.parse`. Re-cached the affected ZIPs with an
  **improvement guard** (only overwrite when new `facilities` > cached, so a transient 0 can never
  clobber a good row): **77 of 90 zero-fac ZIPs corrected** to real EPA counts (e.g. 84101 0→40,
  84606 0→40, 84010 0→40); the rest are genuinely-empty west-desert/mountain ZIPs (Dugway, Ibapah,
  Wendover, Grouse Creek — 0 industrial is valid). Parked ref: `supabase/functions/get-address-report/index.ts`
  (deploy via MCP, not commit). Anti-fabrication invariant still 0 (every rendered site keeps a `record_url`).
- 🟢 **Backbone geo-fabrication FIXED — engine v18 (deployed, get-address-report version 26)** (DB-verified).
  Root cause found on the first non-Utah page to get government CONTENT (Travis County TX, ZIP 78617): the
  `devSites()` placement of jurisdiction-level (scope=area) planning notices used a **Box-Elder-only place map**
  (`centroid()`/`PLACES`). At national scale it was wrong two ways — (1) it **DROPPED every non-Box-Elder
  ALERT** (`centroid()` → null → `continue`, so real out-of-state planning notices never rendered) and (2) it
  **stamped every non-Box-Elder MEETING with Box Elder County, UT coordinates** (`?? PLACES["box elder county"]`
  = 41.5105,-112.0155). Verified: the Travis County "Commissioners Court Employee Hearing" carried a Utah
  lat/lng. **Standing answer (so no session re-derives): area items have NO trustworthy point — the page
  positions them synthetically (all three map views use `placeAreaSites`/`siteLL`/`siteEN`), so the engine
  anchors every area item at the REPORT CENTROID (`homeLat`/`homeLng`), never a hardcoded place.** `centroid()`,
  `PLACES`, and the dead `BOX_ELDER_COMMUNITY_ID` were removed (they were the bug). The fix is
  **display-identical everywhere** (area coordinates are never rendered) while removing the fabricated
  coordinate and the dropped-record content loss. Blast radius before the fix was **1 live page** (78617 —
  the only non-Utah page with meeting content so far), but it was the landmine for the 12,000-page rollout as
  government content expands to the 13+ live non-Utah counties. Re-cached 78617 through the live v18 function
  (`net.http_post`, 200): the meeting now anchors at 30.1745,-97.6134 (the ZIP centroid), counts unchanged
  (facilities 29 · development 5 · civic 1). Cache-wide check: **0 area sites landing in Utah on any non-Utah
  page.** Deployed as ONE esbuild bundle (multi-file source is the parked reference; §MCP-deploy ceiling note).
- 🟢 **Staleness + status-accuracy hardened — engine v14 + auto-refresh + honest dating** (DB-verified).
  A tracker is worthless if it's a frozen snapshot with a hardcoded stage, so three fixes: **(1) it now
  updates** — `development_reports` was only ever refreshed by a MANUAL pg_net run (nothing re-ran it), so a
  new hearing never reached a ZIP page until a human re-cached. Added a **pg_cron daily auto-refresh**
  (`dev_refresh_fire` 09:00 UTC → `dev_refresh_collect` 09:08, both `SECURITY DEFINER`, self-contained via
  pg_net — no egress/secret needed) with a **transient-safe upsert** (never overwrite a row that has content
  with an all-empty response, so a flaky FRS night can't blank good pages). Parked:
  `docs/development-reports-refresh-cron.sql`. **(2) it's honestly dated** — the page reads `refreshed_at`
  and shows **"Updated <date>"** (ZIP snapshot) / **"Live results"** (address mode); previously it never read
  the field, so undated snapshots silently drifted. **(3) status is less of a guess** — v14 stamps
  `decided` (title matches approved OR denied/withdrawn/tabled/rescinded) so the page **never shows a resolved
  item as "open for public comment"** (a denied item with a future date used to count as open + show a
  "closes in N days" countdown); it now shows the plain date + a "decided" tag. v14 also **dedups** dev items
  (url|title+date — ingest can double-emit, which inflated counts) and **ages out concluded hearings** older
  than 90 days (`MEETING_LOOKBACK_DAYS`) so old items stop lingering as "Proposed" (Utah County 91→89 on
  re-cache — 2 stale items dropped). **Known residual (NOT fixed — needs ingest-side work):** there is still
  no project *identity/lifecycle* — each notice is classified independently, so "proposed→approved→built"
  isn't tracked as one entity. Also **EPA ECHO violations are effectively 0 everywhere** — the
  `echo_violation_counts` table is near-empty (3 rows, 0 with violations), so every facility shows "0 recorded
  violations" regardless of real history (fetched from a table, not live ECHO). Logged for a future build.
- 🟢 **ENVIRONMENTAL-RECORDS LAYER — engine v19 (real EPA ECHO + TCEQ Central Registry, geo-matched &
  cached)** (STEP-0 + dedup verified via pg_net; **deploy is the remaining operator step**). This is the
  "future build" the v14 note above logged: it replaces the near-empty `echo_violation_counts` table with a
  **live ECHO pull** and adds **TCEQ** state records. **Cached, not live** — the engine geo-matches during
  data generation and stamps `s.env = { link_type:"geo_matched", epa?, tceq? }`; the page renders the cached
  fact (the "client-side rendering of cached data" property is preserved). **ECHO** (federal): one
  `get_facilities → get_qid` pair per report joins each facility's real compliance summary onto the FRS
  facility by `registry_id` (the `frsRid()` hook) → `env.epa` = statutes currently in violation, SNC flag,
  quarters-in-non-compliance, last formal-action year, penalties. **TCEQ** (Texas state, coverage-gated):
  the Central Registry via the Texas Open Data Portal (Socrata, free, no key) → each RN's state programs
  (stormwater, petroleum tanks, leaking-tank cleanup, IHW/MSW, VCP, air, wastewater). **Dedup FRS↔RN**: a
  site with BOTH an FRS id and a TCEQ RN renders **once** with both badges — matched by `siteKey`
  (house# + street word + ZIP) **AND a shared name token** (precision over recall; verified against real
  78617 data — 28 confident industrial matches, same-address false positives like AutoZone↔parkade rejected).
  **No paid services** — ECHO/FRS coords are reused, TCEQ has no coords so it dedupes onto an existing FRS
  point (no geocoder). **Honest labeling**: every env record carries `link_type:"geo_matched"` (site-level,
  never parcel-keyed), one interpreted plain-language line ("1 open water violation (2024)", "enrolled in a
  state cleanup program", "petroleum storage tank on record"), and an honest absence line ("No regulated
  EPA/TCEQ facility at this parcel") — via **shared helpers wired into all four render paths**
  (`popupHTML`, `kind3`, `tip3`, `infoCard3`) + the list view + the property page. Engine:
  `supabase/functions/get-address-report/` (`index.ts` + new `sources/tceq-cr.ts`; parked bundle
  `dist/get-address-report.bundle.mjs`, deploy via MCP). No schema change — `env` rides inside the existing
  `sites` jsonb. Scope: ECHO + Central Registry only; program drill-downs (TPDES/PST/LUST/VCP detail) are a
  later build. **Deploy note:** the build sandbox has no egress to Supabase's deploy API and the ~30 KB
  inline-bundle MCP deploy could not be hand-transmitted this session — deploy the parked bundle via MCP
  (`deploy_edge_function`, one file) then re-cache a TX ZIP (78617) to populate `env`; `verify-development`
  CI does the live browser check.
- 🟢 **COLORADO IS POPULATED TO THE GO-LIVE STANDARD — 139/139 modeled CO ZIPs cached, 5
  first-party permit sources, NOINDEXED until the founder flips it** (DB-verified 2026-07-14).
  The Texas playbook, third state: every modeled Front Range ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  app page — **135 pass + 4 coverage_coming honest empties** (Sedalia/Bellvue/Calhan rural;
  Broomfield 80020 returns 0 consistently from the live engine — logged residual). **65 of
  139 ZIPs are development-backed (47%)** via 5 live-verified first-party sources
  (jurisdiction-registry.json + docs/source-registry.md "CO metro permit sources"): Denver
  commercial+residential construction permits, Boulder construction permits (BLDS table,
  native ZIP, geocoded addresses), Fort Collins current building permits (point + native ZIP
  + PER-RECORD Accela links), Colorado Springs Planning_Applications (the city's own
  Development Tracker backend). 0 unsourced sites, 0 rows missing source_ref/coords; UT
  136 / TX 654 pass unchanged. **New additive connector capability — `spatial_zip_radius_mi`**
  (sources/arcgis.ts): point layers with NO ZIP attribute anywhere query an envelope ±N mi
  around the ZIP centroid (the engine's standard ZIP approximation); records keep their OWN
  per-parcel points. **Standing answer:** ArcGIS groupBy statistics can CASE-FOLD values
  (Denver residential returned UPPERCASE from groupBy but stores mixed case) — always confirm
  value casing with `returnDistinctValues`, never groupBy alone; the fail-closed status lookup
  correctly published nothing until the entry was corrected. Rejections with receipts: Aurora
  DNS-dead, Douglas 500, Arapahoe/Larimer/Weld no first-party catalog, Adams/Jeffco polygon
  district layers only, data.colorado.gov aggregate-only. Reproducible seed:
  `docs/colorado-development-reports-seed.sql`. Index policy UNCHANGED (INDEX_STATES = UT+TX).
- 🟢 **GEOCODE GEOFENCE — engine v20 (arcgis connector)** (unit-tested offline; deployed via
  `deploy-edge-functions.yml`). The first full `verify-geocodes` run (after its pagination fix —
  the unbounded `development_reports` read hit the 57014 statement timeout at ~1,000 cached ZIPs,
  PR #221) surfaced **23 real out-of-polygon geocodes**: Census range-interpolation matched the
  same street name in another city/state, so Fort Worth permits rendered markers in **Michigan /
  South Carolina** and Boulder permits crossed adjacent-ZIP lines. **Standing answer (so no
  session re-derives): a GEOCODED point is trusted only when (a) the Census matched-address ZIP
  equals the record's filed ZIP and (b) it sits within `GEOCODE_FENCE_MI` (25) of the report ZIP
  centroid; a miss NULLS the coords (record stays listed, area scope — no content loss, no
  fabricated marker). Source-supplied geometry is NEVER fenced** (a real parcel can legitimately
  sit far from a big county's centroid). PR #222; affected FW/Boulder ZIPs re-cached through the
  live v20 engine.
- 🟢 **WASHINGTON IS LIVE UNDER THE SUBSTANCE GATE — 361/361 modeled WA ZIPs cached, 6
  first-party permit sources, 327 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fourth development state (UT/TX/CO playbook): every modeled WA ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized app
  page — **350 pass + 11 coverage_coming honest empties**; **0 unsourced sites**. **118 of 361
  ZIPs carry development records (33%); 76 ZIPs carry parcel-precise projects (2,239 records)**
  via 6 live-verified first-party sources (receipts in jurisdiction-registry `_receipts` +
  docs/source-registry.md "WASHINGTON WIRE PASS"): Seattle Building + Land Use Permits
  (Socrata, native ZIP, per-record links; noise dropped at source via the NEW additive
  **socrata `extra_where`**), Bellevue (native ZIPCODE, 35-code type whitelist), Tacoma Accela
  (native zip, per-record links), Pierce County PALS (53-type whitelist, spatial ZIP scoping),
  Clark County active cases (the recon "dead" was a wrong-URL guess — live at /arcgisfed/).
  **The substance gate did the index decision autonomously**: 327 pass+substance pages stamped
  indexable, 23 pass-but-thin + 11 empties stay noindexed; the throttled sitemap listed 250
  newcomers day one and deferred 77 to the next daily run. All three verifiers green on the
  full walk — which surfaced and fixed a latent class: **PostgREST caps un-paginated reads at
  1,000 rows** (bare `limit=100000` truncated silently once the meta table passed 1,000 rows) —
  every verifier read is now keyset-paginated. Standing answer: unscoped
  `sharing/rest/search` on ArcGIS Online returns cross-org lookalikes (a Calgary
  "Building_Permits" surfaced for three WA orgs) — always scope `q=… orgid:<orgId>`.
  Rejections with receipts: Snohomish polygon-only generalization, King County no permit
  layer, Spokane/Vancouver/Everett private or absent orgs, Bellingham no API. Reproducible
  seed: docs/washington-development-reports-seed.sql.
- 🟢 **MINNESOTA IS LIVE UNDER THE SUBSTANCE GATE — 172/172 modeled MN ZIPs cached, 1
  first-party permit source, 166 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fifth development state: every modeled MN ZIP has a cached row (zipcodes
  v3.0.0 centroids, 0 quarantined) and a materialized page — **170 pass + 2 coverage_coming
  honest empties; 0 unsourced sites**. **28 of 172 ZIPs dev-backed (16%), 1,344 parcel-precise
  records** via **minneapolis-ccs-permits** (fresh 2026-07-13, the Denver
  `spatial_zip_radius_mi` pattern — zero new code; trades dropped at source; 'Closed'
  EXCLUDED on purpose, conservative lifecycle). The corrected-URL retries found the REAL
  portals behind all four first-pass URL-guess rejections — none wireable: **St. Paul's org
  is live but its permits layer STALLED at 2025-06-30** (added to the nightly monitor's
  reprobe list; PAULIE is an address registry, not permits), Ramsey org has 0 permit
  services, Rochester/Olmsted have no public org, Dakota's layer is a year-granularity
  assessor extract through 2025. Receipts: docs/source-registry.md "MINNESOTA WIRE PASS".
  **New standing answer: verifier bulk reads are row-SIZE-dominated** — dense-metro rows
  reach 3.5 MB / 3,160 sites (Minneapolis 55407), so verify-development/geocodes now use
  ADAPTIVE page sizes (halve on failure, floor 1 = the live page's own single-row read
  path, verified servable). Reproducible seed: docs/minnesota-development-reports-seed.sql.
- 🟢 **ILLINOIS IS LIVE UNDER THE SUBSTANCE GATE — 474/474 modeled IL ZIPs cached, 1
  first-party permit source, 445 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Sixth development state: every modeled IL ZIP has a cached row (zipcodes
  v3.0.0 centroids) and a materialized page — **469 pass + 5 coverage_coming honest
  empties; 0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **131 of 474
  ZIPs dev-backed (28%)** via **chicago-building-permits** (Socrata `ydr8-5enu`, the
  city's own permit ledger) — carried by a NEW additive **socrata spatial-scope option**
  (`spatial_zip_radius_mi` + `spatial_point_col` → SoQL `within_circle`, mirroring the
  arcgis pattern) because the dataset has per-record lat/lng but NO ZIP column; noise
  permit classes (signs, electrical, easy-permit, elevator, scaffolding) are dropped AT
  SOURCE via `extra_where` (only NEW CONSTRUCTION / RENOVATION-ALTERATION /
  WRECKING-DEMOLITION / PORCH count), 365-day recency, fail-closed status buckets.
  Dense-metro note: adjacent Chicago pages' 3-mi circles overlap, so the same permit
  legitimately appears on neighboring ZIP pages (per-page counts are honest; heaviest row
  618 KB — well under the MN 3.5 MB adaptive-loader ceiling). The corrected-URL retries
  closed all five first-pass rejections with FIRM receipts — none wireable: Rockford org
  live but 0 permit services, Champaign's "Building_Permit_Data" is a mislabeled 1-row
  subdivision polygon layer, Will County's real root (gis.willcogis.org) exposes 0 public
  permit services, Kane publishes only adopt-a-highway/bridge layers, DuPage's
  address-points is an address registry (not permits). Receipts: docs/source-registry.md
  "ILLINOIS WIRE PASS". Reproducible seed: docs/illinois-development-reports-seed.sql.
- 🟢 **MICHIGAN IS LIVE UNDER THE SUBSTANCE GATE — 360/360 modeled MI ZIPs cached, 5
  first-party permit sources, 331 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Seventh development state, and the first with a FRESHNESS-FIRST gate on
  the headline source: the Detroit BSEED trio was verified FRESH before wiring (max
  issued_date — building/trades 2026-07-14, demolition 2026-07-10; pg_net max-stat
  receipts). Every modeled MI ZIP has a cached row (zipcodes v3.0.0 centroids, 0
  quarantined) and a materialized page — **355 pass + 5 coverage_coming honest empties;
  0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **50 of 360 ZIPs
  dev-backed (14%), 27,506 dev records** via 5 sources: **detroit-building/trades/
  demolition-permits** (native zip_code + own lat/lng; issuance ledgers with NO status
  column → NEW additive arcgis **`status_const`** option, guarded by `issued_date IS NOT
  NULL`; **Trades kept — FOUNDER-SPECIFIED trio**, unlike the trades-noise drop in
  WA/MN/IL; single-entry revert restores comparability), plus two corrected-URL retry
  captures: **ann-arbor-energov-permits** (Tyler EnerGov behind the city's Public Permit
  Map web map; fresh 2026-07-14; **per-record STREAMURL → stream.a2gov.org,
  record-precision**; Building kept / trades dropped; spatial ZIP scoping) and
  **independence-twp-construction-permits** (the "Oakland County" retry's real find —
  10,020 rows fresh 2026-07-09, extent = the township only, named honestly; public view
  NULLs addresses — rows place by their own points). **The recon "lexicon lacks
  issued_date" flag was a TYPE gap**: Detroit's dates are `esriFieldTypeDateOnly`
  (string-serialized) and the monitor recognized only `esriFieldTypeDate` — both now
  count (standing answer; the engine's `DATE '…'` recency literal was live-verified
  against DateOnly). Firm rejects with receipts: Grand Rapids (org-scoped: 0 permit
  layers; SESC service = base layers; EPA_* = aggregate counters), Macomb (live host, no
  public REST), Kent (no org; AGO hits are DE/RI Kent — cross-state trap), Lansing (both
  domains dead). Also: unknown `<guess>.maps.arcgis.com` subdomains return the GENERIC
  anonymous portal (a 200 there is NOT an org). Receipts: docs/source-registry.md
  "MICHIGAN WIRE PASS" + "MI checkpoint C". Reproducible seed:
  docs/michigan-development-reports-seed.sql.
- 🟢 **MASSACHUSETTS IS LIVE UNDER THE SUBSTANCE GATE — 627/627 modeled MA ZIPs cached
  (incl. the founder-approved SUFFOLK 35-ZIP EXPANSION), 4 first-party permit sources,
  587 pages auto-indexable (no manual flip)** (DB-verified 2026-07-15). Eighth
  development state, and the first with a **CKAN source**: the new ADDITIVE
  `sources/ckan.ts` connector (datastore_search_sql; same coverage-gate/fail-closed/
  anti-fabrication contract as socrata/arcgis; offline unit-tested incl. a bidirectional
  gate proof) carries **boston-approved-building-permits** — fresh same-day (issued_date
  2026-07-15T01:47), native `zip` + own lat/lng over 656,762 rows, statuses verbatim
  (Open+Issued→approved, Closed→operating, Stop Work→exclude), FOUNDER WHITELIST (keep
  Erect/New Construction, Long Form/Alteration, Amendment to a Long Form, Foundation,
  Use of Premises; DROP Short Form Bldg Permit — 189k minor jobs), founder-accepted
  dataset-precision record_url (no per-row URL column — templating one would be
  guessing). Boston pages exist because the **Suffolk expansion** modeled 35 standard
  ZIPs (Boston/Chelsea/Revere/Winthrop, migration `suffolk_boston_zip_expansion`) under
  the existing county root. Plus the **Cambridge Socrata trio** (new-construction /
  addition-alteration / demolition; fresh daily; Active/Complete verbatim; Socrata
  `point` column → the IL spatial within_circle option, zero new code). Every modeled
  MA ZIP has a cached row (zipcodes v3.0.0, 0 quarantined — 05501/05544 are Andover IRS
  ZIPs physically in MA) and a materialized page — **610 pass + 17 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **53 of
  627 ZIPs dev-backed (8%), 22,112 dev records.** The **bidirectional coverage-gate
  proof ran with live receipts**: 02128 carries ONLY boston-*, 02138 ONLY cambridge-*
  (the Suffolk entry stayed off the Middlesex page), 48226 ONLY detroit-* — plus the
  unit-level never-fetches assertions. Statewide/metro rejects with receipts: no MA
  statewide per-record permit source exists (MassGIS = MassDEP environmental permits +
  polygons; data.mass.gov is a Hub, not Socrata); **Worcester STALLED at 2025-09-09**
  (→ nightly reprobe list; NOTE: AGO hosted-table LIKE counts are unreliable — order-by-
  desc is the freshness probe); Springfield has no first-party source; Somerville
  ungeolocatable. Receipts: docs/source-registry.md "MASSACHUSETTS WIRE PASS".
  Reproducible seed: docs/massachusetts-development-reports-seed.sql.
- 🟢 **NEW YORK IS LIVE UNDER THE SUBSTANCE GATE — 764/764 modeled NY ZIPs cached (incl.
  the FIVE-BOROUGH EXPANSION), 2 first-party permit sources, 734 pages auto-indexable
  (no manual flip)** (DB-verified 2026-07-15). Ninth development state, state 1 of the
  founder's four-state run. **Key structural fix:** NY's modeled counties didn't include
  the NYC boroughs, so the DOB feeds had zero page lift until migration
  `nyc_borough_zip_expansion` (Boston precedent) added the New York/Kings/Queens/Bronx/
  Richmond county roots + 245 `level=zip` pages (zipcodes v3.0.0; 10470 excluded — already
  live under Westchester via the Census crosswalk); NY 519→764 ZIP pages, 0 dup slugs.
  Every ZIP has a cached row and a materialized page — **758 pass + 6 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **210 of 764
  ZIPs dev-backed (27%), 66,006 dev records** — ⚠️ **CORRECTED 2026-08-02: every one of those
  records came from `nyc-dobnow-approved-permits` alone. `nyc-dob-permit-issuance` contributed
  ZERO and had never placed a record** — its `issuance_date` is TEXT in MM/DD/YYYY while the
  connector emitted an ISO literal, so the comparison was lexicographic and matched nothing
  (ZIP 11214: 23,761 rows unfiltered → 0 with the connector's own clause). The "still updates
  daily for pre-DOB-NOW jobs" description below was true of the DATASET and false of our
  ingest of it. Fixed the same day via the additive `recency_expr` escape hatch in
  `sources/socrata.ts`; see docs/source-registry.md "DEFECT: nyc-dob-permit-issuance". Via
  **nyc-dobnow-approved-permits** (Socrata
  rbx6-tga4, fresh same-day; native zip + lat/lng; Permit Issued/Signed-off verbatim; 5 of
  21 verbatim work_types kept — General Construction/Structural/Foundation/Earth Work/Full
  Demolition; 16 noise types dropped at source) + **nyc-dob-permit-issuance** (ipu4-2q9a
  BIS legacy — still updates daily for pre-DOB-NOW jobs; ISSUED/RE-ISSUED→approved,
  IN PROCESS→proposed, REVOKED excluded, 11k blanks fail closed; NB/DM/AL/FO whitelist
  drops EW 1.79M equipment-work rows, PL, EQ fences/sheds, SG signs at source). Receipts:
  Brooklyn 11201 → 1,013 permits, UWS 10025 → 748, Staten Island 10306 → 716; Buffalo/
  Rochester/Hempstead honest-0 on the facilities floor. Firm rejects with receipts:
  Buffalo (every catalog permit item is a restricted VIEW — 403 "Cannot read rows"),
  Syracuse (STALLED 2025-08-16 → nightly reprobe list), Rochester (no permit layer;
  demolitions token-required), Albany (no portal; state copy frozen 2013), NY State (no
  per-record source), Yonkers/Westchester/Nassau/Suffolk NY (no portals found). Receipts:
  docs/source-registry.md "NEW YORK WIRE PASS". Reproducible seed:
  docs/new-york-development-reports-seed.sql.
- 🟢 **CALIFORNIA IS LIVE UNDER THE SUBSTANCE GATE — 523/523 modeled CA ZIPs cached, 2
  first-party permit sources, 461 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Tenth development state, state 2 of the founder's four-state run, and the
  first with a **published-CSV source**: the new ADDITIVE `sources/csv.ts` connector
  (fetch-ONCE-per-cache-window module memo; include_types/recency/column projection at
  parse time; same coverage-gate/fail-closed/anti-fabrication contract; 18 offline unit
  checks incl. a bidirectional gate proof) carries **san-diego-approved-permits** — fresh
  same-day (max APPROVAL_ISSUE_DATE 2026-07-15 over 28,515 YTD rows, 15.0 MB file), 10
  construction/land-use types kept of 151 type|status combos (Traffic Control 5,807 +
  trades/PV/signs dropped at parse), **RECORD-precision record_url VERIFIED** (the OpenDSD
  API discriminates real-vs-bogus ApprovalIds — the SPA shell alone did NOT; new standing
  answer), and spatial ZIP scoping on each row's OWN coords (which self-excludes the
  file's garbage-coordinate rows — max GIS_LONGITUDE=324108.6 observed). Plus
  **anaheim-land-use-cases** (arcgis geometry-less TABLE → Boulder geocode path; 23
  statuses verbatim; **string `yyyy/mm/dd` dates → recency rides in extra_where as a
  string compare, never recency_days' `DATE` literal** — standing answer). Every modeled
  CA ZIP has a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  page — **496 pass + 27 coverage_coming honest empties; 0 unsourced, 0 count mismatches,
  0 point sites missing coords**. **69 of 523 ZIPs dev-backed (13%), 21,864 dev records.**
  Two engine hardening pieces shipped with this build: **slice-based parseCsv** (the naive
  per-char parse blew the edge worker's CPU budget on the 15 MB file — WORKER_RESOURCE_LIMIT
  546 after 37 s; now <400 ms, unit-test-identical) and the **recon-fetch `csv_stats`**
  aggregate (runner-side distinct-counts/max-date receipts for files pg_net can't carry).
  Firm rejects with receipts: San Jose planningpermits30 (every row carries the single
  opaque status code "30" — nothing to map verbatim, fail-closed) + the 60-180-day
  companion; Sonoma county datasets (no city/ZIP/coords — cannot scope or geocode).
  Receipts: docs/source-registry.md "CALIFORNIA WIRE PASS". Reproducible seed:
  docs/california-development-reports-seed.sql.
- 🟢 **UTAH + ARIZONA MAPS COVERAGE PASS — 5 first-party sources wired; UT 16→102 and AZ
  38→74 ZIP pages carrying REAL map records** (DB-verified 2026-07-27). Scope was the
  `0032Maps.IngestFeedInventory.xlsx` brief. **Config only — no connector, engine or schema
  change.** **New standing answer (so no session re-derives): the workbook's "Live" column is
  COVERAGE-GATE based, not record based** — a registry entry declaring `{state,county}` makes
  every ZIP page in that county count as Live even where no record lands. Measured as the brief
  actually defines Live ("actual source data populating the satellite, street and focus maps"),
  the true baseline was **UT 16/310 and AZ 38/364**, not the 65 and 136 the workbook reports.
  Always count `development_reports` sites with a non-null `source_registry_id`, excluding the
  EPA facilities floor. Wired: **tucson-commercial-building-permits** + **tucson-residential-building-permits**
  (AZ/Pima — the city's own PDSD `PermitsCode` MapServer layers 81/85; 4,805 + 19,388 rows;
  per-record Tyler EnerGov `CSS_URL` → RECORD precision; commercial has native POSTALCODE,
  residential has NO ZIP column so it rides spatial 3-mi — Pima 0→31 ZIPs, 12,112 records),
  **gilbert-energov-permits** (AZ/Maricopa — 214,662 rows, native AddressZip + per-record
  Latitude/Longitude columns), **casa-grande-active-development-sites** (AZ/Pinal — the ONLY
  wireable first-party per-record source found for Pinal; the county's own Accela FeatureServer
  fails DNS), and **udot-active-projects** (UT STATEWIDE — the Utah analogue of the workbook's
  own TxDOT-PIA "Utilities / Infrastructure" row; `coverage:[{state:'UT'}]` with no county, which
  the registry contract permits for a statewide dataset; 358 active projects lift **102 UT ZIPs
  across 14 counties**, incl. Weber 14/14 and Davis 10/14 which were fully dark). Anti-fabrication
  + map-render invariants across all 25,611 UT/AZ records from all 10 sources: **0 missing
  `record_url`, 0 missing coordinates** — coordinates are what make a record renderable, and all
  three map views (2D/satellite/focus) read the same `MAP_SITES` dataset, so a point that renders
  in one renders in all three. Bidirectional gate proof with live receipts: Tucson records ride
  ONLY Pima pages, Gilbert ONLY Maricopa, Casa Grande ONLY Pinal, UDOT only UT counties.
  **Two more standing answers:** (a) **ArcGIS Online `search` with a `bbox` does NOT geo-filter** —
  UT and AZ bboxes returned identical result sets full of Louisville KY / Charlottesville VA /
  Kisumu Kenya lookalikes, so `bbox` is not a substitute for `orgid:` scoping; discovery must go
  through per-portal DCAT catalogs. (b) **`column_map` arrays JOIN values, they do NOT fall back**
  (`readCol`, `sources/arcgis.ts`) — so a multi-field date fallback is unavailable and one date
  field must be chosen on live non-null counts (UDOT `start_dat` 43/358 was rejected for
  `created_dt` 358/358 after a smoke refresh emitted 11 of 12 records with no date).
  **Still dark and documented, not wired:** UT Washington/Iron/Tooele/Cache-city and AZ
  Navajo/Coconino/Mohave/Cochise/Yuma/Santa Cruz/Apache have no wireable first-party per-record
  permit source — an unusable source is documented, never wired. Pima County's own
  `Development Permits`/`Development Plans` are live and fresh but **polygon** geometry, and the
  arcgis connector flattens point geometry only. Receipts: docs/source-registry.md
  "UTAH / ARIZONA MAPS COVERAGE PASS".
- 🟢 **ARIZONA IS LIVE UNDER THE SUBSTANCE GATE — 364/364 modeled AZ ZIPs cached, 2
  first-party permit sources, 230 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Eleventh development state, state 3 of the four-state run. **293 pass +
  71 coverage_coming honest empties** (rural desert ZIPs — Navajo/Apache/Cochise; valid);
  **0 unsourced, 0 point sites missing coords. 37 of 364 ZIPs dev-backed (10%), 3,430
  dev records.** Sources: **mesa-building-permits** (Socrata dzpk-hxfb, fresh 07-14;
  22 statuses verbatim incl. BOTH hyphen and en-dash 'Finaled – C of C Required'
  variants; 47-type whitelist — **standing answer: Socrata group-by vocab is silently
  truncated by $limit; page with $offset until exhausted**, the missing S–Z page carried
  Single Family (Detached) 18,461+12,555) and **scottsdale-building-permits** (classic
  ArcGIS Server table — FIRST consumer of the additive `spatial_latlng_cols`
  attribute-bbox option; **standing answer: IIS caps GET query strings at 2,048 chars
  (404.15), so long verbatim whitelists 404 as GETs — `getWithBackoff` now auto-switches
  to form-encoded POST past ~1,900 chars, offline-tested**). Smoke receipts: 85201 →
  170/170 emitted 0 unmapped; 85251 → 18/18 after the POST fix. Not wired: Maricopa
  PermitHistory (application queue, no status semantic), Phoenix (no first-party
  per-record dataset — the CKAN hit is a 1 KB HUD aggregate). Receipts:
  docs/source-registry.md "ARIZONA WIRE PASS". Reproducible seed:
  docs/arizona-development-reports-seed.sql.
- 🟢 **MARYLAND IS LIVE UNDER THE SUBSTANCE GATE — 315/315 modeled MD ZIPs cached, 4
  first-party permit sources, 239 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Twelfth development state, state 4 of the four-state run — the CA/AZ/MD
  trio is CLOSED. **283 pass + 32 coverage_coming honest empties; 0 unsourced, 0 point
  sites missing coords. 44 of 315 ZIPs dev-backed (14%), 6,755 dev records.** Sources:
  the **Montgomery County trio** (Socrata res m88u-pqki / com i26v-w6bd / demo b6ht-fw3x,
  fresh 07-15; FIRST consumer of the additive socrata **dot-path readCol** for the nested
  `location.latitude/longitude` columns; recency rides `addeddate` so Open applications
  stay visible pre-issuance) + **baltimore-county-permits** (the county's own ArcGIS
  Server, native ZIP + per-record lat/lng columns, ISSDATE fresh 07-15, 11-class verbatim
  whitelist). **Baltimore city stays un-wired — the recon's DECISION NEEDED stands** (an
  issuance ledger with no status and no work-type column: minor-repair noise like "Repair
  one damaged rafter" cannot be dropped at source; founder call, logged, non-blocking).
  **Standing answer (found at go-live): a state seed's ZIP list must be generated FROM
  the live communities rows (level='zip' by state), never from the recon-pass county
  list** — the outage-night MD seed missed Prince George's (36) + Queen Anne's (16); the
  52-ZIP gap was filled from the same pinned zipcodes v3.0.0 source (seed appendix).
  Receipts: docs/source-registry.md "MARYLAND WIRE PASS". Reproducible seed:
  docs/maryland-development-reports-seed.sql.
- 🟢 **PENNSYLVANIA IS LIVE UNDER THE SUBSTANCE GATE — 560/560 modeled PA ZIPs cached
  (incl. the PHILADELPHIA COUNTY EXPANSION), 2 first-party permit sources, 522 pages
  auto-indexable (no manual flip)** (DB-verified 2026-07-16). Thirteenth development
  state, Tier 1 state 1 of 17 in the founder wire order, and the first with a **Carto
  source**: the new ADDITIVE `sources/carto.ts` connector (Carto SQL API — raw
  PostgreSQL/PostGIS over HTTP; geometry extracted in the SELECT via `ST_Y/ST_X` so
  records place by their OWN point; **ZIP+4 handled with a prefix `LIKE '<zip>%'`** and
  the emitted zip truncated to 5; recency as a PG interval; fail-closed statuses;
  SQL-error quarantine; 16 offline fixture tests incl. a bidirectional gate proof)
  carries **philadelphia-li-permits** — the L&I permit ledger on `phl.carto.com`, fresh
  2026-07-10 (the city's normal batch cadence), Building/Residential Building/
  Demolition/Zoning kept + 12-value verbatim typeofwork whitelist (trades/re-roof noise
  dropped at source), Issued→approved / Completed→operating / Amendment-*→proposed /
  Expired+Cancelled+Withdrawn+Stop Work+Refused+Denied→exclude, dataset-precision
  record_url (OpenDataPhilly is retired/404 — the SQL endpoint is the machine URL,
  Boulder precedent). Philadelphia pages exist because the **Philadelphia County
  expansion** (migration `philadelphia_county_zip_expansion`, NYC-borough/Boston-Suffolk
  precedent) added the county root + 46 `level=zip` pages (19118/19128 stay Montgomery,
  19153 Delaware — Census crosswalk, most-specific wins); PA 514→560 ZIP pages, 0 dup
  slugs. Plus **pittsburgh-pli-permits** (WPRDC **CKAN — connector reused, zero new
  code**; fresh 2026-07-15, 63,520 rows; 4-type permit whitelist of 14 enumerated;
  13 verbatim statuses; native zip_code + per-record lat/lng). Every modeled PA ZIP has
  a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized page —
  **551 pass + 9 coverage_coming honest empties; 0 unsourced, 0 count mismatches, 0
  point sites missing coords**. **72 of 560 ZIPs dev-backed (13%), 15,246 dev records**
  (Philly 10,490 across 45 ZIPs; Pittsburgh 4,756 across 27). Bidirectional gate proof
  with live receipts: philadelphia-li-permits rides ONLY Philadelphia County pages,
  pittsburgh-pli-permits ONLY Allegheny pages. Firm rejects with receipts: Allegheny
  ACCD (a stormwater engineering extract — no zip/address, rejected on schema),
  OpenDataPhilly (retired portal), Montgomery DCAT hub live but 0 permit datasets, six
  county-hub URL guesses 404 (Bucks/Chester/Lancaster/York/Delaware/Centre → nightly
  reprobe list; their ZIPs ship on the EPA facilities floor). Receipts:
  docs/source-registry.md "PENNSYLVANIA WIRE PASS". Reproducible seed:
  docs/pennsylvania-development-reports-seed.sql.
- 🟢 **FLORIDA IS LIVE ON THE FACILITIES FLOOR — 441/441 modeled FL ZIPs cached, 0 permit
  sources (all four metro candidates REJECTED with receipts), 398 pages auto-indexable**
  (DB-verified 2026-07-16). Fourteenth development state, Tier 1 state 2 of 17. The first
  state where recon found real candidates but **live smoke rejected every one** — the honest
  outcome the anti-fabrication rules exist for: **Fort Lauderdale** perfect schema but
  STALLED at 2021-01-05; **Orlando** fresh same-day but UNGEOLOCATABLE at source
  (geocoded_column populated on 6% of 1.1M rows / 6 rows in the last year, street-only
  addresses, no ZIP column — Somerville precedent); **Tampa** live + fresh on the city's own
  server but the WAF 403s Supabase edge-runtime egress (identical URL 200 from pg_net —
  IP-range block, UA-invariant); **Miami** live + fresh but the host answers edge requests
  ~30-60s each size-invariant, so the report can't fit the worker budget (546/546/546/504
  across five smoke rounds; a Detroit control ran 200 mid-investigation proving the arcgis
  path healthy). Broward/Hillsborough/Miami-Dade county hubs carry no permit datasets; St.
  Pete has no catalog. Two ADDITIVE arcgis connector options shipped from the investigation
  and stay (default-off): **`out_fields`** (project mapped columns — outFields=* on wide
  dense-metro rows is a CPU hazard) and **`page_size`** (fewer, larger pages for slow
  hosts). Every modeled FL ZIP has a cached row (zipcodes v3.0.0, 0 quarantined) and a
  materialized page — **425 pass + 16 coverage_coming honest empties; 0 unsourced, 0 count
  mismatches, 0 point sites missing coords; 8,807 EPA facilities**. All rejected sources →
  the nightly reprobe list. Receipts: docs/source-registry.md "FLORIDA WIRE PASS".
  Reproducible seed: docs/florida-development-reports-seed.sql.
- 🟢 **OHIO IS LIVE UNDER THE SUBSTANCE GATE — 335/335 modeled OH ZIPs cached, 3
  first-party permit sources, 305 pages auto-indexable** (DB-verified 2026-07-17).
  Fifteenth development state, Tier 1 state 3. Three metros on existing connectors,
  zero-to-minimal new code: **Cincinnati** (Socrata BLDS ledger uhjb-xac9, fresh
  same-day, native zip + per-record link), **Columbus** (ArcGIS, nightly, native
  ZIP + ACA_URL — dense cores needed the additive `out_fields`+`page_size`
  projection, 2,413 wide rows/ZIP = the Miami CPU-hazard class), **Cleveland**
  (ArcGIS status_const issuance ledger via corrected-URL retry to
  data.clevelandohio.gov; per-record Accela URLs; spatial 3-mi). **323 pass + 12
  coverage_coming; 0 unsourced, 0 coordless, 0 count mismatches; 114 dev-backed
  (34%), 142,502 dev records.** Receipts: docs/source-registry.md "OHIO WIRE PASS".
  Reproducible seed: docs/ohio-development-reports-seed.sql.
- 🟢 **TENNESSEE IS LIVE UNDER THE SUBSTANCE GATE — 201/201 modeled TN ZIPs cached,
  1 first-party permit source, 159 pages auto-indexable** (DB-verified 2026-07-17).
  Sixteenth development state, Tier 1 state 7. **Nashville** (ArcGIS, Metro
  Nashville-Davidson) wired on the existing connector — found via corrected-URL
  retry: Nashville MIGRATED Socrata→ArcGIS Hub (the old catalog path 404s "Cannot
  GET"; standing answer: that means platform migration, pull the Hub DCAT before
  rejecting). Fresh 2026-07-15, native ZIP + Lat/Lon, status_const issuance ledger,
  12-value construction whitelist of the 34-value domain. **182 pass + 19
  coverage_coming; 0 unsourced, 0 coordless; 31 dev-backed (Davidson), 8,902 dev
  records.** Memphis/Knoxville/Chattanooga rejected with receipts (Memphis no Hub
  ledger, Knoxville private hub, Chattanooga dead Pantheon shell). Receipts:
  docs/source-registry.md "TENNESSEE WIRE PASS". Seed:
  docs/tennessee-development-reports-seed.sql.
- 🟢 **NEW JERSEY / CONNECTICUT / MISSOURI ARE LIVE ON THE EPA FACILITIES FLOOR**
  (DB-verified 2026-07-17). Tier 1 states 4/5/6 — no wireable per-record permit
  source survived recon (full receipts in the respective WIRE PASS sections):
  **NJ** 359/359 cached (355 pass + 4 empty; 354 indexable) — the mandated DCA
  dataset is aggregate-by-design (no address/ZIP), Jersey City is a planning-PDF
  library, Newark Cloudflare-walled; **CT** 288/288 (282 pass + 6 empty; 254
  indexable) — state publishes only aggregates, Hartford's Socrata decommissioned;
  **MO** 264/264 (241 pass + 23 empty; 200 indexable) — KCMO's BLDS ledger STALLED
  2025-05-09 (top reprobe candidate), STL RDX host unreachable dual-egress. All
  three: 0 unsourced, 0 coordless. Seeds: docs/{new-jersey,connecticut,missouri}-development-reports-seed.sql.
- 🟢 **84302 (Brigham City) prototype detail** (DB-verified): facilities 23 · development 41 ·
  proposed 41 · approved 0 · 64 sites · 0 unsourced; the page surfaces upcoming hearings as
  "comment windows open" (a live, date-derived count from each notice's `meeting_date`). Route:
  `homesignalmap.html?zip=84302` (pretty `/development/84302` redirects via `404.html`).
  Same egress caveat as the alerts builds — not eyeballed live from the sandbox; `verify-development`
  CI does the live browser check. City-council planning feeds beyond Box Elder County are the
  deferred engine-coverage item (logged, not blocking).
- 🟢 **`homesignalmap.html` is the full canonical page — THREE map views** (founder's refined
  Leaflet / Three.js / MapLibre page, ported and wired to live data): **2D map** (Leaflet + OSM),
  **3D aerial** (Three.js isometric blocks — built=green, approved=blue, proposed=orange wireframe,
  with orbit / time-of-day / "From home"), and **3D satellite** (MapLibre GL + Esri imagery + AWS
  terrarium terrain). All three share one dataset via `MAP_SITES`; the legend doubles as
  built/approved/proposed filters; the radius selector (½/1/2/3/5 mi) drives the address view.
  Libraries load from **jsDelivr** (CSP: self + jsDelivr for scripts, `worker-src blob:` for
  MapLibre, imagery hosts allow-listed). The **address box stays live** (`{address,radius_mi}`
  unchanged); ZIP mode reads the cache and centers on the centroid with **no "this address" pin
  until the resident searches**. `render()` drops any unsourced site and sets `window.__HS_SITES`;
  the Leaflet map lives in an inner `#mapInner` so the verifier's `#map .leaflet-container`
  selector matches even for an empty ZIP.

---

### ✅ A FACILITY COUNT EPA DID NOT CONFIRM TODAY SHOWS WITH ITS DATE (2026-10-23, Washington audit step 4)
When `development_reports.facilities_unavailable` is true, Map 1's counter and the ZIP page strip used to show a dash.
They now show the stored count with the day it was last confirmed ("· last confirmed Sep 10, 2026"), decided once by
`HS.facilityCount` (`lib/templates.js`). Basis, measured 2026-10-23 over the 2,045 flagged pages: all 1,570 with a stored
count above zero carry a facility clock (`facilities_refreshed_at`) older than the core refresh, i.e. the day of the last
real EPA answer; all 475 with a stored zero carry a clock equal to the core refresh, so a zero is never a confirmed zero
and stays a dash. No clock, or the ZIP has no facility measurement, also stays a dash. The outage note no longer names the
fixed date "2026-08-09" (false of every page flagged since). Tests: `test/facilities-unavailable-copy.test.mjs`
(the rule run on the shipped file), `test/map1-facility-count-dated.browser.test.mjs`.

