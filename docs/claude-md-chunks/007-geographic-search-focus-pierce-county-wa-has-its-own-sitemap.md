<!-- CLAUDE.md lines 285-306 | piece 007-geographic-search-focus-pierce-county-wa-has-its-own-sitemap | chunk 1 of 1 -->
## GEOGRAPHIC SEARCH FOCUS: PIERCE COUNTY, WA HAS ITS OWN SITEMAP (founder, 2026-10-23)

Pierce County WA (65 ZIP pages) is the first geographic marketing focus. National SEO is unchanged: `sitemap.xml`, the six family
sitemaps, every page's robots directive and Rule F / Rule D are exactly as before.

- **`/sitemaps/pierce-county-wa.xml`** (public host `https://jodytracks.com`) is a SUBSET view of `sitemap.xml`, written by
  `gen_zip_pages.py::write_focus_sitemaps` from `data/seo-focus-areas.json`. Members are derived at build time from each page record's
  `state` + `county`; a member is listed only if it is in the same `indexable` set (Rule F OR Rule D) that `sitemap.xml` advertises, so it
  can never disagree with the national sitemap. It is outside `SITEMAP_FAMILIES` on purpose (it overlaps the ZIP families).
- **`lastmod`** is the page-semantics lastmod only (`page_semantics.finalize`), omitted when unknown. **No `changefreq` and no `priority`**
  (`_url_el(bare=True)`; the national sitemaps still carry theirs, deliberately untouched).
- **Deploy gate** (`pages.yml`): the file equals its eligible ZIPs, is a subset of `sitemap.xml` and of the indexable set, every listed page
  is `index, follow` and self-canonical, member count equals `expected_zips` (65, a tripwire pinned to the committed seed by
  `test/focus-sitemap.test.mjs`). `robots.txt` lists it beside the national sitemap.
- **`/sitemaps/washington-state.xml`** (founder, 2026-10-23) is the same mechanism with no `county`: every WA ZIP page is a member (362 in the registry on 2026-10-23, Supabase), and only index-eligible ones are listed. It does not force any page to be indexed; Rule F / Rule D still decide that, and the build report names each excluded page.
- **A new focus area is one JSON entry**, not code. Do not list ZIPs by hand.
- **Live proof:** `verify-focus-area-live.yml` (dispatch, read-only, runner egress) prints per-ZIP HTTP status, redirect, canonical, robots
  meta + X-Robots-Tag, sitemap membership and inbound internal links. Run it after a deploy, then submit the sitemap in Search Console.
- **Measured 2026-10-23 (Supabase, control 12,722 registry ZIPs):** 65 Pierce ZIP communities, all 65 in `canonical_zip_registry`, 64 with
  `app_community_meta.indexable = true`, 98397 Longmire false. ⚠️ That flag is the Map 1 gate, NOT the page's robots decision (Rule F or D, built
  at deploy), so eligibility for the sitemap comes from the build, never from this flag.

<!-- END chunk 1 of 1 of piece 007-geographic-search-focus-pierce-county-wa-has-its-own-sitemap | last chunk of this piece -->
