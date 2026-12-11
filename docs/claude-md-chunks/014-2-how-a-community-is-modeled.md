<!-- CLAUDE.md lines 777-861 | piece 014-2-how-a-community-is-modeled | chunk 1 of 1 -->
## 2. How a community is modeled

`communities` columns (live schema): `id uuid pk`, `name`, `county`, `state`,
`zip_codes text[]`, `level` (`county|city|zip|neighborhood`, default `county`),
`parent_id uuid` (self-ref, for splitting big counties), `government_topics text[]`.

- **The ZIP is the resident-facing PAGE; city/county are cascaded government layers.**
  Citizens think in ZIP codes, so the backbone is built **per ZIP**: each ZIP is a
  `level=zip` community (its own page), `parent_id` → its city (or county), and it
  **inherits** government by cascading UP the chain (city council + county + eventually
  state). A ZIP has no government of its own — it layers its parents' meetings on top.
  A ZIP resolves to the **most-specific** live community that contains it (`zip > city >
  county`). See `docs/community-build-source-of-truth.md` §13.
- **Each row holds ONLY its own level's `government_topics`.** County row = county
  topics; city row = that city's council; ZIP row = `[]` (inherits via cascade). Never
  jam a town's council onto the county row — that breaks sibling-exclusion scoping.
- **Content + subscriptions anchor at the chain ROOT** (the content-bearing community —
  the county today); the page scopes displayed content by the ancestor topic set, so a
  sibling town's meetings never leak onto another's page.
- ⚖️ **A ZIP page ALSO reads every city that covers part of its land (founder, option 3,
  2026-10-18).** `public.zip_government_bodies(zip)` (`docs/zip-government-bodies.sql`) lists
  the county plus each incorporated place with ≥1% of the ZIP's land (Census ZCTA↔place
  overlap, `docs/zcta-place-overlap.sql`), labelled as a LAND share, never population; a
  city counts as having a source only when it has an active feed. `app_refresh_zip` reads
  Government Notices and the meeting mirror for all of them
  (`docs/app-refresh-zip-every-government.sql`; rollback archived under tag
  `pre-every-government`); **Local News stays root-only.** So the root-anchor rule above
  now holds for county and news picks only: a **city** pick is keyed
  `"<communityId>|<topic>"` and filed on THAT city's community, because the city publishes
  it. ZIPs with no Census area (PO boxes) say "not measured" rather than listing guesses.
  - ⚖️ **Below 1%, the town a ZIP is named for still lists (founder, 2026-10-21).** Wiggins
    town is 0.56% of rural ZIP 80654 "Wiggins". A place is admitted when the ZIP page is named
    for it AND more than half of the place's own land lies in that ZIP; the second half keeps
    out post-office names (98155 "Seattle" holds 0.02% of Seattle). Decided once, in
    `public.zip_government_places`; the city-links view and `zip_government_bodies` both read it.
    Measured 2026-10-21: 575 towns added by it (largest 36 km²), 83 named-but-not-home left out.
  - **City communities exist only for cities whose own source we read** (Pierce WA, 2026-10-18:
    Tacoma, Gig Harbor, Sumner, Edgewood, Milton, University Place; `level=city`, `zip_codes '{}'`,
    seed `docs/pierce-city-communities-seed.sql`, which also records the 12 held cities and why).
    Measure it with `scripts/audits/county-launch-readiness.sql` checks 9 and 13. Meetings are read
    live, so a city's meetings do not appear in `app_changes`; `has_source` is the signal.
- **Universal topics are shared** across all communities (News, Emerging Tech,
  Global Best Practices — see `topics.js::UNIVERSAL_TOPICS`); you never configure
  them per community.
- **`government_topics` is the only per-community topic list.** It must list exactly
  the government feeds that actually exist for that place in `homesignal-ingest`,
  using verbatim canonical labels.

🛑 **CORRECTED 2026-09-22 — `?community=<slug>` IS NOT A SHIPPED ROUTE. Seven places in
this file say it is; none of them is true of the code.** Measured by grepping the shipped
tree, not recalled: `community.html` + `lib/community-page.js` read exactly ONE parameter,
`focus` (`lib/community-page.js:24`). The only URL entry points that exist are
**`?zip=`** (`shell.js:16`, `HS.parseZipParam`) and **`?id=`** (`shell.js:1072`), plus the
canonical path `/community/<zip>/`. The string `community=` appears as an INPUT **nowhere**
in shipping code, and `communities.js::byIdOrSlug` — the fallback this file credits — has
**ZERO callers**.

- 🔑 **THE CONSEQUENCE THAT MATTERS: renaming a `slug` breaks nothing, and treating it as
  dangerous costs real work.** Four slugs were renamed on 2026-09-22 (`orem-84059` →
  `vineyard-84059`, `lake-shore` → `sterling-84665`, `richmond-84332` → `providence-84332`,
  `roggen-84654` → `wiggins-80654`). I then reported "4 slugs changed, no redirects" as an
  outstanding defect and proposed a schema change to add slug aliases. **That defect does
  not exist.** `slug` is today a stored label with no runtime reader on the community page.
- ⚠️ **AND THE WAY I GOT IT WRONG IS THE LESSON, because it happened inside an audit whose
  own headline finding was "I verified a resident-facing claim against the database instead
  of against what the page serves."** I read §2 and believed it. A doc describing a route is
  not the route — grep the entry point. Same shape as the PAT blocker corrected the previous
  day, one level in.
- 📌 **NOT CHANGED, deliberately:** `slug` stays populated and unique (it is a stable human
  key, the seeds set it, and `?community=` may be wired later); `communities.js::byIdOrSlug`
  is left in place as dead-but-harmless fallback code rather than removed in a docs change.
  **If `?community=` is ever wired, it must resolve against the DB `slug` column** — the
  design this file already describes — and only then does a rename need an alias story.

*(The sentences below are retained as the dated record of the intended design. Read them as
DESIGN INTENT, not as shipped behaviour.)*

`community.html` resolution (already built): `?id=<uuid>` → DB by id;
`?zip=<zip>` → DB by `zip_codes` containment; `?community=<slug>` → DB by `slug`
(falls back to the `communities.js` slug→id map for rows not yet backfilled). So **a
brand-new DB row is immediately reachable by `?id=`, `?zip=`, and — once it has a
`slug` — `?community=<slug>`, with no repo change**. That's the pure-data path.

---

<!-- END chunk 1 of 1 of piece 014-2-how-a-community-is-modeled | last chunk of this piece -->
