<!-- CLAUDE.md lines 6071-6122 | piece 070-development-dossiers-official-records-and-new-entities-are-p | chunk 1 of 1 -->
## DEVELOPMENT DOSSIERS: OFFICIAL RECORDS AND NEW ENTITIES ARE PROPOSED DAILY (2026-10-30)

Founder: *"the code needs to account for integrating new entities that pop up"* and *"build ingest of all
official records so you do not miss things like change and amendments"*. SQL of record
`docs/development-official-records.sql` (after `docs/development-dossier.sql`); fetcher homesignal-ingest
`scripts/ingest_official_records.py` (`ingest-official-records.yml`, daily 12:23 UTC).
- **`official_record` / `_observation` (append-only) / `_party`**: the records a dossier's links point at (today
  the Utah change record and the base water right's document folder), every changed reading, and the
  ORGANIZATIONS each names with the record's words. People, family trusts and owner addresses are never stored
  (`development_entity_is_organization`, checked by the write function and the table).
- **`official_records_ingest(payload)`** is the one write path (service_role). Something that leaves the source is
  marked removed, never deleted.
- **`development_propose_from_records(job)`** proposes CANDIDATE links only: parties of linked change records,
  anchor-parcel owners, verified governing bodies, action documents in a linked right's folder (a year before the
  filing onward, or new since first read; never protests, letters of concern or correspondence), and new filings by
  an entity the project already links. Anything linked in any state, rejected included, is skipped. Names match
  through `development_entity_keys` ("Inc." = "Incorporated", "(MIDA)" = "MIDA"). Review on tab 18.
- Tests: `test/development_official_records_pg` (`development-official-records-suite.yml`; 21 checks, 12 mutations).
- **An open protest window gets the agency's own form on the dossier page (founder, 2026-11-01).**
  `development_water_protest(ref)` (official-records SQL; a do-nothing stand-in in the dossier SQL until that file is applied)
  reads the change record's `protest_end`, and the snapshot carries it as `facts.protest` on each water filing. Which agency
  form and guide is named per source in that function (Utah: Division of Water Rights "Protest of Application", $15 fee);
  the renderer names no agency. The page shows the box in its header while `protest_end` >= the build day, and drops it the
  day after. Tests: `test/development-pages.test.mjs` 3c, suite checks 20-23.
- **SEO/editorial review (founder, 2026-11-06), all in `development_pages.py`, one code path for every dossier:**
  - **A summary under the H1** (`_derived_summary`), assembled only from reviewed links: the Type and lifecycle from the
    defining record, the master developer and governing body, each water filing with its stated status ("That status is for
    the water-rights application, not for the development as a whole"), and the associated-parcel count. Every sentence
    carries its source. A reviewer `summary` statement replaces it.
  - **No contradictory gaps:** an open protest window is listed under What's next (`_protest_deadlines`), and the gap list is
    one line per gap, only for "What changed" and "What's next" (and a missing summary).
  - **Title** `page_title` (#2644, 64 characters at most, no Type word): "<name>, <County>, <State name> | HomeSignal",
    else the two-letter state, else the name alone. With no reviewer summary, the description lists what the page holds.
  - **Source citations have no `nofollow`** (`_src`); the Follow and protest-form actions keep it.
  - **Timeline is events:** a water filing and the same-day documents naming its number are one event with each document
    as a source; news is labelled "Reported" / "News report".
  - Entities are grouped; "Map & land" is "Associated land and parcel maps"; the footer gives the record dates and links to
    how-it-works and contact.
  - **Bluesky updates:** only reviewer-linked posts (`bluesky_post` links), newest five, text without links or hashtags,
    "View post on Bluesky", plus `facts.source_url` when present. Never timeline events.
  - Tests: `test/development-pages.test.mjs` 3e.
- **Sections are expandable tiles (2026-11-06, founder).** Under the page header every section is a closed `<details>`
  tile (`development_pages._tile`): icon, heading, a one-line description with counts from the page's own lists, a chevron.
  Order: Project overview, What changed, What's Next, Community impacts (only when an `impact` statement exists), Project
  Timeline, Organizations & People, Official Records (documents plus the related record pages, `#records`), Land & Maps,
  HomeSignal Coverage. Empty tiles are not drawn; gaps are still listed once in `#not-yet`. The name, place, Type,
  lifecycle, summary, Follow and an open protest window stay in the page header, never in a tile. The sticky jump list is
  gone. Each section id sits on the tile BODY (inside `<details>`), so a link to `#timeline` etc. opens the tile through
  the browser's own fragment reveal (checked in Chromium); no script. `.tiles` is `minmax(0,1fr)` or the video reel's
  max-content width widens the page on phones. Tests: `test/development-pages.test.mjs` 3f,
  `test/development-pages-tiles.browser.test.mjs` (fixture shared via `test/lib/development-pages-fixture.mjs`).

<!-- END chunk 1 of 1 of piece 070-development-dossiers-official-records-and-new-entities-are-p | last chunk of this piece -->
