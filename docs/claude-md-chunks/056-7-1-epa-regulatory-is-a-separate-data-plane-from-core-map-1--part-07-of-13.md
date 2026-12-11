<!-- CLAUDE.md lines 4817-4950 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 7 of 13 -->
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
<!-- END chunk 7 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
