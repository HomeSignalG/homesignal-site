<!-- CLAUDE.md lines 3235-3332 | piece 036-7-14-the-openstreetmap-layer-is-checked-with-the-shared-rule | chunk 1 of 1 -->
## 7.14 THE OPENSTREETMAP LAYER IS CHECKED WITH THE SHARED RULES AND NEVER MERGED ⚖️ FOUNDER RULING (2026-09-26 — C3a BUILT, NOT YET APPLIED)

**OpenStreetMap is an approved, active data-centre source and stays a SEPARATE layer** (founder,
2026-09-26: "sepaarate"). Its records stay in `national_dc_records` (ODbL) and are **never merged into
the canonical CC BY tables**, because that merge would build one database from both licences
(`docs/dc-osm-current-state-2026-09-26.md` §2). The Map 1 change that follows is gated by **automated
checks only**. There is no manual list review (founder: "no manual human review", "automated checks").

**C3a gives each OSM pin the same address check every source gets. It reuses shared code and adds no OSM
decision logic of its own:**

| piece | object | owner |
|---|---|---|
| extraction | `dc_publisher_stated_address` OSM branch (the record's own `addr:*` tags; `addr:country` ≠ US → `NOT_US`) | Step 3D |
| policy, geocoder, cache, verdict | `dc_geocode_input` → `dc_address_geocode` → `dc_derived_point_verdict` (unchanged) | Step 3D |
| acquisition | `dc_osm_derived_point` (new view) | Step 3D |
| queue | `dc_geocode_queue` now also lists map-eligible OSM addresses: one writer, one cache | Step 3D |
| judgement | `dc_osm_address_check` (new view): `dc_site_claims_conflict`, pin = `PUBLISHER_SITE`, geocode = `DERIVED_ADDRESS` | Step 3B |

- **Outcomes:** `CORROBORATED`, `SOURCES_DISAGREE` or `UNCHECKED_*`. An OSM pin is **never moved**.
  `approximate_project_area` is not a site claim (`UNCHECKED_NO_SITE_CLAIM`).
- ⛔ **OSM is NOT admitted, and the Map 1 reader does not read either view.** Nothing on Map 1 moves at
  C3a. Using the check on Map 1 is C3c: a replica dry run, then an automated gate.
- 🔑 **The judgement lives in Step 3B because the conflict rule does.** The first draft put it in Step 3D.
  Step 3D loads before Step 3B, so that draft failed to apply (`function dc_site_claims_conflict … does
  not exist`). The acquisition view (Step 3D) is the only OSM view the queue reads.
- **Tested, both halves:**
  - `test/dc_osm_layer_pg`: 15 checks, 9 of 9 prohibited mutations killed, including admitting OSM, a
    private distance threshold, a moved pin, and a queue that drops or over-takes OSM. Positive control:
    8 OSM rows on the page, and Map 1 byte-identical after every OSM derivation loads.
  - `test/dc-osm-layer-structure.test.mjs`: 14 checks.
  - The Atlas, Epoch, geography, publication and membership suites all still pass.
- **Apply:** `dc-osm-layer-apply.yml`, dispatch from main with `APPLY-OSM-LAYER-C3A`
  (`ROLLBACK-OSM-LAYER-C3A` reverses it). It uses the same discipline as the Atlas admission.
  - The drift guard pins 8 functions to main@800b9a3. Their md5(prosrc) was read on production
    2026-09-26 and reproduced from that commit's DDL, and all 8 matched. The queue viewdef was also
    read on production.
  - Only `dc_publisher_stated_address` changes: md5 `83675b5b…` → `7605c217…`.
  - Round trip proven offline: apply equals the DDL of record; rollback restores main byte for byte;
    a second apply and a second rollback are both refused.
- 📌 **Measured before C3a (read-only):** of 1,384 map-eligible OSM records, **724** GEOCODABLE, 575
  BLANK, 84 NO_LOCALITY (mostly Canadian), 1 NO_HOUSE_NUMBER. C3b measures the verdicts once the daily
  10:45 UTC writer has geocoded them.
- ✅ **C3a APPLIED 2026-09-26 21:53 UTC (run 36274352481); C3b MEASURED 22:26 UTC**
  (`docs/dc-osm-address-check-receipt-2026-09-26.md`). All 1,384 map-eligible records were checked:
  527 CORROBORATED, 2 SOURCES_DISAGREE, 195 no match, 660 with no checkable address. Of the 846 OSM
  markers on Map 1: 303 corroborated, **1 disagrees (QTS NAL 2 DC2, ZIP 43054, 2.2 km)**, 127 no
  match, 415 uncheckable.
  - ⚠️ **"On Map 1" means ON A REGISTRY ZIP PAGE.** `map1_dc_zip_members(zip)` answers for any ZCTA,
    but only the 12,722 `canonical_zip_registry` ZIPs have a page. Rice Data Center (77025) is returned
    by the per-ZIP read and appears on no page. I first recorded it as the Map 1 disagreement; the
    receipt carries the correction.

### C3c: the Map 1 change, decided by an automated gate (BUILT; production apply awaits the founder's go)

- **DDL of record:** the switch admits `('openstreetmap', 'telecom_data_center')`. The Map 1 reader's
  OSM CTE left-joins `dc_osm_address_check`: an ADMITTED `SOURCES_DISAGREE` pin is withheld (the
  canonical counterpart of a site conflict is GEOGRAPHY_UNRESOLVED), and an ADMITTED `CORROBORATED`
  pin carries the same `CORROBORATED_BY_DERIVED_ADDRESS` flag a canonical point carries. Every other
  outcome publishes unchanged. The pin is always the OSM record's own; the geocode never moves it.
- **THE GATE is `scripts/dc-osm-map1-gate.sh` + `docs/dc-osm-map1-gate.sql`** (founder: "no manual human
  review", "automated checks").
  - It copies production into a replica, read-only.
  - It rolls the replica back to production's exact pre-C3c definitions with the rollback artifact,
    whose post-condition proves the fingerprints.
  - It proves the replica's Map 1 equals production's row for row, then applies the byte-identical
    production artifact to the replica.
  - Then 11 checks: after == a prediction written independently of the reader; no row added; no pin
    moved; every removal an admitted OSM disagreement; every flag an admitted corroboration; canonical
    rows byte-identical; every other column unchanged; withheld ≤ disagreements; rows reconcile.
  - The resolvers must also write nothing after the switch, since OSM reaches no canonical decision.
- **The apply job `needs: [offline, gate]` in the same run** (`dc-osm-map1-apply.yml`, confirm
  `APPLY-OSM-MAP1-C3C`), so production changes only right after the gate passes on that moment's data.
  A dispatch with any other confirm string runs the rehearsal alone.
- **The negative control is a CONSISTENTLY wrong artifact.** The offline proof tampers with the reader
  and also rewrites the artifact's own post-condition fingerprint to match. The artifact's self-check
  then passes, and only the gate's independent prediction can refuse it: G03 "8 predicted / 3 after",
  G06 "6 removed". A plain tamper is caught one layer earlier, by the artifact's post-condition, which
  proves nothing about the gate. That is how the first draft of this control "passed".
- **Applied tools are FROZEN** (`build_admission.py`, `dc_osm_layer_pg/build_apply.py`, and Phase A's
  `build_apply.py`): `--check` verifies the applied sha256, and their offline proofs run pinned to the
  commit they were applied from (c198216, e647a09). Both of their rollbacks now fail closed against
  production, because their drift guards see the C3c switch. That is intended: roll back C3c first.
- 🔑 **THE FIRST READER WAS 50× SLOWER ON A JIT-ENABLED SERVER — caught by CI timing out, not by a
  check.** The OSM check view's plpgsql functions carry Postgres's default 1,000-row estimate, which
  pushed the reader's estimated cost to ~43 M, past `jit_above_cost`. Each ZIP read then spent ~2 s
  compiling. The Epoch suite went 9.4 s → **485.7 s**, and CI cancelled `membership` and
  `atlas-validation` at their 15-minute budgets. Production was unaffected because it runs `jit=off`
  in its configuration file, which is exactly why nothing would have shown it before merge. Fixed in
  the reader itself: `set jit to 'off'` on the function, plus a per-pin `left join lateral` lookup.
  After the fix: 12 ZIPs in 38 ms (pre-C3c reader 33 ms), Epoch suite 9.2 s. Structure pin M1 now
  requires both. **When a reader joins a view built on plpgsql SRFs, check the estimated cost, not
  only the result.**
- ⚠️ **Test-harness hazard found and fixed:** the Map 1 publication fixture stands in a TABLE for
  `dc_osm_address_check`. The CI `membership` job runs the suites in one database, so the next suite's
  `create view` failed with "is not a view". `test/map1_dc_publication_pg/run.sh` now drops the
  stand-in on exit.

<!-- END chunk 1 of 1 of piece 036-7-14-the-openstreetmap-layer-is-checked-with-the-shared-rule | last chunk of this piece -->
