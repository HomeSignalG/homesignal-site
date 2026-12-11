<!-- CLAUDE.md lines 2588-2706 | piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | chunk 1 of 3 -->
## 7.13 MAP 1 SERVES ONE N5 GENERATION, AND ONLY ACTIVATION CHANGES WHICH (2026-09-25 — APPLIED; GENERATION PATH NOT YET RUNNABLE)

**DDL of record: `docs/n5-generation-publish.sql` (PART A additive · PART B concurrent indexes ·
PART C key swap + serving splice). ✅ APPLIED TO PRODUCTION 2026-09-25** (founder "go", after the
disk was raised to 24 GB): PART A via `db-sql.yml` from a byte-equal copy of lines 1-1041 (HTTP
201); PART B statement by statement (4 unique indexes valid, ~300 MB; 3 NOT NULL checks
validated); PART C via `db-sql.yml` from a byte-equal copy of lines 1085-1259. **Map 1 was
fingerprint-identical before and after**: 8 ZIPs × {`app_zip_projects_markers`,
`app_projects_for_zip`, `app_zip_geography_state`} and the national 12,722-row
`app_zip_geography_state` md5 `ba55a243b1f4dfc8f7aee0b80ae15530`. The only serving generation is
still `legacy-phase1-2026-09-01` (ACTIVE_LEGACY).

