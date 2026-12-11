<!-- CLAUDE.md lines 3917-3990 | piece 053-7-12i-state-cleanup-sites-are-their-own-map-1-layer-founder | chunk 1 of 1 -->
## 7.12i STATE CLEANUP SITES ARE THEIR OWN MAP 1 LAYER ⚖️ FOUNDER DECISION (2026-10-21)

**Florida DEP's open waste-cleanup sites (10,525 on 2026-10-21: petroleum 6,534, other waste
3,311, brownfield 327, PFAS 252, Superfund 69, FED 32) are a layer of their own, with their own
switch, "State cleanup sites", in the Regulatory records row.** The founder chose this over
drawing them as "Other project" or listing them only on the ZIP page.
- **Why they can't ride on EPA:** in ZIP 33301, 0 of DEP's 7 sites lie within ~100 m of any of
  the 24 stored EPA facilities (most are former gas stations). A cleanup site matches no project
  Type, so under the 2026-09-15 rule it would have no pin.
- **Data:** `docs/state-cleanup-sites.sql`. The table `public.state_cleanup_sites` holds every
  site, with append-only history in `state_cleanup_site_observations`. A site that leaves DEP's
  list keeps its row (`removed_from_source_at`) and is no longer drawn. Loaded daily by pg_cron
  through pg_net (`state_cleanup_fl_fire` 10:17 UTC, then `state_cleanup_fl_collect`). A run
  writes only if every request answered and the distinct sites equal DEP's own count; otherwise
  it writes nothing and marks nothing removed. It does not use `development_reports` or the
  engine, so an EPA timeout cannot affect it.
- **Readers:** `map1_state_cleanup_zip_members(zip)` returns ZCTA-polygon members only, through
  `geo.zip_point_membership_in`, never DEP's ZIP5 (DEP files a 33309 site under 33301).
  `map1_state_cleanup_near(lat,lng,radius_mi)` serves address mode.
- **Page:** `lib/state-cleanup.js` owns the mapping, marker (brown circle "C"), popup, list and
  switch. Every Map 1 surface asks `HS.isStateCleanup`. The sites never enter the EPA facility
  count, the development counts, the lifecycle rails or the indexability decision.
- Tests: `test/state_cleanup_pg` (36 checks, 8 mutations killed; `state-cleanup-suite.yml`),
  `test/state-cleanup.test.mjs`, `test/map1-state-cleanup.browser.test.mjs`.
- ✅ **Applied 2026-10-21 17:03Z** (`db-sql.yml` run `39640349827`; `apply_migration` timed out on the
  file's size, so the committed file ran instead; the tables went in first as migration
  `state_cleanup_sites_tables`). First load (run 1, fired by hand) was complete: 10,525 sites stored,
  10,525 first-seen observations; 23 sites have no point and are stored but never drawn. **406 of the
  441 Florida ZIP pages carry at least one site (5,307 pins, at most 171 on one page).** ZIP 33301 shows
  9 by its polygon, where DEP's own ZIP5 field listed 7 (one of them in 33309). Visitors can run only
  the two readers.
- **The ZIP detail page (`community.html`) deliberately does not list them.** The 2026-09-25 founder
  decision limits What's Changing to Development, Government and Local news. The sites are on Map 1.
- **More states share one loader (2026-10-21).** A state list is one row in
  `public.state_cleanup_sources` plus one branch in `state_cleanup_map_feature`. The fire
  (`state_cleanup_fire(source)`), the collect (`state_cleanup_collect()`), the completeness check,
  the history and the readers are shared; `state_cleanup_fl_fire/_fl_collect` are now wrappers.
  - **Washington Ecology is the second source.** It loads the 6,428 sites whose SiteStatus is not
    "No Further Action" (of 14,727). Each pin links to the site's own Ecology page,
    `apps.ecology.wa.gov/cleanupsearch/site/<CleanupSiteId>`, which answered 200 for a real site
    and 404 for a made-up id. Status words are shown as published. The layer has no category.
  - ⛔ **Not loaded, because a pin must link to the site's own public record:**
    - New Jersey's Known Contaminated Sites (12,600). Its per-site search, njems.nj.gov/DataMiner,
      answers a bot challenge.
    - Michigan Part 201 (19,000). There is no public per-site page; RIDE needs a MiLogin.
  - Tested in `test/state_cleanup_pg`: 50 checks, 11 deliberate breaks, each caught. Three of the
    breaks are new: a Washington run removing Florida sites, anyone being able to fire a source,
    and a new OBJECTID counting as a change.
- **Audit follow-up (2026-10-22), five fixes:**
  - **Health alert.** homesignal-ingest's `state_cleanup_loads` check pages when a source has no
    complete load in 30 h, or when its newest run failed.
  - **Private homes are not named.** The readers send "Residential property", with
    `name_withheld: true`, decided once by `public.state_cleanup_display_name`. The stored row
    keeps the publisher's name.
    - The rule has three narrow patterns. Measured: 104 current hits (FL 5, WA 99), every one read
      and every one a home.
    - "<Name> Property" (683 sites) is deliberately not matched, because it cannot tell a person
      from a county or a company.
  - **"Checked" date.** Every popup says "From <agency>'s list, checked <date>". The date is the
    reader's `checked_at`, i.e. `last_seen_at`. FL `source_loaded_at` partly echoes our own run
    time and WA has none, so it is not used.
  - **Shared links.** A link shared by several sites reads "facility documents (N cleanup sites
    here)", from the reader's `record_url_sites`, which counts current sites only.
    - Measured: 453 DEP facility pages cover 1,188 sites, the largest 74.
  - **One pin per point.** Sites at the same point are one pin, "N cleanup sites at this
    location".
    - Grouping is decided once, in `HS.stateCleanupSitesFrom`, so all three map views draw the
      same thing.
    - The list and every count stay per site (`HS.stateCleanupMembers`), and the popup lists up
      to 8 of the sites.
    - Measured: FL 463 points carry 1,174 sites; WA 107 carry 303.
  - Tests: the SQL suite has 59 checks and 15 deliberate breaks, each caught; plus
    `test/state-cleanup.test.mjs` E1–E17 and the browser test's shared-point case.

<!-- END chunk 1 of 1 of piece 053-7-12i-state-cleanup-sites-are-their-own-map-1-layer-founder | last chunk of this piece -->
