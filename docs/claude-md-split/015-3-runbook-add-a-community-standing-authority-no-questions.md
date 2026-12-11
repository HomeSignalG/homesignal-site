<!-- CLAUDE.md lines 862-1304 -->
## 3. RUNBOOK — add a community (standing authority, no questions)

> Full reference: **`docs/community-build-source-of-truth.md`** (Step 0 preflight,
> verified code anchors, no-stop standing answers, the site↔ingest contract).
> **Onboarding many communities at once, unattended/overnight → its §12 batch runbook**
> (one authoritative dataset, idempotent resumable load, quarantine-don't-stop
> validation, overlap policy, programmatic verification).
> **Handed a county + its ZIP codes and told to "run overnight without stopping" → §14**
> (the whole-county-from-a-ZIP-list runbook: settled per-ZIP model so nothing is re-asked,
> first-party-only feeds via the state PMN system, CI as the live feed-check because the
> sandbox has no egress, per-ZIP inventory output). Every pausable decision has a
> pre-settled answer there; the only stops are §10.

**Step 0 — the first minute: front-load all permissions.** Handle these once, up front,
then run with no prompts (this is the whole point — the build must run unattended /
overnight). Self-check: `cat .claude/settings.json`.
- 🛑 **A 2026-09-22 EDIT TOLD YOU TO SKIP THIS STEP. IT WAS WRONG AND IS REMOVED — DO STEP 0.**
  It claimed the Supabase prompts had stopped; that claim was retracted the same day (the
  founder is still prompted, and an agent cannot observe a prompt at all — see the Supabase
  standing-access section). **The session shape still gates an unattended build**, so the
  bullet below is live guidance, not a receipt.
- 🛑 **CORRECTED 2026-09-21 — OPEN THE SESSION ON *ONE* REPO, THEN `add_repo` THE OTHER.**
  The two bullets below are backwards and are retained as the dated receipt. A cloud session
  with **several** repositories starts ABOVE the clones and loads **no permission rules** from
  either `.claude/settings.json`; with **one** it loads them (documented, not a hypothesis) and
  Supabase stops prompting. **`defaultMode: bypassPermissions` is ignored silently in cloud
  sessions** and "Bypass permissions" is not offered in the web mode picker at all — so there
  is nothing to set manually, and `permissions.allow` is the load-bearing half of those files.
  A later `add_repo` does not unload rules already in effect, so **start on `homesignal-site`
  alone, then attach `homesignal-ingest`** — both repos AND no prompts. Quotes and the four
  measured non-fixes: the Supabase standing-access section above. *(Retained, do not follow:)*
- **Permission mode = Bypass permissions.** This repo ships `.claude/settings.json`
  (`defaultMode: bypassPermissions` + allow-list), so a **fresh** session starts clean.
  If already mid-session, set the web-UI mode to Bypass manually — a committed file
  can't flip a running session.
- **Both repos in sources from the start** (`homesignal-site` + `homesignal-ingest`),
  launched as a **fresh** session. Mid-session `add_repo` does **not** apply the added
  repo's bypass. (Site-only work — the DB row + page verify — needs only this repo.)
- **Network egress** only matters if you must *research* feed sources here; the pure
  DB-row path works under any policy.

Then do the runbook end-to-end without pausing. The session already runs in
`bypassPermissions` with Supabase + GitHub allow-listed (`.claude/settings.json`).

1. **Insert the row** (Supabase — `mcp__Supabase__apply_migration`, project
   `qwnnmljucajnexpxdgxr`). Idempotent form:
   ```sql
   insert into public.communities (name, county, state, zip_codes, level, government_topics, slug)
   values (
     'Tremonton, Utah', 'Box Elder', 'Utah',
     array['84337'],                 -- every ZIP the community covers
     'city',                         -- county | city | zip | neighborhood
     array[]::text[],                -- fill once feeds exist (step 3); [] is a valid start
     'tremonton'                     -- kebab-case slug; enables ?community=<slug> as pure data
   )
   on conflict do nothing;
   ```
   For a sub-community of an existing county, also set `parent_id` to the parent's
   `id`. Capture the returned `id`.
