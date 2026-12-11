<!-- CLAUDE.md lines 248-284 | piece 006-index-all-policy-founder-ruling-2026-10-26-supersedes-rule-f | chunk 1 of 1 -->
## INDEX-ALL POLICY ⚖️ FOUNDER RULING (2026-10-26) — SUPERSEDES RULE F / RULE D ROBOTS GATING

**Every public page on JODY TRACKS is allowed to be indexed. No automated quality-based indexing exclusions.**
- `gen_zip_pages.py` emits `index, follow` for every `/community/<zip>/`, `/map/<zip>/` and `/community/<zip>/projects/` document, every one
  self-canonical, and lists every ZIP page, map page and project-list page in a family sitemap (`zip`, `map`, `project-list` are new families,
  declared in `robots.txt`). The flat master `sitemap.xml` has a hard cap check at the 50,000-URL limit.
- Rule F / Rule D, the focus-sitemap eligibility filter and the thresholds are no longer read for robots or sitemap membership. Quality scoring may
  exist internally but must never gate indexing. `app_community_meta.indexable` still exists in the DB but is unread for SEO.
- Runtime JS (`homesignalmap.html setIndexable`, `shell.js renderZipCoverage`) no longer lowers robots on a `/map/<zip>/` document.
- `noindex` remains ONLY on non-public pages (app, auth, admin, redirect aliases, `/404.html`), listed in `scripts/audit_index_all.py` NON_PUBLIC.
  **Do not add a noindex rule or an exclusion criterion without explicit founder approval.**
- Gate: `scripts/audit_index_all.py` runs in `pages.yml` against `_site` (public noindex, robots block, non-self canonical, missing from sitemap).

### DEVELOPMENT MAP INDEXING PILOT (2026-11-11) — DEPLOYED 2026-11-11 19:29:35 UTC (f65a0f7, #2808)
Baseline (deploy, IndexNow receipt, the 200 URLs with their lastmods, what a Bing result can and cannot show):
`docs/seo/map-indexing-pilot/baseline-2026-11-11.md`. The controls were not submitted; IndexNow HTTP 200 is receipt, not indexing.
Every `/map/<zip>/` document kept its whole page inside an inert `<template>` (6 visible words in the first HTML), and
`page_semantics.projection` drops `<template>`, so a map's records never moved its fingerprint, `lastmod` or IndexNow.
`scripts/map_zip_summary.py` writes `#hs-map-zip-summary` OUTSIDE the template from the Rule D plane count and the ZIP's
project pages (links to `/project/…/`, `/community/<zip>/`, `/community/<zip>/projects/`); the runtime moves it under the
map; treated project-list pages link back to the map. Who gets it: `data/seo-map-pilot.json` (`pilot` = 100 treatment
ZIPs; `all` = nationwide rollout, not enabled; `off` = rollback; unreadable = off). Controls are byte-identical to a
pilot-off build. Selection, audit, deployment, rollback and monitoring: `docs/seo/map-indexing-pilot/README.md`.
Tests: `test/map-zip-summary.test.mjs`, `test/map-zip-summary.browser.test.mjs`. ⛔ Do not request indexing for either arm.

### GOOGLE SEARCH CONSOLE: GIVE THE FOUNDER FULL https://jodytracks.com URLS (founder, 2026-10-29)
**The founder's Search Console box does not accept a bare path.** Every sitemap or page address given to the founder for
Search Console is the full URL on the live host, one per copy block, e.g. `https://jodytracks.com/sitemaps/map.xml`. Never
`sitemaps/map.xml`, and never `homesignal.net` (it only redirects; `robots.txt` names it in the repo, but the deploy rewrites it).
- Sitemaps the build writes: `https://jodytracks.com/sitemap.xml` and `https://jodytracks.com/sitemaps/<family>.xml` for
  zip, zip-alerts, zip-development, city, project, guide, map, project-list, plus the focus files pierce-county-wa and
  washington-state.
- Measured 2026-10-29 from the founder's screenshot: only `sitemap.xml` (last read Oct 20, 29,551 pages, before `/map/<zip>/`
  pages were listed), pierce-county-wa and washington-state were submitted. `map.xml` and `project-list.xml` were not, so Google
  had not been given the map pages in any sitemap it had read.
  Test: `test/index-all-audit.test.mjs`. The older sections below that describe Rule F/D robots gating are the dated record.

<!-- END chunk 1 of 1 of piece 006-index-all-policy-founder-ruling-2026-10-26-supersedes-rule-f | last chunk of this piece -->
