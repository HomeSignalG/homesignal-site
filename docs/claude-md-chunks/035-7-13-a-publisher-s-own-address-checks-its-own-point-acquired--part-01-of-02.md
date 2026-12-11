<!-- CLAUDE.md lines 3016-3100 | piece 035-7-13-a-publisher-s-own-address-checks-its-own-point-acquired | chunk 1 of 2 -->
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

<!-- END chunk 1 of 2 of piece 035-7-13-a-publisher-s-own-address-checks-its-own-point-acquired | continue with the next chunk -->