2. **Verify it resolves.** `select id, name, level, zip_codes, government_topics
   from public.communities order by name;` then confirm the page loads at
   `https://jodytracks.com/community.html?zip=<a-covered-zip>` (and `?id=<uuid>`).
   No alerts/meetings yet is expected — content comes from step 3.
3. **Wire the content feeds** in `homesignal-ingest` (separate repo). Add the
   community's government RSS/feed rows to `feeds.csv` keyed by `community_id`, and
   make its Government topic labels match `government_topics` **word-for-word** in
   both places (DB row + ingest). Universal topics (News/Emerging/Global) need **no
   per-community feed config** — but their content is still stored per `community_id`
   (no alert is community-agnostic), so those tiles are empty too until the ingest
   pipeline runs for this community. "Automatic" = zero config, not zero pipeline.
   *If that repo isn't in the session, add it (`add_repo`) and do it there; if you
   can't, note explicitly that gov notices stay empty until feeds are configured.*
4. **(Optional)** the `slug` set in step 1 already makes `?community=<slug>` work
   from the DB. Only add a `communities.js` bootstrap entry (`slug`, `id`, `name`,
   `page: 'community.html'`, `zips`, `governmentTopics`) if you want the dashboard
   registry / offline fallback to know the community too. Not required to be live.

**Do NOT** create a new `<community>.html`, and **do NOT** edit the frozen
`box-elder.html` / `eagle-mountain.html`. (The engine repo's build doc has a legacy
"clone `box-elder.html`" standing answer — that is **superseded here** by §0; if you're
following that playbook and hit "clone the page," use the dynamic page instead. See
`docs/community-build-source-of-truth.md` §4 for the reconciliation.)

**Big-county / metro standing answers (no stop — see `docs/community-build-source-of-truth.md`
§9 & §13.9, the Salt Lake County pattern):**
- **Many ZIPs per city** → one `level=zip` page per ZIP named `"<place> (<ZIP>)"` (distinct
  name + slug); never one bare city slug for many ZIPs.
- **A ZIP spanning multiple cities** → still ONE ZIP page, `parent_id`→county, labeled with
  every place; don't split it or pick one city.
- **A cross-county border ZIP already on another county row** → build the ZIP page (it
  resolves most-specific), but keep it OFF your county-level `zip_codes` array (avoids the one
  real same-level county collision). Not a stop.
- **Incorporated city councils in a site-only session** → defer. Seed county + ZIP pages
  (`government_topics=[]`, inherit county via cascade); add a `City government (X)` topic only
  after that city's meeting feed is verified/wired on the ingest side.