- ⚖️ **2026-09-29 — MAP 1 REBUILDS ITSELF, ONCE A DAY, AND SWITCHES ONLY WHEN EVERY CHECK
  PASSES** (founder: "swap automatically once check pasees"; "keep 2"). Nobody dispatches runs.
  - **Trigger:** pg_cron job 69 `n5-generation-dispatch` (`47 * * * *`) POSTs a
    `workflow_dispatch` of `n5-generation.yml` with `mode=work, max_shards=200, auto=1`, using
    `vault.github_actions_pat` (the digest's credential; its fine-grained token
    `homesignal-dashboard-dispatch` was given `homesignal-site` Actions read/write on
    2026-09-29 — test dispatch HTTP 204, run `36636442855`). GitHub's own `17 * * * *`
    schedule stays as a second trigger; it drops ticks on this repo, pg_cron does not.
  - **The unattended tick** (`AUTO_LIFECYCLE=1`, no `GENERATION`; #1476): activates a READY
    generation left by an earlier tick; else opens `n5-national-<UTC date>` when nothing is
    BUILDING — at most one per 20 h, never after a FAILED newest build, and only with free disk
    ≥ the 2,048 MB floor + 3,500 MB (the shard's own `disk_free_mb`); works shards and publishes;
    once the build is complete, calls `geo.n5_generation_mark_ready` then
    `geo.n5_generation_activate` through `heavy(..., verify=)`. **The database gates still
    decide**: a refusal turns the tick red and the generation stays where it is.
  - **Keep two** (founder, 2026-09-29): after every activation, and at the start of each tick,
    `retire_superseded()` discards every SUPERSEDED generation except the serving one's
    predecessor (`geo.n5_generation_discard`) and deletes its capture from
    `preservation.app_project_identity` (~1.1 GiB each; discard does not touch it). Never a
    FAILED generation, never a generation on a PROTECTED snapshot: `phase1-2026-09-01` is
    protected (founder ruling 2026-09-01) and `guard_frozen` refuses the delete anyway, so
    `legacy-phase1-2026-09-01` and its capture stay. A DELETE does not shrink the database;
    autovacuum makes the space reusable and the next build's inserts reuse it.
    Proven on a disposable Postgres through the real orchestrator (`run_lifecycle.py` E17-E24:
    two unattended ticks build and switch two generations; the one two back loses its rows and
    capture; the predecessor and the protected legacy capture are untouched); 4 of 4 breaks fail it.
  - 🔴 **THE RETIRE STEP STOPPED THE DAILY BUILD FOR 4 DAYS (2026-10-02 → 10-06) — FIXED 2026-10-06.**
    Every tick died at `STOP: SQL retire candidates failed HTTP 400 … 57014 statement timeout`,
    before it could open `n5-national-<date>`; `n5_map1_build` paged at 02:10Z on 10-06
    ("serving map captured 83.6h ago"). Measured: the candidate query carried the two "still has
    rows" probes as **correlated** `EXISTS` subqueries, so the planner priced an average-sized
    generation and chose a sequential scan of `geo.zip_authoritative_membership` (1.8 GB) and
    `preservation.app_project_identity` (5.7 GB) per candidate. An already-retired generation has
    no rows, so its probe read the whole table and found nothing: four retired candidates
    (09-25, 09-27, 09-29, 09-30) exceeded the 120 s limit, on every tick, from at least
    2026-10-05 09:45Z. With a **literal** id the same probe is an index-only scan (cost ~1.7;
    all eight probes together 5.7 ms, `Heap Fetches: 0`). The candidate list now reads only
    `geo.n5_generation`; `_has_rows_sql` / `_has_snapshot_sql` probe each candidate separately.
    ⚠️ **It only appears once a retired generation exists** — the first ticks with candidates
    that still held rows were cheap, which is why #1476's tests and first run did not see it.
    Pinned by `scripts/test_n5_auto_lifecycle.py` §8b (6 checks fail on the old code).
    ⚠️ **Separate, transient, the same morning:** one tick at 07:47Z failed `FGA Authentication
    Error. Unauthorized` (HTTP 500) from the Supabase management API; the next hour's did not.
  - 🟠 **THE NIGHTLY CHANGE-OBSERVATION WINDOW WAS ~3% SHORT, AND THE ALARM WAS RIGHT (2026-10-07).** `dev_change_observation`
    paged "no daily pass has reached 'nothing due' in 48 hours". Not a bug and not a bad alarm: pg_cron job 74
    (`dev-change-observe`, `*/5 2-7`) holds 72 calls sized at 200 ZIPs, but about 19 of them a night stop on the 60 s cap on
    large ZIPs, so the night averages ~171 and observes ~12,300 of 12,722; ~400 ZIPs slip to the next night.
    **"completed" means some tick found nothing due, not that every ZIP was covered.** Fixed by widening the window to
    `*/5 2-8` (84 calls, ~14,300 ZIPs, ends well before the 13:17 `verify-communities` run). **The 48-hour threshold is
    unchanged (founder: "leave 48 hour")**; the structural pin now prices capacity at the measured ~170 a call, not 200.
  - **Alarm:** `n5_map1_build` in `pipeline_health_tick()` (homesignal-ingest #637): fails on a
    build with no progress for 6 h, on no build running while the serving map was captured
    > 72 h ago, and on two builds in flight at once.
  - ⚖️ **FIX 5 (2026-10-08): READY IS NOT ENOUGH — A GENERATION SWITCHES ONLY WITH A PASSED
    PRE-ACTIVATION PROOF** (founder: "prove it before activation … do not activate simply because
    Steps 1–4 are fixed"). The tick now runs READY → **prove** → ACTIVATE.
    - **Data half** (`geo.n5_generation_preactivation_problems`, Part D D14): prefix receipts equal the
      rows they describe and no row sits outside one; no status row outside the registry, and every
      boundary_complete status declares its own membership count; the canonical ZIPs without a
      boundary are EXACTLY the declared Fix 4 list (`docs/maps-coverage/fix4/no-boundary-zip-classification.csv`,
      read by the orchestrator, never transcribed); no member on an unmeasured ZIP; every (ZIP,
      project) the serving generation shows and the candidate does not is explained (moved, an
      unresolved outcome, or left the capture). Measured 2026-10-08 on 10-07 vs 10-06: all 0, controls
      584 receipts · 706 declared (md5 `7d1bf19a…`, equal to the CSV) · 1,000 exits (771 left the
      capture + 212 POINT_REJECTED).
    - **Browser half** (`scripts/n5_preactivation_browser.mjs`): ~16 sample ZIPs (changed ones first,
      one unmeasured, then a deterministic spread) rendered in the real `homesignalmap.html` under BOTH
      generations; each render must equal what the shipped builder makes from that generation's
      answer, by identity and position, and the page's difference must equal the answers'. Answers are
      read through `geo.n5_zip_projects_markers_at`, the one function Map 1's reader itself calls
      (`docs/map1-zip-read-generation.sql`; serving answer = public answer is checked per ZIP).
    - `geo.n5_generation_record_proof` records every proof, failed ones included; ACTIVATE (Part H)
      accepts only the NEWEST proof, only if it passed, only against the generation STILL serving, and
      recomputes the data half. A failed proof stops the tick red and leaves the generation READY; the
      next tick proves again. `prove_dry` rehearses the browser half on real data and records nothing.
    - Proofs: `run_suite.py` P0–P10 (+ M23–M29), `run_lifecycle.py` E13b–E27, `run_part_h.py`,
      `run_map1_generation.py`, `test/n5-preactivation-browser.browser.test.mjs` (6 probe mutations killed).
    - ✅ **LIVE 2026-10-08, and the first real switch passed it.** Applied in order, each read back:
      the reader split (ledger `20261008155253 map1_zip_read_generation`, stored text = the file,
      md5 `49ef1a03…`; reader `83f36dcc…`, `n5_zip_projects_markers_at` `0c8b9f8f…`), then Part H
      (ledger `20261008155407 n5_generation_publish_part_h`, md5 `0a54d2a6…`; activate `6e7ce8ad…`,
      problems `95eb269f…`, record_proof `b8164d98…`; proof table RLS on, 0 visitor grants).
      `n5-national-2026-10-08` then went READY → proof #1 **passed** 20:18:41Z against 10-07
      (`problems {}`, browser 16 ZIPs, 0 mismatches, 4 changed; declared list md5 `7d1bf19a…`) →
      ACTIVE 20:19:19Z (tick run `37834527002`). After: the public reader equals 10-08's answer on
      6/6 checked ZIPs and differs from 10-07's on 5 of them (control).
    - ⚠️ **`prove_dry`'s reader-parity control first compared the BASELINE with the public reader**,
      so its first run (`37804664654`) failed on exactly the 8 ZIPs that changed 10-06 → 10-07 while
      the browser half passed 16/16. It now compares the serving generation (#1722, E27); `prove`
      was never affected, since there the baseline is the serving generation. While a build runs, a
      queued `prove_dry` is usually replaced by the next tick in the one-run concurrency queue.
  - **Disk:** the provisioned size is READ from the Supabase Management API
    (`/v1/projects/<ref>/config/disk`, `attributes.size_gb` GiB, minus 512 MiB) once per run, so
    an autoscale resize needs no edit (founder, 2026-10-01: "i can not be doing this for years").
    `DISK_TOTAL_MB` (`36352`, the 2026-09-29 36 GB reading) is the FALLBACK when that read fails;
    the run log prints `provisioned disk MB … [source]`. The 2,048 MB floor is unchanged. One
    build ≈ 2.9 GiB. Pinned by `scripts/test_disk_size.py`.
    ✅ Verified live 2026-10-01 18:27Z (run `36901928216`): `provisioned disk MB 36,352
    [Supabase disk config (36 GB)]`.
  - **A halted shard is retried, up to 3 tries.** `n5_claim_shard` never reclaims a `halted`
    shard, so one timeout used to leave a build unable to finish. Unattended ticks now put a
    halted shard tried fewer than `MAX_SHARD_ATTEMPTS` (3) times back to `pending` before
    claiming; a rerun deletes its own partial slice and every gate runs again. A shard that
    halts 3 times stays halted and `n5_map1_build` alarms. Seen first 2026-10-01: shard 010
    of `n5-national-2026-10-01` timed out freezing ZIP 01001 minutes after the 2.9M-row open,
    while the next 145 shards ran clean (requeued by hand once, attempts 1).

<!-- END chunk 1 of 3 of piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | continue with the next chunk -->
