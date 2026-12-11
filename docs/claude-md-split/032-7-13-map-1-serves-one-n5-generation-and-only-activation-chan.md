<!-- CLAUDE.md lines 2588-2922 -->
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

- ✅ **2026-09-29 — THE SECOND NATIONAL GENERATION IS SERVING: `n5-national-2026-09-27`
  (ACTIVE since 20:30:14Z; `n5-national-2026-09-25` is its predecessor, so `rollback` restores
  it exactly).** READY passed on the first attempt — no INV-1 gap, confirming the Part F fix.
  - **Serving == candidate:** membership **911,527**, fp `1958341294288126` · markers
    **1,018,870** · status **12,722**. The pre-switch serving fp re-measured equal to the value
    recorded at the first activation (`1945248397386972`), so nothing moved underneath.
  - **Newly visible: 9,966 projects · 633 ZIPs** (`geo.n5_generation_entries`), led by
    miami-building-permits 4,157 and tempe-building-permits 3,100 — the sources whose rows were
    re-created after the 09-25 cutoff. 85282 / 33133 / 33127 render 1,184 / 2,494 / 1,558 markers,
    all `boundary_complete`.
  - **Left: 3,831 projects** = 3,751 no longer in `public.app_projects` + 60 re-created after this
    build's cutoff (2026-09-27 16:59:37Z; the next generation recovers them) + 20 `POINT_REJECTED`.
  - Operationally: GitHub's hourly schedule dropped several ticks; the build was driven by
    dispatches plus the ticks that did fire. `open` got a 524 and committed — fixed for the next
    open by #1398 (open now proves a lost response from state).