**Definition of DONE — run to a GREEN DEPLOY, do NOT stop early (full contract:
`docs/community-build-source-of-truth.md` §15).** A build is *not* finished when the DB
rows exist — stopping there, or pausing to ask "should I deploy?", is the #1 failure mode.
Run this whole sequence **without asking** (every step is pre-authorized):
1. Apply the seed (rows) + resolution probe (most-specific resolves; no dup slugs).
2. Write + commit `docs/<place>-communities-seed.sql` to the assigned branch.
3. If a new question came up that §9 didn't answer, **add the standing answer to §9 +
   this file in the same build** (so #N+1 never re-asks).
4. **Open AND squash-merge the PR to `main`** — this is "deploy," and it is
   **pre-authorized for a community build** (the old "PR only if asked" rule is retired for
   all work). The pages are already live via Supabase; the merge ships seed/docs + arms CI.
5. Confirm the **Pages deploy** for the merge commit is green (a transient "try again later"
   self-heals — re-check, don't stop).
6. Confirm the **`verify-communities` CI run** is green; if red, **fix + re-run until green**
   (bad assertion → fix script; real broken page → fix row). Only then report done, with
   numbers, noting any deferred ingest item **(logged, not blocking)**.

**When to stop and ask (the ONLY cases):** the schema doesn't support what's needed
(a genuinely new column/table), a *same-level* ZIP collision that is systematic/state-wide
(a single cross-county border ZIP is NOT this — handle per above), secrets/PII/subscriber
exposure, a destructive DB change, or a legal/consent change. Ordinary "add community N" —
including a whole metro county of ZIPs, **plus its deploy + CI-verify** — never qualifies;
just ship it. "Should I deploy?", "is it done?", "a feed isn't wired", "CI went red" are
**all answered above — do not stop for them.**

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

- ✅ **Box Elder is modeled per-ZIP (pattern A)** — county row = 7 county topics; Brigham
  City / Tremonton = their own council; each covered ZIP = its own `level=zip` page
  inheriting the county. Full tree in `docs/box-elder-communities-seed.sql`.
- 🟢 **Box Elder per-ZIP pilot is LIVE — 18/18 pages, subscribable** (DB-verified). All 18
  ZIPs resolve to their own page (16 `level=zip` + Brigham City/Tremonton `city`) and a
  resident can pick topics + sign up on each: the **16 town ZIP pages** → Box Elder
  **County** government (7 topics) + universal (News/Emerging/Global); **Brigham City /
  Tremonton** → their **own council** + county + universal. Subscriptions anchor to the
  Box Elder County `community_id` (chain root), so they match and deliver.
  ⚠️ **Not eyeballed live** — the build sandbox can't reach Supabase/`jodytracks.com`
  (egress blocked → `HTTP 000`); verified by data + deployed code + static render, **not**
  an end-to-end browser signup. Confirm on the real site (`?zip=84312` → pick a topic →
  sign up). Each small town's **own council** is the pending ingest follow-up.
- 🟢 **Salt Lake County per-ZIP build is LIVE — 37 rows (1 county + 36 ZIP pages)**
  (DB-verified). This is the **metro-county** reference (Box Elder is the rural one): dense
  ZIPs, many-ZIPs-per-city, multi-city and cross-county ZIPs — all handled by the same model,
  **no new fork**. County root = the 6 canonical topics (same six as Utah County); every ZIP
  is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting the county via cascade. Multi-city ZIPs (e.g. `Salt Lake City / Millcreek
  (84106)`) stay one page; the cross-county ZIP `84065` (already on the live Utah County row)
  is built as a ZIP page but kept **off** the county-level array to avoid a same-level
  collision. **City councils (Salt Lake City, Sandy, West Valley City, …) are intentionally
  deferred** to the ingest step (no subscribable `City government (X)` topic before its feed
  is verified). Full tree + standing answers: `docs/salt-lake-county-communities-seed.sql`,
  `docs/community-build-source-of-truth.md` §9 & §13.9. Same egress caveat — not eyeballed
  live; confirm on the real site (`?zip=84101` → pick a topic → sign up).
- 🟢 **Colorado Front Range per-ZIP build is LIVE — 148 rows (9 county roots + 139 ZIP
  pages)** (DB-verified). First **out-of-state** build (all prior were UT) and the widest
  yet: Douglas, El Paso, Larimer, Weld, Adams, Jefferson, Arapahoe, Boulder, Denver — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. 4 cross-county collision ZIPs in the source (`80003`, `80023`,
  `80516`, `80549`) each got **one** page parented to the first county + labeled with both
  places, and were kept **off** every other county-level array (§9/§12.4). County slugs carry
  a `-co` suffix (`douglas-county-co`, …) so common county names don't collide with future
  states. City councils (Denver, Colorado Springs, Aurora, Fort Collins, Boulder, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/colorado-communities-seed.sql`.
  Resolution probe passed (all 4 collision ZIPs + samples resolve most-specific; 0 dup slugs);
  same egress caveat — confirm on the real site (`?zip=80202` → pick a topic → sign up).
- 🟢 **Michigan (SE Michigan metro + Grand Rapids/Lansing/Flint) per-ZIP build is LIVE —
  371 rows (11 county roots + 360 ZIP pages)** (DB-verified). Second **out-of-state** build
  and the largest single batch yet: Wayne, Oakland, Macomb, Kent, Washtenaw, Ottawa, Genesee,
  Shiawassee, Ingham, Livingston, Monroe — same model, **no new fork**. Each county root = the
  6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0 "never guess a ZIP↔county mapping"), not hand-typed. **No cross-county
  collisions** — all 360 ZIPs mapped to exactly one MI county and none was pre-claimed by a
  live row. County slugs carry a `-mi` suffix (`wayne-county-mi`, …). City councils (Detroit,
  Grand Rapids, Ann Arbor, Lansing, Flint, Warren, Sterling Heights, Troy, Livonia, Dearborn,
  …) are intentionally **deferred** to the ingest step. Full tree: `docs/michigan-communities-seed.sql`.
  Resolution probe passed (20-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=48226` → pick a topic → sign up).
- 🟢 **Washington (Puget Sound metros + Spokane + Yakima Valley + Tri-Cities + NW counties)
  per-ZIP build is LIVE — 374 rows (13 county roots + 361 ZIP pages)** (DB-verified). Third
  **out-of-state** build: King, Pierce, Snohomish, Spokane, Yakima, Clark, Thurston, Whatcom,
  Skagit, Benton, plus single-ZIP roots Kittitas, Lewis, Stevens — same model, **no new fork**.
  Each county root = the 6 canonical topics; every requested ZIP is a `level=zip` page named
  `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The
  ZIP→city→county crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled
  offline USPS database — §12.0), not hand-typed. **No cross-county collisions** — all 361 ZIPs
  mapped to exactly one WA county and WA had zero rows pre-seed (prior states are UT/CO/MI ZIP
  ranges). County slugs carry a `-wa` suffix (`king-county-wa`, …). Two crosswalk edge cases:
  `98082` (Mill Creek) had a blank county field in the package but its city sits wholly in
  Snohomish County, so it's parented there from the package's own city value; `99015` (Freeman)
  is **not in the crosswalk at all** and was **quarantined** (excluded, not guessed — §12.2).
  City councils (Seattle, Tacoma, Spokane, Bellevue, Everett, Vancouver, Yakima, Olympia,
  Bellingham, …) are intentionally **deferred** to the ingest step. Full tree:
  `docs/washington-communities-seed.sql`. Resolution probe passed (13-ZIP sample all resolve
  most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm on the
  real site (`?zip=98101` → pick a topic → sign up).
- 🟢 **Illinois (Chicago metro + collar counties + Rockford + Metro East + Champaign-Urbana)
  per-ZIP build is LIVE — 485 rows (11 county roots + 474 ZIP pages)** (DB-verified). Fourth
  **out-of-state** build (prior: UT/CO/MI/WA) and the densest metro yet (Cook County alone =
  216 ZIP pages): Cook, DuPage, Kane, Lake, McHenry, Will, Kendall, LaSalle, Winnebago,
  Madison, Champaign — same model, **no new fork**. Each county root = the 6 canonical topics;
  every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county,
  `government_topics=[]`) inheriting via cascade. The ZIP→city→county crosswalk was generated
  from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS database — §12.0), not
  hand-typed. **No cross-county collisions** — all 474 ZIPs mapped to exactly one IL county
  and IL had zero rows pre-seed. County-name casing was canonicalized where the package was
  inconsistent (DuPage/Dupage, McHenry/Mchenry) so each county has exactly one root. One
  crosswalk edge case: `60569` (Aurora) is a UNIQUE-type corporate ZIP with a blank county
  field and was **quarantined** (excluded, not guessed — §12.2). City councils (Chicago,
  Aurora, Rockford, Naperville, Joliet, Elgin, Evanston, Cicero, Champaign, Urbana, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/illinois-communities-seed.sql`.
  Resolution probe passed (9-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=60601` → pick a topic → sign up).
- 🟢 **Texas (Central Texas / Austin metro + DFW-north collar + Greater Houston collar +
  New Braunfels edge) per-ZIP build is LIVE — 267 rows (18 county roots + 249 ZIP pages)**
  (DB-verified). Fifth **out-of-state** build: Travis, Denton, Collin, Williamson, Montgomery,
  Fort Bend, Hays, Comal, Bastrop, Burnet, Llano, Bexar, plus single-ZIP roots Brazoria,
  Caldwell, Harris, Lampasas, Liberty, Walker — same model, **no new fork**. Each county root =
  the 6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0), not hand-typed; city names used verbatim from the package (e.g. "Mckinney",
  "Mc Dade"). **No collisions** — all 249 ZIPs mapped to exactly one TX county, 0 quarantined,
  and TX had zero rows pre-seed (prior states are UT/CO/MI/WA ZIP ranges). County slugs carry a
  `-tx` suffix (`travis-county-tx`, …) so common county names (Montgomery, Liberty, Walker, …)
  don't collide across states. City councils (Austin, Plano, McKinney, Frisco, Denton, Sugar
  Land, Conroe, Round Rock, Georgetown, San Antonio, …) intentionally **deferred** to the ingest
  step. Full tree: `docs/texas-communities-seed.sql`. Resolution probe passed (10-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=78701` → pick a topic → sign up).
- 🟢 **Minnesota (Twin Cities metro + St. Cloud + Rochester + collar counties) per-ZIP build is
  LIVE — 190 rows (18 county roots + 172 ZIP pages)** (DB-verified). Sixth **out-of-state**
  build: Hennepin, Ramsey, Washington, Dakota, Stearns, Carver, Olmsted, Wright, Anoka, Scott,
  Sherburne, plus single-ZIP roots Benton, Chisago, Dodge, Isanti, Rice, Todd, Wabasha — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. The ZIP→city→county crosswalk was generated from the **`zipcodes`
  PyPI package v3.0.0** (§12.0), not hand-typed; USPS city names used verbatim (e.g. "Saint
  Paul" for the 551xx block). **No collisions** — all 172 ZIPs mapped to exactly one MN county,
  0 quarantined, and MN had zero rows pre-seed. County slugs carry a `-mn` suffix
  (`hennepin-county-mn`, `benton-county-mn` — Benton also exists in WA, so the suffix prevents a
  cross-state slug clash). Note St. Cloud's `56304` maps to Sherburne and `56367` (Rice) to
  Benton per the package's single authoritative assignment (St. Cloud physically spans
  Stearns/Benton/Sherburne). City councils (Minneapolis, Saint Paul, Bloomington, Rochester,
  Eden Prairie, Plymouth, St. Cloud, …) intentionally **deferred** to the ingest step. Full
  tree: `docs/minnesota-communities-seed.sql`. Resolution probe passed (11-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=55401` → pick a topic → sign up).
- 🟢 **Massachusetts (statewide — Greater Boston + Cape Cod + Berkshires + Pioneer Valley +
  South Coast + Central MA) per-ZIP build is LIVE — 603 rows (11 county roots + 592 ZIP pages)**
  (DB-verified). Seventh **out-of-state** build and the first covering an entire state's
  requested ZIP set in one pass: Middlesex (110), Worcester (99), Plymouth (61), Essex (57),
  Barnstable (55), Hampden (53), Norfolk (45), Bristol (44), Berkshire (38), Hampshire (29),
  Suffolk (1) — same model, **no new fork**. Each county root = the 6 canonical topics; every
  requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county,
  `government_topics=[]`) inheriting via cascade. The ZIP→city→county crosswalk was generated
  from the **`zipcodes` PyPI package v3.0.0** (§12.0), not hand-typed; USPS city names used
  verbatim. All 592 input ZIPs were entered as leading-zero MA ZIPs (zero-padded from the
  request list, e.g. `2138`→`02138`). **No collisions** — all 592 ZIPs mapped to exactly one MA
  county, **0 quarantined**, and MA had zero rows pre-seed (prior states are UT/CO/MI/WA/IL/TX/MN
  ZIP ranges). County slugs carry a `-ma` suffix (`middlesex-county-ma`, … — Bristol/Essex/
  Middlesex/Norfolk/Plymouth are all shared with other states, so the suffix prevents a
  cross-state slug clash). Two crosswalk notes: `05501`/`05544` (Andover IRS ZIPs) map to Essex;
  `02212` (a Boston P.O. block) is Suffolk County's only ZIP here while `02238` (a Cambridge P.O.
  block) maps to Middlesex. City councils / town meetings (Boston, Worcester, Springfield,
  Cambridge, Lowell, Brockton, Quincy, Newton, …) intentionally **deferred** to the ingest step.
  Full tree: `docs/massachusetts-communities-seed.sql`. Resolution probe passed (12-ZIP sample
  all resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat —
  confirm on the real site (`?zip=02138` → pick a topic → sign up).
- 🟢 **The 42 REMAINING STATES per-ZIP build is LIVE — 9,729 rows (405 county roots + 9,324 ZIP
  pages)** (DB-verified). The largest batch by far and the one that **completes all 50 states**
  (the 8 prior builds — UT/CO/MI/WA/IL/TX/MN + MA — cover the rest). Top-10 counties per state
  across AL, AK, AZ, AR, CA, CT, DE, FL, GA, HI, ID, IN, IA, KS, KY, LA, ME, MD, MS, MO, MT, NE,
  NV, NH, NJ, NM, NY, NC, ND, OH, OK, OR, PA, RI, SC, SD, TN, VT, VA, WV, WI, WY — **same model,
  no new fork**. Each county root = the 6 canonical topics; every ZIP is a `level=zip` page named
  `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The
  ZIP→county crosswalk came from the uploaded **U.S. Census 2020 ZCTA5→County Relationship File**
  (an authoritative §12.0 dataset), **not** hand-typed; county identity is keyed on **`county_fips`**
  with **`Census_County_Name`** for display. The dataset's free-text `County` column was
  **contaminated** (RI/CT/DE/HI planning regions like "Narragansett Bay Area"/"Blackstone Valley";
  AK boroughs/LA parishes/independent cities mislabeled "County") and was **ignored** — fips is the
  truth (new standing answer, §9 + community-build-source-of-truth §9). Consequently **independent
  cities and Alaska boroughs/census areas are distinct county-equivalent roots by fips** — Baltimore
  city vs Baltimore County, St. Louis city vs St. Louis County, Fairfax city vs Fairfax County,
  Virginia Beach city, Anchorage Municipality, Valdez-Cordova split into Chugach + Copper River —
  which is why AK/MD/MO/VA show 11 roots (not a bug). USPS city labels from the **`zipcodes` PyPI
  v3.0.0** package; 450 ZCTA-only ZIPs absent from that package fall back to the Census county-name
  label (authoritative, not guessed). Two cross-state border ZCTAs — `20135` (Bluemont) and `82701`
  (Newcastle) — were each listed under two states by the CSV's ZCTA overlap; each resolves to its
  authoritative USPS state (VA Loudoun, WY Campbell). **No collisions** with the 8 existing states
  (disjoint ZIP ranges — 0 ZIP overlap, 0 dup slugs). City councils intentionally **deferred** to
  the ingest step. Full tree: `docs/remaining-states-communities-seed.sql`. Resolution probe passed
  (most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm on the
  real site (`?zip=35801` → pick a topic → sign up).
- ⚠️ **Delivery split is the open cross-repo item.** Notices and Meetings are separate
  *tiles*, but making them independently *deliverable* — and the email structure (default:
  two emails, one 5 PM Central window, news rides with notices — a **founder** call) —
  lives in `homesignal-ingest` `digest.py`. Spec: `docs/notices-vs-meetings-delivery-handoff.md`.
- 🗺️ **Government CONTENT is the real frontier — mapped in `docs/state-notice-portals.md`.**
  Pages are pure data everywhere; government Notices/Meetings content exists for **only 3 Utah
  communities** (Utah County, Box Elder, Eagle Mountain — DB-verified). Standing answer for
  scaling it (so no session re-derives): **adding a state's government content is NOT pure data.**
  `ingest.py`'s `source_type=html` handler is **Utah-PMN-specific** (`is_pmn_body_url()` hard-checks
  `"utah.gov/pmn"`; `parse_pmn_body/notice/date` assume its exact HTML) — so each new portal format
  needs its own **parser adapter in `homesignal-ingest`** (CI-verified; sandbox has no egress).
  Of all 50 states, only ~4 besides Utah have a first-party statewide portal that carries **local**
  city/county bodies (NV, RI, ND, OH⚠️demoted); 21 are first-party but **state-agency-scoped**, 16
  are **aggregator-only (barred — press associations)**, 8 have **no statewide system**. The real
  unlock is therefore a **civic-agenda VENDOR adapter, not per-state portals**: **Granicus**
  (`<entity>.granicus.com/ViewPublisher.php?view_id=N`) hosts county/city agendas nationwide, so one
  adapter widens coverage across every state at once (then CivicPlus/Legistar/PrimeGov for the tail).
  Full registry + recommended wire order: `docs/state-notice-portals.md`.
- 🟢 **Government content is LIVE across 13 non-Utah counties / 8 states (675 meetings) + 4 Utah
  communities** (DB-verified). From Utah-only at the start of this build to: **Clark NV (104), Multnomah
  OR (101), Wake NC (102), Hennepin MN (100), Douglas NV (100), Genesee MI (25), Mecklenburg NC (25),
  Washoe NV (24), King WA (24), Ramsey MN (21), Pima AZ (19), Oakland MI (15), Travis TX (15)** — plus
  Salt Lake County UT (15, CivicClerk). All anchored to their county root under `County Commission &
  county business`, all first-party, all title-verified as the correct board, all correctly dated
  (adapters drop undated/unsourced items — no fabrication). Proven via **three vendor adapters**:
  state-agnostic **Granicus RSS** (`parse_granicus_rss` — Douglas/Clark/Wake/Hennepin/Multnomah), the
  existing **Legistar** (`adapters/legistar.py` — Genesee/Mecklenburg/Washoe/King/Pima/Ramsey), and the
  new **CivicClerk** (`adapters/civicclerk.py`, reads the `<sub>.api.civicclerk.com/v1/Events` OData API
  behind the portal SPA — Oakland/Travis/Salt Lake). **Widening is now pure data**: add a feed row per
  county — Granicus `rss → <entity>.granicus.com/ViewPublisherRSS.php?view_id=N&mode=agendas`, Legistar
  `html → <client>.legistar.com/Calendar.aspx`, or CivicClerk `html → <sub>.portal.civicclerk.com/` —
  keyed to its root; a wrong URL yields 0, never fake data.
- 🔑 **The frontier blocker is the `feeds.csv` → `public.feeds` sync, not the adapters** (learned this
  build). Config is **DB-first** (`load_config`), so a feed added only to `feeds.csv` never runs on the
  schedule (that's why Genesee sat at 0 despite a "LIVE" note). Wire pattern that works: dry-run
  (`dryrun-feed.yml`, read-only) → insert the row into `public.feeds` → `golive-feed.yml`
  (`ONLY_FEED` single-feed live ingest) OR a full ingest → verify meeting **titles** in the DB (confirm
  the right body, not a sub-committee). Adapters now exist for **Granicus RSS, Legistar, CivicClerk,
  iQM2, CivicPlus AgendaCenter** — the four dominant civic-agenda vendors, so most US counties are now
  reachable as pure data. Known gaps: bespoke county systems (Wayne MI = YouTube/PDF, Cuyahoga/Hamilton
  OH = own portals, Maricopa AZ AgendaCenter needs the right category CID). Full registry, wire order,
  and per-county receipts: `docs/state-notice-portals.md`.

---

