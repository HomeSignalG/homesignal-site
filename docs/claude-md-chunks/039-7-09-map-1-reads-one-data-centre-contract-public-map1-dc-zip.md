<!-- CLAUDE.md lines 3447-3570 | piece 039-7-09-map-1-reads-one-data-centre-contract-public-map1-dc-zip | chunk 1 of 1 -->
## 7.09 MAP 1 READS ONE DATA-CENTRE CONTRACT — `public.map1_dc_zip_members` (2026-09-22)

**Every data-centre marker on every one of the 12,722 ZIP pages comes from ONE server read,
`public.map1_dc_zip_members(p_zip)`** (DDL of record `docs/map1-dc-publication.sql`, called
through `HS.MAP1_DC_RPC` by `homesignalmap.html` and `lib/data.js`). The page never asks which
source a record came from and never unions sources. It turns the server's `map_status` into a
lifecycle key only through the shared vocabulary (`HS.canonicalLifecycle`, in `HS.map1DcSite`).

- **Canonical rows**: `CONFIRMED_DC` canonical entities (Step 3A) with `RESOLVED` `POINT`
  geography (Step 3B), a lifecycle inside the ONE map (`operational`→Operating,
  `under_construction`/`permitted`→Approved, `proposed`→Proposed; anything else does not
  publish) and a real record URL. `DC_CANDIDATE` is withheld — Step 3A only calls a record a
  candidate when the publisher calls it rumored or its own fields disagree.
- **Membership** is `geo.zip_point_membership_in` against the ZCTA polygon (§7.08). A ZIP with
  no boundary returns nothing — never a centroid, radius, nearest ZIP or neighbour.
