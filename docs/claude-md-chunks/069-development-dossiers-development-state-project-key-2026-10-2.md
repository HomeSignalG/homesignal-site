<!-- CLAUDE.md lines 6030-6070 | piece 069-development-dossiers-development-state-project-key-2026-10-2 | chunk 1 of 1 -->
## DEVELOPMENT DOSSIERS: /development/<state>/<project_key>/ (2026-10-29) — BUILT, SQL NOT APPLIED

One page per real-world development, built from REVIEWED links to objects HomeSignal already stores. Design:
`docs/development-dossier-design-2026-10-29.md`; SQL of record `docs/development-dossier.sql` (NOT APPLIED; needs
`docs/resolved-projects-display-name.sql` first); renderer `scripts/development_pages.py`; publisher homesignal-ingest
`scripts/publish_development_dossiers.mjs` (dispatch-only).
- **Only a reviewer publishes.** `development_project_link` and `_statement` are append-only. A job can only propose a
  candidate. Every decided row must name a current `development_reviewer` with that scope (trigger). Only grades a/b are
  approvable, and a link naming a private person never is. At most one current defining record. The role must fit the
  object kind.
- **Nothing is re-decided.** Facts are joined from the owning tables in `development_dossier_snapshot()`, and the Type
  and lifecycle come from `lib/project-type.js` on the defining record (`scripts/dossier-type.mjs`). A project needs no
  `app_projects` row (a DC entity can be the defining record).
- **One name.** A project that links a land assembly takes `resolved_projects.display_name`, and a second name is
  refused. A descriptive name (basis `descriptive`) says so on the page.
- **The header and footer are the site's own (founder, 2026-11-01).** `development_pages.py::site_chrome` reads them from
  `partials/shell.html` and their rules from `app.css` / `layout.css` at build time, so they cannot drift. The phone Menu opens with a
  checkbox. Test 3d in `test/development-pages.test.mjs`.
- **Share, Sign in and the account avatar are back in the header (founder, 2026-11-06: "where is share button and login").** The page
  does not load `shell.js`; its scripts are `lib/share-modal.js` and `lib/dossier-header.js` (CSP `script-src 'self'`, no inline
  code). A session stored in this browser shows the initials avatar (to My Places), else Sign in is a plain link to
  `/?signin=1&return=<page>` (works without the script). Test `test/dossier-header.browser.test.mjs`.
  - ⛔ **Share opens the SITE's Share box, never a page-specific one (founder, 2026-11-06: "this is share button on website how
    can you make such a mistake").** The first version opened the device share sheet. Now the build copies `#shareModal` from
    `partials/shell.html` (inline handlers removed) and its rules from `app.css`, and the 12 targets come from
    `lib/share-modal.js`, which `shell.js` also loads (on demand) for every app page. Do not add a share list anywhere else.
    Tests: `test/dossier-header.browser.test.mjs`, `test/alerts-save-topics.browser.test.mjs` §4.
- **No other script.** Follow opens `follow-development.html` (noindex), which uses `HS.toggleFollow`
  (`app_follows` target_type `development`). Development follows are not yet listed in My Places.
- `pages.yml` fetches `email-assets/seo/development-dossiers.json`; a missing object (Storage 400 `not_found`) means
  none yet, and any other failure stops the build. Family sitemap `development`.
- Tests: `test/development_dossier_pg` (`development-dossier-suite.yml`; 41 checks, 11 mutations),
  `test/development-pages.test.mjs`.
- **Map 1's land card links to the land's published page (2026-10-30).** The build writes
  `development/land-index.json` (`development_pages.land_index`: land ref → {path, name}, from the
  approved land links in the published snapshot; a land linked from two pages is left out; no file
  when nothing is published). `homesignalmap.html` reads it once per ZIP load (`devPageFor`); a
  failed read, a bad path or no name means no link. Tests: `test/map1-land-card-from-data.test.mjs` d1-d12.
  Map 1 already drew the Stratos parcels (82, ZIPs 84336 and 84307) before this; the Compute Atlas point
  for the same project is 45 miles from them, which is why it is not pinned.

<!-- END chunk 1 of 1 of piece 069-development-dossiers-development-state-project-key-2026-10-2 | last chunk of this piece -->