- ✅ **SUPERSEDED 2026-09-27 — THE GENERATION PATH RAN END TO END AND MAP 1 NOW SERVES
  `n5-national-2026-09-25` (ACTIVE since 15:00:49Z; `legacy-phase1-2026-09-01` is SUPERSEDED and
  recorded as its predecessor, so `rollback` restores it exactly).** The heading and the ⛔ bullet
  below are the dated receipt of 2026-09-25; read this first.
  - **Serving == candidate, fingerprinted:** membership **905,390** rows, order-independent fp
    `1945248397386972` (was 901,465 / `1936506161376757` — re-measured equal to the pre-activation
    baseline immediately before the switch) · markers **1,012,663** (was 1,004,080) · status
    **12,722** (was 12,719) · **874,158** projects. Sample ZIPs through `app_zip_projects_markers`:
    97503 1,852 markers · 97502 1,528 · 40207 837, all `boundary_complete`.
  - **Newly visible (`geo.n5_generation_entries`): 68,575 (ZIP, project) pairs · 66,491 projects ·
    2,618 ZIPs.**
  - ⚠️ **AND 64,130 PROJECTS LEFT MAP 1 — measured, not inferred from the +3,925 net.** Split,
    summing exactly: **57,307** no longer exist in `public.app_projects` at all (their sources
    pruned them; the legacy build had kept serving records the canonical table had dropped) ·
    **6,691** still exist but were **re-created after the cutoff** (`created_at` 2026-09-26 00:16Z →
    09-27 08:15Z against cutoff 2026-09-25 22:01Z — Miami, Tempe and others re-ingest by
    delete-and-insert), so the frozen snapshot does not contain them; **the next generation
    recovers them** · **131** `POINT_REJECTED` · **1** `NO_INTERSECTION_WITH_GENERATION_ZCTAS`.
    57,307 + 6,691 + 131 + 1 = 64,130.
  - **READY first refused on INV-1 (17 of 1,031,884 keys, reported as 18 over chunks), and INV-1
    was right.** Both causes were in `geo.n5_gen_record_unresolved` and fixed at the cause by
    #1392 / Part F (md5 `26db5d6c…` → `7264883d…`): the catalogue join used the raw registry_id
    while the shard files a registry-less key under `'(null)'` (5 `tdlr_tabs` keys →
    `REGISTRY_NOAUTH`), and a publisher that timed out in its shard had no class (10 kytc + 2
    wisdot keys → `RECOVERY_PUBLISHER_UNREACHABLE`, read from that shard's persisted report). No
    catch-all was added. Unresolved total **54,725**.
  - Receipt: `docs/maps-coverage/N5-GENERATION-RUNNABILITY-AUDIT-2026-09-25.md` §"Outcome".

- ⛔ **THE GENERATION PATH (`open` → `work` → publish → `ready` → `activate`) HAS NEVER RUN END TO
  END AGAINST PRODUCTION, AND IT CANNOT YET.** The first real `open` (run `36172375498`) was
  refused, wrote nothing, and a read-only audit of the whole path against the LIVE catalog then
  found **11 blocking defects**, each adversarially verified. Receipt, evidence and fix class for
  each: `docs/maps-coverage/N5-GENERATION-RUNNABILITY-AUDIT-2026-09-25.md`. **Do not dispatch
  `open` again until they are fixed** — a re-run after the capture commits and before the
  generation row exists leaves ~1.4 GB of orphaned snapshot rows under a name `open` then refuses.
  🔑 The executable suite passed because its fixture is more permissive than production and seeds
  evidence nothing in production writes; **a green suite here proved the design, not the run.**

- **Map 1 reads only the ACTIVE / ACTIVE_LEGACY generation**, through `geo.n5_serving_membership`
  / `_marker` / `_status`. Every reader of the base tables is spliced onto those views in PART C,
  which aborts if any reader it did not name still reads a base table.
- **Candidate rows are written only while their generation is BUILDING.** The database enforces
  this (`geo.n5_generation_row_guard` on all four serving-plane tables), so a build can never
  touch what residents see, and the old in-place writers fail closed.
- ⛔ **`n5_boundary_first.py`, `n5_unit_a_shadow.py` and `n5_a3_markers.py` (except `bench`)
  are RETIRED.** They deleted and re-inserted the SERVING rows prefix by prefix, with no
  generation. Do not re-run them through `phase2-b1-zcta.yml`. The one writer is
  `n5_orchestrate.py` → `scripts/n5_publish.py` → `geo.n5_gen_publish_prefix`.
- **Lifecycle:** `open` → `work` (shards, then publish every prefix, then
  `geo.n5_gen_record_unresolved`) → `ready` (`geo.n5_generation_mark_ready`) → `activate`. The
  COMMIT of `geo.n5_generation_activate` is the only serving switch; no rows are copied.
  `rollback` restores a superseded generation by state alone.
- **"Newly visible on HomeSignal" is derived, not stored:** `geo.n5_generation_entries(G)` =
  G's membership minus its predecessor's. It includes geography corrections, so it never means
  "new project". It is derivable only while the predecessor's rows exist, and discard refuses
  the serving generation's predecessor.
- **ONE AUTHORITY — `public.app_zip_geography_cutover` is no longer a serving switch.** It was the
  legacy build's per-ZIP rollout flag. `app_projects_for_zip` (the ZIP page, `development.html`,
  `property.html`, `properties.html`) served Development only where it was enabled, while Map 1
  never consulted it. PART C derives both `app_projects_for_zip` and `app_zip_geography_state`
  from the serving generation. Measured 2026-09-25: enabled-and-verified = the 12,013
  boundary_complete ZIPs exactly (0 either way), so no output changes today. The table stays as
  the historical rollout record; only the diagnostic `refresh_maps_zip_export` (no readers)
  still reads it.
- **Publication scope = shard prefixes ∪ every canonical prefix** (`geo.n5_generation_publish_scope`).
  Shards alone would leave **40 prefixes / 445 ZIPs** with no status; **442** of those serve a
  measured zero today and would regress to 'unknown' on activation.
- ✅ **FIX 3 (2026-09-29): THE OTHER 3 OF THOSE 445 — 94128, 95219, 99128 — HAD NO ROW IN THE
  LEGACY GENERATION AT ALL, AND HAVE SERVED `boundary_complete` SINCE 2026-09-27.** Each is the only
  canonical ZIP of its prefix, and the retired legacy writer built only shard prefixes. **A status
  row must also be the RIGHT one**: READY/ACTIVATE now refuse `canonical_zip_status_disagrees_with_boundary`
  (status vs `geo.zcta_boundary`, both directions; Part D D11, applied by Part G on 2026-09-29
  23:56Z, live `md5(prosrc)` `66f5995d…`). Receipt:
  `docs/maps-coverage/N5-FIX3-THREE-ZIP-SERVING-GAP-2026-09-29.md`. `pending` now has no live member
  by design; `verify-map1-zip-states` exercises it synthetically and fails if any of the three reads it.
