<!-- CLAUDE.md lines 983-1090 | piece 015-3-runbook-add-a-community-standing-authority-no-questions | chunk 2 of 4 -->
### Scaling gaps — status
- ✅ **`index.html` homepage ZIP search now queries `communities`** (source of truth)
  via `resolveCoverageUrl`: a covered ZIP routes to its bespoke launch page when one
  exists (Box Elder / Eagle Mountain — SEO), else to `community.html?zip=…`; new
  communities route with **no repo change**. The inline `COMMUNITIES` array is now
  only the legacy bespoke-page map, not the coverage source.
- ✅ **`communities` has a `slug` column** (`docs/communities-slug-migration.sql`), so
  `?community=<slug>` resolves against the DB; `communities.js` is fallback-only.
- ✅ **The per-ZIP page engine is BUILT** (shipped this session, `community.html`): the ZIP
  is the resident-facing page and city/county meetings **cascade down** onto it. Three
  once-and-done pieces are now live — **most-specific-live resolution** (`?zip=` ranks
  `zip>city>county`), the **parent-chain cascade query** (`community_id` up the chain,
  scoped by the ancestor topic set so sibling towns don't leak), and the **generated,
  level-grouped, ZIP-scoped government popup** — plus **separate Notices / Meetings tiles**.
  Subscriptions anchor to the chain **root**, so no subscriber is switched between communities.
- ⚠️ **UTAH AND COLORADO PREDATE THE `zipcodes` CONVENTION, SO THEIR ZIP IDENTITIES ARE
  HAND-DERIVED AND MUST BE VERIFIED AGAINST THE PINNED SOURCE — not assumed correct because
  the pages render.** Every build from **Michigan onward** generated `name`/`county`/`parent`
  from **`zipcodes` PyPI v3.0.0** (§12.0). UT and CO did not. Measured 2026-09-22 by generating
  the comparison from the package (never transcribing it): **Utah — 1 county disagreement in
  310 pages**, corrected in `docs/utah-zip-identity-corrections-2026-09-22.sql`
  (84665 Lake Shore/Utah → **Sterling/Sanpete**, plus 84059 Vineyard, 84332 Providence,
  84333 Richmond).
  - 🔑 **THE WITNESS IS THE OTHER HALF OF THE SYSTEM, NOT THE PACKAGE ALONE.** 84665's stored
    `development_reports.home_lat/home_lng` was already **39.1936,-111.6924 — Sterling** —
    because the development pipeline consumes the pinned source while the community row was
    typed by hand. **When two halves disagree, the generated half is the evidence.** That
    also means a wrong ZIP identity is detectable *without* the package: compare each ZIP's
    stored centroid against the county its community row claims.
    - ⚠️ **I WROTE THAT SENTENCE BEFORE RUNNING IT. Having now run it nationally: the
      detector WORKS but OVER-FLAGS HEAVILY, and the raw output is not a defect list.**
      Measured 2026-09-22 over all 12,722 pages — distance from each ZIP's stored centroid
      to the median centroid of its county's other ZIP children, threshold 60 miles:
      **98 outliers**, and the honest breakdown is
      **~82 benign · ~14 leads · ~2 probable defects.**
      - **The West dominates and is almost all legitimate.** Bethel Census Area AK spans
        169 miles, Nye NV 139, Mohave AZ 141, Navajo AZ 128. A big county is not a bug.
        **Normalise by county extent before treating distance as a signal**, or the list is
        just a map of the Mountain West.
      - 🔑 **NORMALISE THE COUNTY NAME TOO, OR ALASKA FAKES 24 HITS.** Our `county` field
        stores `Bethel`, `Kenai Peninsula`, `Chugach`, `Matanuska-Susitna`,
        `Fairbanks North Star`; the package stores them with ` Census Area` / ` Borough`.
        Stripping only `" County"` reported **24 naming artifacts as disagreements** — my
        first run did exactly that.
      - 📌 **THE ~14 GENUINE NAME DISAGREEMENTS ARE A LEAD, NOT A DEFECT LIST**, and for a
        STRONGER reason than Colorado's: the 42-state rows came from the **Census
        ZCTA→county FIPS** crosswalk, not the `zipcodes` package, so each one is *one
        authoritative source disagreeing with another* over a ZCTA that may genuinely span
        counties. Recorded so they are not lost and not re-derived:
        `58621` ND (McKenzie/Golden Valley) · `82301` WY (Sweetwater/Carbon) ·
        `82701` WY (Campbell/Weston) · `83350` ID (Blaine/Minidoka) ·
        `85545` AZ (Maricopa/Gila) · `86503`,`86505` AZ (Navajo/Apache) ·
        `87313`,`87328` NM (San Juan/McKinley) · `89310` NV (Nye/Lander) ·
        `93252` CA (Ventura/Kern) · `99729` AK (Mat-Su/Denali) ·
        `99737`,`99780` AK (Copper River/Southeast Fairbanks).
        **Settling any of them needs per-county SHARES**, the same instrument Colorado's ten
        are waiting on.
      - ⚠️ **`82701` IS A DOCUMENTED DECISION THAT USPS CONTRADICTS.** The 42-state note
        records Newcastle WY as deliberately resolved to **WY Campbell**; the package says
        **Weston**. That ruling may rest on the contaminated free-text `County` column the
        same section warns about. Worth a founder look before anyone cites it again.
      - 🎯 **THE TWO PROBABLE DEFECTS: `99737` Delta Junction and `99780` Tok**, sitting
        ~117 mi from Copper River's centre under a root that is not theirs — and
        **Southeast Fairbanks Census Area is not modeled at all**, so nothing could have
        placed them correctly. Deliberately NOT fixed: both are `noindex` with 1 rendered
        row, and BOTH the current and the correct root have **zero feeds**, so there is no
        resident-visible delta — while fixing it would mint a fourth permanently-empty
        county root. **Do it as part of an Alaska feed pass, not as standalone hygiene.**
  - ⚠️ **A LABEL MISMATCH IS USUALLY *US* BEING RIGHT.** 14 Utah names disagree with USPS and
    **10 are deliberate and better** — Murray, Holladay, Taylorsville, Cottonwood Heights and
    University of Utah are real incorporated cities that USPS files under the *mailing* label
    "Salt Lake City". Never "correct" those toward USPS. The discriminator is **county and
    parent**, not the display name.
  - ⛔ **DO NOT GUESS A ZIP THE PACKAGE DOES NOT CARRY.** `84684`/`84685` are absent from it
    and are left exactly as they are. An earlier pass of this audit hand-typed `Benjamin` for
    84684 into a scratch query and **manufactured a finding that did not exist** — claims
    rule 7 in miniature. Generate the comparison; never transcribe the list.
  - ✅ **COLORADO IS NOW DONE TOO — 2 of its 12 county disagreements were real, and the
    other 10 are deliberately LEFT.** `docs/colorado-zip-identity-corrections-2026-09-22.sql`.
    **80020 Broomfield → a new BROOMFIELD County root** (a consolidated city-and-county
    since 2001, carved out of Boulder/Adams/Jefferson/Weld — so "Broomfield in Boulder
    County" was 25 years stale, not a straddle, and the resident was shown Boulder's
    commission); **80654 "Roggen" → Wiggins (80654) under a new MORGAN County root**
    (the pinned source has 80652 = Roggen/Weld and 80654 = Wiggins/Morgan — two
    different ZIPs). CO county roots 10 → 12.
  - ⛔ **THE OTHER TEN ARE NOT DEFECTS AND MUST NOT BE "FIXED" FROM THE PACKAGE ALONE**
    — 80003, 80010, 80011, 80023, 80163, 80227, 80247, 80504, 80534, 80603. They
    genuinely STRADDLE county lines (Aurora spans Adams/Arapahoe/Douglas; Longmont,
    Johnstown and Brighton each span two) or are PO-box ZIPs keyed to a post office
    rather than an area; 80003/80023 are the documented first-county collision rule.
    **What would settle them is a ZCTA↔county file carrying per-county SHARES, which
    this repo does not have.** One unshared label is not enough to move a resident's
    county government.
  - 🔑 **THREE WITNESSES WERE TRIED IN COLORADO AND ALL THREE FAILED — do not redo
    them.** (1) **The Utah centroid tiebreaker does not discriminate here**: all twelve
    CO stored centroids are byte-identical to the package point, so centroid and county
    field never contradict each other the way 84665's did. (2) **Permit-issuer
    provenance is confounded** — `denver-*`, `aurora-building-permits`,
    `adams-county-building-permits` and `weld-county-site-plan-review` all use
    `spatial_zip_radius_mi` with **no native zip column**, so a source lands on a page
    by 3–5 mile proximity, not jurisdiction; and the coverage gate runs `denver-*` on
    80227 *because the row already says Denver*, which is circular. (3) **No county
    geometry exists in-house** — `geo.zcta_boundary` has ZCTA polygons, there are no
    county boundaries, and `app_projects` has no county or jurisdiction column.
  - 📌 **SEPARATE, PRE-EXISTING, NOT TOUCHED: Colorado's tiles are far thinner than
    Utah's** — notices **81/140**, local news **60/140**, meetings **55/140**, against
    Utah's 310/310 on all three. That is a feed-wiring gap, not an identity defect.

<!-- END chunk 2 of 4 of piece 015-3-runbook-add-a-community-standing-authority-no-questions | continue with the next chunk -->
