<!-- CLAUDE.md lines 6967-7018 | piece 101-the-zip-development-lists-hold-what-map-1-draws-official-por | chunk 1 of 1 -->
## THE ZIP DEVELOPMENT LISTS HOLD WHAT MAP 1 DRAWS; OFFICIAL PORTALS ARE RECORDED (2026-11-12)

Map 1 in ZIP mode draws app_projects members AND the national data-centre plane (`map1_dc_zip_members`). The ZIP
page (`lib/community-page.js`) and `development.html` listed only app_projects, so a data centre drawn as Proposed
was missing from both lists and from the Development tile (Behring 415 20th Street, 94612, canonical entity
`e59b8d43…`, Compute Atlas). `lib/data.js` `nationalDataCenters()` had been written for this and had no caller.
- **One combiner, `HS.data.zipDevelopment(zip, home)`**, read by both list pages: authoritative rows + the server's
  `member` rows, nothing merged across planes (0 app_projects rows carry a `dc:` key, measured 2026-11-12). The
  geography verdict (`complete`/`outcome`) stays the authoritative read's, so no absence sentence is unlocked by
  national rows; a failed national read is `national.complete === false`, never "none". Dashboard, property and
  index pages still read `projects()` only (not changed here).
- **A national row is a third-party listing, stamped on the row** (`provenance_kind`, `provenance_source`). Cards say
  "<Status> · third-party listing", credit the source and licence, say it is not an official application, approval
  or permit, and open the source's own page (`HS.tpl.isThirdPartyListing`, `thirdPartyListingNote`, `devCard`).
  A listing has no dossier on development.html.
- **`data/official-record-portals.json`**: official planning/permit systems per jurisdiction, with discovery,
  record and document coverage kept separate and every check dated. A missing open-data dataset is not a missing
  record system. First entry: Oakland's Accela portal (anonymous search verified; record detail is a postback, so
  no stable record links; no record matched to the Behring project). Nothing reads it at runtime yet.
- Audit: `scripts/audits/map-list-parity.sql`. Tests: `test/zip-development-map-parity.test.mjs`,
  `test/zip-development-list.browser.test.mjs`.
- **Follow-ups (2026-11-14, from an adversarial review):**
  - The ZIP page shows three cards; `HS.tpl.pickTopCards` gives the first listing a slot (a plain slice showed
    only official rows: Behring sat behind 205) and a line names the listings not shown, linking the full list.
  - A listing's link is the page its source CITES (`map1_dc_zip_members.source_url` = the observation's `cite`;
    Behring's Compute Atlas listing cites KQED), so the card says "Opens kqed.org, the page Compute Atlas cites".
  - The status keeps the map column and adds the source's own word when it differs
    ("Approved · listed as under construction").
  - Both reads start together. The property page, the homepage list and My Places read `zipDevelopment` too; the
    dashboard reads no per-ZIP project list.
  - Same building in both planes, measured: 20 of 2,049 listings sit within 150 m of an official record that names a
    data center. Both still list; linking them is a founder decision.
  - `supabase_read_only_user` may execute `map1_dc_zip_members` (`docs/map1-dc-zip-members-read-only-grant.sql`), so
    the audit runs through db-read.
  - ~~**Not done:** the pre-built `/community/<zip>/` text still omits listings.~~ **Done 2026-11-14:** the build
    prints a "Data-center listings" section from `public.zip_dc_listing` (`docs/zip-dc-listing.sql`,
    applied 2026-11-14): `map1_dc_zip_members`' own 'member' rows per registry ZIP, stored by
    `zip_dc_listing_refresh` (pg_cron `zip-dc-listing`, every 10 min, 1,500 ZIPs, oldest checked first;
    a failed read keeps the previous row and records `last_error`). The build (`gen_zip_pages.py`
    `fetch_dc_listings` / `attach_dc_listings` / `_dc_listing_items`) prints a ZIP's listings only when its row
    was checked within 48 h and not truncated; a missing table, stale or truncated row prints nothing, never an
    absence sentence. Up to 12 per ZIP (Proposed, Approved, Operating), the rest named with a map link. The
    section is `class="zsec zdcl"` with a lead paragraph, so the live proof never counts it as Alerts. Its words are
    lib/templates.js's, ported to Python and checked on the same rows by `test/zip-page-dc-listings.test.mjs`.
    SQL suite: `test/zip_dc_listing_pg` (`zip-dc-listing-suite.yml`).
  - **Alarm (2026-11-14):** `zip_dc_listings` in the hourly `pipeline_health_tick()`
    (`docs/zip-dc-listing-monitor.sql`, a splice) pages when a registry ZIP has no row, any row is over
    6 h old (the job runs every 10 min, a full cycle ~90 min, the build drops rows at 48 h), any row has
    `last_error`, or any row is truncated. Suite: `test/zip_dc_listing_monitor_pg` (in `zip-membership-suite.yml`).
  - ⚠️ After renaming a table in production, PostgREST may answer 404 until `notify pgrst, 'reload schema'`
    (seen 2026-11-14: the 14:46 build got 404 on the renamed table five minutes after the rename).

<!-- END chunk 1 of 1 of piece 101-the-zip-development-lists-hold-what-map-1-draws-official-por | last chunk of this piece -->
