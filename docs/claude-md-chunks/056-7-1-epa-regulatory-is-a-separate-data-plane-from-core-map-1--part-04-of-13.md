<!-- CLAUDE.md lines 4499-4636 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 4 of 13 -->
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
<!-- END chunk 4 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
