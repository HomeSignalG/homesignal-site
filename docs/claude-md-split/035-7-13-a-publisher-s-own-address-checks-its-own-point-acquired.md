<!-- CLAUDE.md lines 3016-3234 -->
## 7.13 A PUBLISHER'S OWN ADDRESS CHECKS ITS OWN POINT — ACQUIRED FIRST, ADMITTED ONLY AFTER REVIEW (2026-09-25)

**Every publisher that states a street address now has that address geocoded through the ONE
production ladder and compared with its own point by the SAME `dc_site_claims_conflict`.** No
Atlas geocoder, no Atlas geography rule, no Atlas reader. PR #1335. Full receipt:
`docs/dc-atlas-dryrun-receipt-2026-09-25.md`.

⚖️ **STAGE 10 (2026-09-26): ATLAS IS ADMITTED IN THE DDL OF RECORD — founder-approved after the
admission dry run.** `dc_derived_address_admitted` now admits exactly `epoch_ai/data_centers` and
`compute_atlas/facilities`. The dry run on that day's production copy (run `36253526398`, PR #1356)
measured Map 1 1,842 → 1,817 rows / 768 → 757 ZIP pages: **1 added, 26 withheld (SOURCES_DISAGREE),
0 moved**, every change attributed. The founder lifted this session's no-admission / read-only rules
for stage 10 explicitly.
- ✅ **APPLIED 2026-09-26 18:48 UTC AND VERIFIED — production admits Atlas.** Run `36263746674`
  (`dc-atlas-admission-apply.yml`, main, confirm `ADMIT-ATLAS-STAGE-10`): generated artifact
  `docs/dc-atlas-admission-apply.sql` (sha256 `2c2c8571…`), in-transaction drift guard on the live
  switch's `md5(prosrc)` `cd968b64…`, bounded lock wait, post-condition, definition parity. Live
  switch now `31cb6c9e…`, byte-identical to the DDL of record (recomputed from the file).
- ✅ **STAGE 11: live Map 1 equals the reviewed list EXACTLY.** After the 19:25/19:35 resolver runs:
  1,817 rows / 757 ZIPs; the 18:58 snapshot minus the 26 withheld plus Google 46360 fingerprints to
  the live `18944a61…`, with a control reproducing the snapshot's own fingerprint. Identity
  fingerprints unchanged. Full receipt: `docs/dc-atlas-admission-receipt-2026-09-26.md`.
  - ⚠️ **A Map 1 fingerprint is ZIP membership, not position.** The within-ZIP half was measured
    separately: 2,127 / 2,127 publisher-point placements sit exactly on their observation's point.
  - ⚠️ **The admission changed 21 decisions the review list did not show:** 21 more entities
    (16 `CONFIRMED_DC`) are now `DERIVED_ADDRESS_POINT` at a 2 km Atlas-derived disk, **on Map 1 neither
    before nor after** (the disk does not fit one ZIP). A future review list must cover geography
    decisions, not only Map 1 rows.
- 🔁 **ROLLBACK EXISTS AND IS TESTED, NEVER APPLIED:** `dc-atlas-admission-apply.yml` → confirm
  `ROLLBACK-ATLAS-STAGE-10` runs `docs/dc-atlas-admission-rollback.sql` (Phase A's body from
  `PHASE_A_REGION`, not retyped). Offline proof: one resolver run after a rollback restores the
  pre-admission Map 1 exactly. After a real rollback, revert the DDL of record too.