- **`legacy_osm_compat` rows are TRANSITIONAL.** `national_dc_records` (1,824 OSM rows, a
  one-time load, no recurring acquisition) is served behind the same function so no marker
  disappears. **Retirement condition:** OSM onboarded as a `dc_source` with a recurring
  acquisition; then the CTE is deleted. A compatibility row is dropped only when ONE published
  canonical entity sits at IDENTICAL coordinates (≤ 1 m, one-to-one). Anything looser is not a
  match — "Vantage WA12"/"WA13" are 166 m apart, same operator, two buildings.
  - ⚖️ **WIDENED BY FOUNDER RULING 2026-10-23 ("b"): one marker per building, by NAME, within 150 m.** An OSM
    pin is also hidden when exactly one canonical pin drawn on the SAME ZIP page lies within 150 m and names
    the same site: `public.dc_names_same_site` (same brand by the first word of the name or operator, AND the
    same name without bracketed text OR a shared site code such as IAD55, SV9, CH4). One-to-one, and applied
    after membership, so a twin on another page never hides a pin. Distance alone never decides: WA12/WA13,
    Equinix SV1/SV5, NTT CH1/CH2 stay separate (different codes). Measured read-only 2026-10-23: 46
    name-matched pairs within 150 m, 44 one-to-one, all the same building (2–147 m apart); Stack POR03 (two
    canonical twins) keeps both. Ships through `dc-osm-dedupe-apply.yml` (offline proof + a gate on a replica
    of today's production + typed confirm `APPLY-OSM-DEDUPE`; rollback `ROLLBACK-OSM-DEDUPE`). The C3c and C7
    tools are frozen and their offline proofs pinned to `4e91e9d2`, the last commit with the reader they shipped.
- **Retired:** `national_dc_for_zip` (the 5-mile centroid radius) and `national_dc_zip_members`
  are service-role only; no resident role may execute either.
- **Measured 2026-09-22 over all 12,722 pages**, against the reader it replaced: pages with any
  data centre **365 → 799**; rows 1,083 → 1,896 (1,048 canonical + 848 compatibility); the 235
  compatibility rows that left were ALL explained by an identical-coordinate canonical entity on
  the same page (0 unexplained, 0 pages lost every marker); 0 non-member rows, 0 duplicate
  markers, 0 truncated reads; 706 pages have no ZCTA boundary and return nothing.
- **Gates:** `test/map1_dc_publication_pg` (disposable PostGIS, 13 checks, 10 prohibited
  mutations — centroid radius, non-confirmed, unresolved, OSM drop, loose dedupe, no dedupe,
  Atlas-only, cancelled, status collapse, superseded) in `zip-membership-suite.yml`, and
  `test/map1-dc-publication.test.mjs` (no second reader, no `atlas_for_zip`/`epoch_for_zip`,
  no private table named by resident code, no place/project special case).
- 🛑 **UNTIL 2026-09-27 THE PAGE DREW EVERY ONE OF THESE ROWS AS "Other project · lifecycle
  unknown", WITH NO NAME.** The server was right; the page mapping was not. `HS.map1DcSite`
  (`lib/data.js`) put the Type in `type`, the lifecycle in `status` and the name in `name`, but
  Map 1 classifies every site through `HS.resolveTrackerMarker` → `trackerSiteItem`, which reads
  the Type from `use_type`, the name from `label`, and the lifecycle from `bucket` (then `type`,
  as a lifecycle word) — the shape `zipAuthSiteFromMarker` and `n5-radius.js` already build.
  Measured on production 2026-09-27 over all 12,722 registry ZIPs: **1,816 of 1,816 rows on 757
  ZIP pages** (control: 0 non-member, 0 truncated; map_status Operating 1,481 · Approved 183 ·
  Proposed 152; `project_type` = `datacenter` on all). The Data center chip hid none of them and
  the Other project chip hid all of them.
  - **Fixed as a mapping only:** `use_type` = `project_type`, `label` = `project_name`,
    `bucket` = `type` = `HS.canonicalLifecycle(map_status)`. No SQL, identity, dedupe, geography
    or OSM change; `name` and `status` are kept. After, computed by running the shipped code over
    those production rows: 1,816 of 1,816 Data center in their own lifecycle, 0 Other project,
    0 Lifecycle unknown. Live on the 28-row sample, the probe below read 28 of 28.
  - 🔑 **WHY NO TEST SAW IT: the one positive control (`facility-lifecycle-unknown` 8q) called
    `HS.resolveMarker(site)` directly**, which does read `type` and `status`. The page never
    takes that path. Test the path the page takes; `test/map1-dc-site-shape.test.mjs` (28 real
    rows, fingerprinted against production) and `test/map1-dc-type-lifecycle.browser.test.mjs`
    now do, and both fail on the old mapping.
  - `scripts/probe-map1-dc-type-lifecycle.mjs` (`verify-map1-dc-type-lifecycle.yml`) checks the
    real page against the live RPC for the deterministic sample (01040, 01852, 07033, 20187,
    23150); dispatch it with `site_base=https://jodytracks.com` to check what is live.
    ⚠️ **It goes red between a Compute Atlas acquisition and the next identity (:25) and geography
    (:35) runs**, because the canonical layer is empty then (the §7.13 ordering defect). Seen live on
    2026-09-27: acquisition at 14:49:52Z left 2,242 Atlas observations unlinked, and 01040 / 07033
    returned 0 rows. That is production, not the page. Re-run it after the next :35.
  - `docs/map1-dc-publication.sql`'s header said *"every data-centre pin reaches that stage
    today; the page reads no lifecycle from this column"*. True when written, false now; the
    comment is annotated. The edit is inert: every builder that reads the file still passes
    `--check` (positive control: `build_map1.py --check` fails when the function body changes).
- 🛑 **FOUR MORE DEFECTS THE FIX EXPOSED, FIXED THE SAME DAY (2026-09-27, founder: "fix
  defects").** Each was read off the rendered page in the browser harness, and each fix is
  pinned by a test that was shown to fail when the fix is removed (12 mutations, all caught on
  exit code).
  - **"Application on file" on a source's own listing.** The 152 proposed pins read
    *"Application on file · Current decision status not verified."* while the page footer says
    *"These are the sources' own records, not local permit filings"*. `HS.currentStatusLine`
    takes `{ filing: false }` for a record `HS.isSourceOwnRecord` recognises (`record_kind`
    `national_project`, set only by `HS.map1DcSite`) and returns the approved sentence minus
    that claim: *"Current decision status not verified."* It is page-only, because the engine
    never sees such a record, and it is pinned in the parity test's page-extras section.
  - **Blank source line.** The popup and list rows read the source from `src` or
    `jurisdiction`; national rows carry `source_name`, so the line was empty ("Development ·
    · Official record ▸"). `srcLabel` now falls back to `source_name`, and a record with no
    source at all no longer leaves a stray dot.
  - **Lists cut at 12 with nothing said.** Every Map 1 list shows at most 12 rows (23150: 13
    operating data centres, 12 listed). A longer list now ends with *"Showing 12 of N. The
    other M are on the map."* Ordering and the cap are unchanged.
  - **The "New projects proposed" tile counted the wrong records.** Both loaders dropped the
    cached report's `development`/`proposed`/`comment_open` counters (they describe the
    report's radius set, which Map 1 no longer draws) but not `proposed_active`, added later.
    12,603 of 12,722 cached reports carry it, so on almost every ZIP page the tile showed the
    report's radius count, and never counted a proposed data-centre pin. Both loaders now drop
    it, and the tile counts the Proposed set the page draws through `HS.isActiveUndecided`.
  - **Screenshots taken before the fix.** The capture key describes the record and the
    map-state policy, never how Map 1 draws neighbouring records, so a fix to Map 1 leaves old
    pictures bound. The capture job gained `--recapture` (workflow input `recapture`), which
    re-shoots NAMED drafts even when bound; it is refused without `--ids`, and `--ids` alone
    still never re-shoots a bound draft. Measured 2026-09-27: every MAPS image predates the
    fix; six DRAFTS have a frame that can contain a data-centre pin (listed in the PR that added
    `--recapture`). The one approved post (97702) has none in frame
    (the nearest pin is ~0.054° of longitude off-centre at zoom 15) and is not touched; four
    published posts are already on Bluesky.
    - ✅ **The six were re-shot 2026-09-27** (run `36339216006`, from `main` at `bd7a7af`, after
      the live `homesignalmap.html` was checked byte-identical to the repo). All six are
      `REAL_MAP_VISUAL`, captured 18:04:22–18:04:39Z, still drafts, and pass both approval
      checks (`hs_maps_map_gate_violations` and `hs_maps_dc_capture_policy_violations` return
      `[]`). Five keep their capture key and storage path; the file was overwritten in place.
      **97702's draft moved from a ZIP map to a pinned map of its own project**
      (`dca8c3bd…`), because the capture ladder prefers a project map and that project is now
      drawn on Map 1. Its old file `maps/97702/zip-1iivwwic4mzo.png` is now referenced by 0 of
      58 MAPS rows; removing it is the ingest repo's dispatch-only
      `cleanup-social-images.yml`, not done here.
  - 📌 **Observed, not changed:** a proposed national pin's popup still says
    *"Proposed / hearing"*, the stage word every Proposed record uses, though no hearing is
    known for these records; and the list tag reads "Development" for any record without a
    `layer`. Both are page-wide wording, not specific to data centres.

---

<!-- END chunk 1 of 1 of piece 039-7-09-map-1-reads-one-data-centre-contract-public-map1-dc-zip | last chunk of this piece -->
