<!-- CLAUDE.md lines 2707-2843 | piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | chunk 2 of 3 -->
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
<!-- END chunk 2 of 3 of piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | continue with the next chunk -->