- The Phase A artifact still regenerates byte for byte: its generator restores exactly the stage-10
  region (extracted from git, sha256-pinned to `891bb210…`). **The pre-admission instruments refuse
  cleanly on their production preconditions** (corrected 2026-09-26: an earlier line here said they
  fail with "admission body shape changed"; checked, they stop first with "Atlas is admitted in
  production" / "already admitted" / "production already carries this change") — retired receipts.

**Why it was missing: two source-keyed shortcuts, both removed.**
- `dc_geocode_input` had one Epoch branch; every other source got `NO_GEOCODE_RULE`.
- The resolver paired claims with `a.source_key < b.source_key`, so a claim only ever met ANOTHER
  source's claim. Rule_version 5 pairs by `(source, class, observation)`.
- Before changing the pairing, it was measured that every live entity carries at most one claim per
  (source, class). So the only new pairs are a publisher point against its own derived point.

**Extraction is per source; policy is one.** `dc_publisher_stated_address` only reads each
publisher's schema. Atlas's `location.street, city, state postalCode` is composed in the calibration's
shape. `dc_geocodable_site_address` decides geocodability and names no source.

🔑 **ACQUIRED ≠ ADMITTED.** `dc_derived_address_admitted` is a deployment gate over an extraction,
never a rank.
- A non-admitted extraction's derivations are queued, derived and stored. They reach nothing: not the
  geography evidence, not the geography provenance, and not identity candidate K3.
- Measured on the national replica, Phase A changed **0 Map 1 rows and 0 geography decisions** across
  all 12,722 ZIP pages, with the 763-address Atlas queue fully derived and loaded.
- ⛔ **Admitting Atlas is ONE reviewed edit** of that function, and of the pin
  `test/dc-atlas-validation-structure.test.mjs` A2/A4 that fails until it is made deliberately.

**What admission does, measured (Phase D, run `36078120976`):** Map 1 goes from 1,814 to 1,790 rows.
- **25 removed:** publisher site point vs its own address beyond 2,000 m → `SOURCES_DISAGREE`.
- **1 added:** a town-centroid pin placed by its own address.
- **0 moved, 0 ZIP-changed.**
- Of 969 published Atlas facilities: 97.42% unchanged, 48.81% corroborated, 48.61% have no address to
  check.
- 21 of the 25 carry Atlas's own `PUBLISHER_APPROXIMATE`. CoreSite DE3's point is the conventional
  downtown-Denver coordinate, 5.6 km from its stated address.
- **30 bad points sat in the same ZCTA as their own address** (V09). A same-ZIP test passes every one.

- ⛔ **Absence is never evidence.** 143 failed and 6 ambiguous geocodes, plus 1,311 records with no
  street, leave their publisher point exactly as it was.
- ⚠️ **Coverage is bounded by the source.** 1,311 of 2,187 Atlas records state no street address.
  Validation reaches every Atlas record that states one, not every Atlas record.
- **Derivation, measured:** 763 addresses in 407.7 s on the replica. The writer batch is 400; on
  2026-09-25 the live queue (789) drained in two batches. The queue SQL orders admitted work first and
  works on either side of the apply.
- #1324's apply artifact is **frozen by hash** (it was applied). `dc-epoch-dryrun.yml` is dispatch-only:
  its production step refuses by design once production is past #1324.

**Pinned:**
- `test/dc_atlas_validation_pg`: 20 checks; mutations X00–X18 all killed.
- `test/dc-atlas-validation-structure.test.mjs`: 21 checks, each with a positive control.
- `scripts/dc-atlas-replica-dryrun.sh`: the national receipt. Its offline proof is
  `test/dc_atlas_validation_pg/replica_offline.sh` (fakeprod byte-identical; parity negative control
  executed).

### ✅ PHASE A IS LIVE (applied 2026-09-25 14:49:47Z). ATLAS IS STILL NOT ADMITTED.
Receipt: `docs/dc-atlas-phase-a-deploy-receipt-2026-09-25.md`.
- **Applied by `dc-atlas-phase-a-apply.yml`** (run `36149909384`, merged in #1339). The committed
  artifact ran byte for byte through psql `\i`, sha256 `891bb210…`.
  - `lock_timeout 5s` was asserted inside the applying session, on one backend pid, before and after.
  - Runtime 2.4 s, with 0 blocked sessions. Definition parity: 30/30 objects equal to the DDL of record.
  - That path is the fix for #1324's apply, which had no lock timeout. Its offline proof shows a held
    lock failing the apply in 5.05 s with 0 objects committed.
- **Acquired, not admitted:**
  - The Atlas queue drained in 2 batches (400 + 389).
  - `dc_address_geocode` went 56 → 845, with 0 duplicates.
  - 650 Atlas derivations were accepted. **0 reach geography evidence.**
- **Zero effect — HARDENED PROOF (PR #1344), superseding the #1341 counterfactual.** Production is only
  READ. `scripts/dc-atlas-phase-a-proof.sh` / `dc-atlas-phase-a-proof.yml`; the one comparator is
  `scripts/dc_phase_a_proof.py`. Receipt: `docs/dc-atlas-phase-a-deploy-receipt-2026-09-25.md` §"Hardened
  proof".
  - 🛑 **The #1341 counterfactual had two defects, and its zero was not evidence.** It copied production
    AFTER the new-code identity run (15:25Z), so OLD never replayed identity from the pre-resolver
    inputs. And its comparator was never shown able to detect a nonzero. `dc-atlas-phase-a-counterfactual`
    is deleted.
  - **True pre-identity replay.** T = `2026-09-25 15:25:00.080497Z`, the first identity run after the
    14:44Z Atlas and 15:10Z Epoch acquisitions. The state at T is rebuilt from production's history plus
    the retained `dc_phase_a_*_before_20260925` snapshot (13:43:12Z), and validated four ways against
    evidence it did not use:
    - V1: it reproduces the snapshot's own Map 1.
    - V2: it reproduces the live 14:52:45Z Map 1 (1,084 rows, `c874ef2a…`).
    - V3: the only resolver runs in [S,T) (14:25, 14:35) ended before the first new input (14:44). The
      OLD code they ran writes 0 on that state, so no write can hide behind a later T timestamp.
    - The NEW replay reproduces production's actual 15:25/15:35 decisions row for row.
  - **The instrument is proven to detect:** 9 positive controls on disposable clones, all detected; 8
    carry an exact expected result (admission end to end requires any nonzero difference) (run `36176907428` on `6ac7d13`):
    - Map 1 row move, and an equal-totals swap;
    - parity refusal;
    - identity (an entity; a link plus a decision);
    - geography;
    - admission (the gate, and END TO END through the NEW resolvers: Map 1 1,835 → 1,811 on a disposable
      replica);
    - an evidence leak.
    Plus 13/13 comparator mutants killed, and an assertion that OLD and NEW are genuinely different code.
  - **Result (run `36176907428`):** OLD and NEW are identical from the same start fingerprint
    (`5448f00d…`), with floats and geometry compared exactly.
    - Identity 25,762 rows, row diff 0.
    - Geography 4,105 decisions, row diff 0. `rule_version` restamping is the only difference, and is
      not a decision.
    - Map 1 over all 12,722 ZIP pages: 1,835 rows / 767 pages, 0 added, 0 removed, 0 moved, 0 ZIP-changed.
    - Atlas derived evidence in the NEW plane: 0.
  - 🔒 **The proof job, and `dc-atlas-dryrun`, run ONLY on manual dispatch from `main`.** Both hold
    `SUPABASE_DB_URL`, which can WRITE to production.
    - ⚠️ **This is hygiene, not a security boundary.** On `pull_request`, GitHub runs the workflow file from
      the PR's own head. A same-repo PR can delete the guard, or add a new workflow, and still read
      repository secrets.
    - **The real boundary** is a protected `environment:` with required reviewers holding those secrets.
      That is a founder settings action, and it is still open.
    - `test/workflow-secret-exposure.test.mjs` fails any NEW secret-holding job wired to run on
      `pull_request`. It accepts a job only if its `if:` is a pure conjunction containing exactly
      `github.event_name == 'workflow_dispatch'`, and it fails on:
      - an `if:` containing `||`;
      - a workflow-level `env:` secret;
      - `secrets: inherit`;
      - `!= 'pull_request'` used under `pull_request_target`.
      Each shape is pinned by a test case.
    - ⚠️ **homesignal-ingest runs 14 PR-time database gates with `SUPABASE_WRITE_KEY` by design** (measured
      2026-09-26). This test does not cover them. The fix for both repos is the same boundary: a protected
      environment, or a read-only key for read-only gates.
      - ✅ **Ingest half done 2026-10-19/20:** ingest's PR checks now read production through its `ci-read`
        gateway with a short-lived GitHub OIDC token, and no ingest workflow that runs branch code
        references a secret (homesignal-ingest #723, #727, #731; its `tests/test_workflow_secret_exposure.py`).
    - Three exposures from other sessions were named in its `KNOWN_EXPOSED`, each with a reason:
      `dc-geocode-probe`, `dc-step3c-probe`, `dc-step3c-reconcile` (a PR gate by design). The list can
      only shrink.
      - ✅ **Shrunk to zero 2026-10-22.** `dc-geocode-probe` and `dc-step3c-probe` are dispatch-only.
        `dc-step3c-reconcile` runs its offline core on PRs; its live job (account-wide
        `SUPABASE_ACCESS_TOKEN`) is guarded `if: github.event_name != 'pull_request'` and runs when the same
        paths reach `main` and on dispatch, so a breaking change shows red minutes after merge instead of
        before it. A live pre-merge gate needs a read-only production path, which the site does not have.
      - ⚠️ **Still open:** all of these workflows can be dispatched from any branch with the secrets. Only
        the protected `production` environment closes that (founder step 9; draft #1333 is the earlier
        version of the workflow half).
        - ✅ **Closed for these three, and for `dc-atlas-dryrun`, by PR #2244.** Their jobs run in the
          environment `production` (main only, no reviewers by design; see §5's production-keys bullet), so a
          branch dispatch gets no runner, and that withholds the repository `SUPABASE_DB_URL` they read too.
          **Still open:** jobs that read ONLY the repository `SUPABASE_DB_URL` (e.g. `dc-atlas-phase-a-proof`;
          the full list is `DEFERRED_DB_URL_JOBS` in `test/lib/production-boundary.mjs`), until
          `PROD_SUPABASE_DB_URL` exists.
  - ⏳ **It is a DATED receipt:** it refuses to run once production resolves anything after the 15:25/15:35
    runs it replays. Re-deriving it later needs a new boundary, not a re-run.
  - 🔑 **Phase A also changed ACQUISITION, and that path had to be bounded separately.**
    `dc_address_geocode` is keyed by address text alone. Any ADMITTED observation stating the same line
    consumes a derivation, whichever source queued it. The 789 lines Phase A's Atlas queue derived before T
    would not have existed pre-#1335, so giving both replicas the same geocode table made this path read
    zero by construction.
    - Measured: 0 admitted consumers of a post-snapshot derivation. Controls: 58 admitted consumers, all on
      the 56 pre-snapshot derivations; 803 unadmitted consumers of the new ones.
    - The proof asserts that on both replicas, and step 6b replays OLD in the true pre-#1335 world, without
      those geocodes. It must equal the replay.
    - 📌 **It is latent for the future.** An Epoch record whose address equals an already-derived Atlas line
      would use that derivation. Admitting-by-text is the design, not a leak, but it means acquisition for
      a non-admitted source is not decision-inert in general.
  - ⚠️ **THREE INSTRUMENT DEFECTS, each of which made a zero look cleaner than it was:**
    1. **The production URL goes through a pooler that DROPS startup options.** `PGOPTIONS`
       (`default_transaction_read_only=on`, `statement_timeout=15min`) never reached the server. A fresh
       session reads `statement_timeout = 2min` and `default_transaction_read_only = off`. Read-only must be
       enforced **inside the transaction**: `BEGIN … READ ONLY`, asserted in-session, then rolled back.
       Earlier runs were read-only only because every query was a fixed SELECT of read functions.
    2. **Production sets `extra_float_digits = 0` in its configuration file**, so any text dump of a
       float8 is rounded to 15 significant digits. The replicas were built from rounded coordinates, and
       lat/lng compared as text were blind below the 15th digit on both sides. Only exact EWKB exposed it,
       on 18 geocoded points. **Every dump that will be compared or reloaded sets `extra_float_digits = 3`.**
       The first explanation, two PostGIS versions, was wrong: both sides are 3.3.7.
    3. **psql CSV writes NULL and `''` identically to Python's `csv.reader`.** Every dump now uses
       `null '\N'`.
- ⚠️ **WHY A REPLAY AND NOT A DIFF: the data moves under a deployment.** On 2026-09-25 the Compute Atlas
  acquisition (cron `40 9`) ran at **14:44Z** and the Epoch acquisition (cron `10 10`) at **15:10Z**.
  Both are observed times for that one day; no general lateness pattern is claimed. "Nothing acquires
  before tomorrow" was said in this session and was wrong. **Read `dc_acquisition_run` before assuming a
  quiet window.**
- 🔴 **PRE-EXISTING, NAMED, NOT FIXED: Map 1 lost its canonical layer between the Atlas acquisition and
  the next identity run.** Observed on 2026-09-25 after the 14:44Z Atlas acquisition and before the
  15:25Z identity run. It has not been measured on other days, so do not generalise it.
  - The acquisition left every Atlas current observation unlinked (measured 2,216 / 2,216).
  - Measured 14:52Z: 969 → 1 canonical rows; 1,814 → 1,084 rows; 758 → 365 ZIP pages.
  - It restored after the 15:25Z/15:35Z resolvers. It is independent of Phase A: the live Map 1
    dependency closure, traced recursively on 2026-09-25, contains no Phase A object. It is an ordering
    defect between acquisition and resolution, and needs its own fix.
- 📌 **FOLLOW-UP, NOT DONE HERE: production-write workflow authorization / human-review gate.**
  `dc-atlas-phase-a-apply.yml` (#1339) writes DDL to production when dispatched from `main` with the
  typed string `APPLY-PHASE-A-ccd637e`. There is no protected `environment:` and no required human
  reviewer; its own preflight (artifact sha256 pin, drift guard, window) is the only other gate. The
  proof work neither reuses nor modifies it.
- ⛔ **Admission still needs a POST-Phase-A national dry run.** `dc-atlas-dryrun.yml` refuses by design
  now that production carries Phase A. The hardened proof script is its natural base: add the Phase D
  switch on the NEW replica. The earlier "25 removed / 1 added" is stale; today's data has 2,216 Atlas
  records.