- **Proof:** `test/n5_generation_pg/run_suite.py` (78 assertions + 22 mutations, all killed; run
  2026-10-01 on PostgreSQL 16) via `n5-generation-publish-suite.yml`;
  `test/n5-generation-publish.test.mjs` (84 static checks); `run_part_g_rollback.py` (15 checks).
  *(This line read "58 assertions + 10 mutations … 53 static pins" until 2026-10-01; it went stale
  as Parts D-G added tests.)*
- **Part G rollback:** `docs/n5-generation-publish-part-g.rollback.sql`. It is generated by
  `build_part_g.py`, fingerprint-proven to restore the pre-Part-G body (`611926…`), and NOT
  applied. Use it only if the boundary-agreement check refuses a correct build. Then revert
  D11 in Part D too. The first real build under the check, `n5-national-2026-09-29`, was activated
  2026-09-30 12:22Z with 0 disagreements.
- ✅ **FIX 4 (2026-10-01): OF THE 706 `not_measured` ZIPs, 0 ARE HOMESIGNAL BOUNDARY OMISSIONS.
  704 are legitimate non-ZCTA ZIPs and 2 (84684, 84685) are ZIPs whose existence is not established.
  All 706 stay `not_measured`.**
  - Split, from zipcodes 3.0.0 (its types and decommissioned flag are unitedstateszipcodes.org data,
    not USPS's): PO Box 498 · unique 107 · standard ZIP with no Census ZCTA 52 · decommissioned in
    the dataset 47 · not in the dataset 2.
  - `geo.zcta_boundary`'s 33,791 codes are md5-identical (`7e927a8e…`) to Census TIGERweb's 2020
    ZCTA set. 0 of the 706 are in it. The Census code sets are committed, so this re-checks offline.
  - ⛔ **Do not give any of them a polygon** (neighbour, centroid, radius or the 2010 delineation).
  - ✅ **THE 47 ARE BACK ON THE SITE, AS COVERAGE-LIMITED PAGES (founder, 2026-10-03). This replaces the
    2026-10-01 withhold ("take them off live site until i can investigate further"), which is gone.**
    The decommissioned flag came from a THIRD-PARTY dataset, not USPS; a missing Census ZCTA proves
    nothing about mail (PO-box and single-organization ZIPs have none and receive mail daily).
    - **TWO FILES, one generator (`scripts/build_zip_coverage.py`; `--check` re-derives both;
      `test/zip-coverage.test.mjs` fails on a hand edit).** The INTERNAL record
      `docs/maps-coverage/fix4/zip-coverage-internal.json` keeps the full provenance and is never
      deployed (`docs/` is outside the Pages artifact): `postal_status` · `postal_status_source` ·
      `postal_status_verified_at` · `zip_type` · `zcta_2010_status` · `zcta_2020_status` ·
      `map_coverage` · `page_mode` · `verification_notes`. The PUBLIC `lib/zip-coverage.json` is what
      browsers receive and is DERIVED from it: **only `zip_code`, `zip_type`, `map_coverage`,
      `page_mode`** per ZIP, plus the approved copy. No provenance, no review notes, no vendor or
      "decommissioned" wording, no place names. `validate_public` and a Pages step refuse any
      reintroduction. A ZIP with no entry is a standard page. All 47 are `unverified` /
      `third_party_flag` / never verified / `address_only`; **28 `specialized_zip`** (20
      single-organization + 8 PO box) and **19 `verification_pending`** (regular street ZIPs, incl.
      98205 and 98929, which had a 2010 area).
    - **Specialized heading (founder, 2026-10-03): "HomeSignal coverage for ZIP [ZIP]"**, which says
      nothing about the Postal Service. It replaced "This ZIP is active in HomeSignal".
    - ⛔ **NOTHING IS `retired` OR `active` WITHOUT USPS EVIDENCE.** The validator refuses either on a
      third-party flag, and `retired` only with `postal_status_source = usps_verified` and a date. That check
      runs on the INTERNAL record, which is the only place the evidence exists; the public file then
      carries just `page_mode: retired`. **The mode is decided ONCE, in `build_zip_coverage.py`**
      (`validate_public` refuses a mode outside the vocabulary and a `standard` entry with no Census
      area); `gen_zip_pages.py` reads it, and `shell.js` and the live verifier only check it is a known
      value, failing SAFE to `verification_pending` for one nobody built (2026-10-08: it used to be
      re-decided in three places). **The public file ships only the copy for modes in use, and the
      word "retired" is refused in it while no ZIP is retired** (the dormant text stays in the internal
      record).
    - **What a visitor gets:** `/community/<zip>/` keeps its normal URL, HTTP 200 and its usual Rule F
      robots/sitemap decision (never noindex merely for lacking a ZCTA). The page shows the founder's
      coverage panel plus its government notices, meetings and local news; **no ZIP map, no stat tiles,
      no development cards, no ZIP-wide count or "0 projects"**. `development.html` / `homesignalmap.html`
      with `?zip=` show the same panel (noindex, canonical to the document); an address search (lat/lng)
      near one of them is NEVER replaced. Primary CTA: the homepage address search (`/?near=<zip>`, a hint
      and focus only); secondary: the page's `#zip-nearby` section.
    - ⚠️ **The nearby link is absolute on purpose**: the generated documents set `<base href="/">`, so a
      bare `#zip-nearby` resolves to the HOME page. The browser test caught it.
    - The other 659 no-boundary ZIPs are UNCHANGED: they keep the standard page with the 2026-10-02
      "no mapped area" sentence. Extending the panel to them is a founder call, not done here.
    - Developer-only view (reads the INTERNAL record): `node scripts/zip-coverage-report.mjs [zip…]`. Tests:
      `test/zip-coverage.test.mjs`, `test/zip-coverage.browser.test.mjs`.
  - ⏸️ **84684 AND 84685 ARE WITHHELD TOO, AS UNVERIFIED, NOT AS RETIRED (founder, 2026-10-03).** They are
    now `page_mode unverified` in the coverage model (internal record: `postal_status unverified`,
    `map_coverage none`, the audit notes below; public file: the four fields only). No document, no
    sitemap entry, no sibling/city/project link, no redirect; the shell shows a noindex notice that says
    we could not confirm the ZIP is an active USPS ZIP. Neither is claimed retired, invalid,
    decommissioned, active or geographic. The old withheld list (`lib/withheld-zip-pages.json`) is gone:
    this ZIP-level decision and the 47-ZIP restore now share ONE mechanism.
    - **Why:** USPS lookup was unreachable (`tools.usps.com` blocked from the sandbox); both are absent
      from zipcodes 3.0.0 and Census 2010/2020 ZCTA. The names "West Mountain" / "Woodland Hills" are
      registry labels from Census place points, not USPS assignments. Do not derive locality, county,
      civic, map or related-ZIP content from them, and do not substitute 84651 (West Mountain's
      mailing ZIP in web sources) or 84653 (Salem / Woodland Hills) for them.
    - **Re-audit only after USPS or USPS City State Product verification.** Then change its entry
      in `scripts/build_zip_coverage.py`'s derivation (a verified ZIP type sets its page mode).
    - `canonical_zip_registry` is untouched: 12,722 rows, both ZIPs present (read 2026-10-03).
    - `scripts/verify-maps-rollout.mjs` no longer walks 84684 (it was the "hardest centroid" probe); no
      ZIP was substituted. `lib/generated/gov-notice-coverage.json` still lists both (a delivery lookup,
      never a page). `docs/maps-full-rollout-migration.sql` still carries the Census place points; they
      are inert while the pages have no page.
  - The class is decided only by `scripts/fix4_classify_no_boundary_zips.py`. Per-ZIP record:
    `docs/maps-coverage/fix4/no-boundary-zip-classification.csv`. Receipt:
    `docs/maps-coverage/N5-FIX4-NO-BOUNDARY-CLASSIFICATION-2026-10-01.md`.
  - ⚠️ **Fix 3's D11 check does NOT trust `geo.zcta_boundary` to be complete; do not re-derive
    that it does.** It was claimed during Fix 4 and retracted before merge (receipt §5). The
    publisher reads the sha256-pinned TIGER archive itself, so a deleted or short table disagrees
    with it and READY/ACTIVATE refuse (test B2).
- ⛔ **CAPACITY GATE: PRODUCTION MIGRATION/CUTOVER IS BLOCKED UNTIL VERIFIED DATABASE CAPACITY IS
  SUFFICIENT.** PART A and PART B each raise unless the operator sets `n5.verified_free_disk_mb`
  to an INDEPENDENTLY verified physical free-disk figure ≥ 2,048 MB floor + 950 MB PART B peak.
  The 11,607 MB "total" hard-coded in the N5 scripts is NOT evidence and must not be used to derive
  it. PART B builds ~450 MB of indexes before PART C frees ~375 MB.
- ✅ **VERIFIED PHYSICAL CAPACITY (Supabase dashboard, founder-read, 2026-09-25): provisioned
  database disk 18 GB · utilization 81% · Database 11.3 GB · WAL 2.7 GB · System 206.1 MB.** This
  REPLACES every assumption that the physical disk is 11,607 MB. ⚖️ **Verdict: 18 GB is
  INSUFFICIENT** for the migration plus a retained second generation plus the 2,048 MB floor; the
  provisioned disk is being increased before anything proceeds. Full receipt, arithmetic and the
  corrected second-generation size (it is ~2.9 GB, not ~1.25 GB — the ~1.25 GB omitted the new
  snapshot): `docs/maps-coverage/N5-CAPACITY-VERIFIED-2026-09-25.md`.
  - ⚠️ The scripts still carry `DISK_TOTAL_MB` = 11,607 (unchanged; no code was touched). Against
    the real 11.3 GB database + 2.7 GB WAL that constant yields a NEGATIVE "free" figure, so those
    guards refuse on a wrong number rather than a right one. Set `DISK_TOTAL_MB` from the verified
    provisioned size when running them; do not treat 11,607 as capacity.
- 🔑 **MAP 1'S ZIP READ COMPARED `char(5)` KEYS WITH A `text` PARAMETER, SO IT NEVER USED ITS
  INDEX (2026-09-26).** `zcta5` / `zip` are `char(5)` on all three serving tables; `p_zip` is
  `text`. Postgres casts the column (`(zcta5)::text = p_zip`), no index covers that, and every
  `app_zip_projects_markers` call scanned the whole serving plane. Measured: 411 PostgREST calls,
  mean 4.6 s, max 24.5 s against the function's own 25 s timeout, ~119,000 blocks read per call;
  a cold call took 30.1 s and Map 1 showed "could not be read just now". The same marker read with
  a `char(5)` value: 19 ms, 68 blocks. `app_authoritative_projects_for_zip` (the ZIP page) already
  copied `p_zip` into a `char(5)` variable; `docs/map1-zip-read-char5.sql` gives Map 1's reader the
  same shape. Output cannot change: `p_zip` is refused unless it is exactly 5 digits, and all
  1.9 M stored keys are. Proof: `test/n5_generation_pg/run_map1_char5.py`.
  - ✅ **APPLIED 2026-09-26 21:33Z** (`apply_migration`, ledger `20260926213351
    map1_zip_read_char5`, stored text = the committed file byte for byte, md5 `6d57aa41…`, 7,741
    chars). Body `5517dce9…` → `4918783a…`; owner, grants, SECURITY DEFINER, STABLE, search_path
    and the 25 s timeout unchanged. **Same answers, byte for byte, on 6 recorded ZIP reads**
    (97702 dev + facility, 01004 not_measured, 01009 zero projects, 94128 no status row, 28451 the
    largest at 8.8 MB), and the public PostgREST call for 97702 returns the same 996,316 bytes.
  - **Measured after:** 97702 3,221 ms / 128,931 blocks read → **69 ms / 0 read**; 28451 → 576 ms
    (before, four large ZIPs in one call ran past 60 s); the public call for 97702 used 82 ms of
    database time and read 0 blocks (before: mean 4,553 ms, ~119,000 blocks read per call).
  - **Pattern to keep:** a function that reads a `char(5)` key compares it with a `char(5)` value,
    never with a `text` parameter. A plan line reading `(zcta5)::text = …` is this defect.

