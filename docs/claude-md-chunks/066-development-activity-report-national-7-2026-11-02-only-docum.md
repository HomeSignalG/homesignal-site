<!-- CLAUDE.md lines 5941-5993 | piece 066-development-activity-report-national-7-2026-11-02-only-docum | chunk 1 of 1 -->
## DEVELOPMENT ACTIVITY REPORT, national-7 (2026-11-02): ONLY DOCUMENTED NEIGHBORHOOD-FACING CHANGES ARE LISTED

Founder brief "Universal Development Activity Report corrections". Jody is not a permit inventory. Record: `docs/report-quality-national7-2026-11-02.md`.
Tests: `test/report-quality-national7.test.mjs` on `test/fixtures/report-quality/seattle-3101-western-2026-11-02.json` (a read-only production capture).
- **`relevance()` in `_shared/national-report.ts` judges every record BEFORE anything is built** (sections, counts, map, history, the Watch, which reads
  `assemble().intelligence.projects`). Included records carry `relevance.basis` (new construction, demolition, site work, change of use, land use,
  addition, substantial or building-wide exterior work, street access, public facility, nightlife use, temporary event, or a Type that is itself the use).
  Routine work and records whose words establish nothing are left out and kept in `relevance_review` (no customer surface reads it). A bare "remodel",
  "repair" or "alteration" decides nothing on its own; significance outranks routine words.
- **Residential records consume `lib/residential-qualify.js`** through `_shared/residential-qualify.generated.js` (`node scripts/gen-residential-qualify-module.mjs`;
  the test fails when the copy differs). Do not restate residential rules in the report.
- **The Minor Building Work section is gone**; the view also hides an older saved report's `minor_work` records.
- **Stage wording:** "Permit issued" or "Under construction" from the agency's own word (never both on one record), "Approved" (not a construction
  permit), "Completed (agency record)" (not occupied/open). A stage the agency did not publish (a connector `status_const`) gives no stage unless the agency
  published an issue date; a temporary event gives no stage. The national lifecycle engine is unchanged.
- **Quality-of-life notes are per record** (`recordNote` keyed on `relevance.basis`); heavy-facility sentences stay.
  ⚖️ **Founder (2026-11-02): a note may never name fewer impacts than the Type sentence it replaced.** So `qolImpact` puts the record line first and
  the Type's own sentence (`QOL_BY_TYPE`, unchanged from national-6) after it. A report saved before national-7 (no basis) reads the scope-only
  sentence; the founder accepted that ("this is fine"). Pinned by national7 E2.
- **Temporary activity is judged on its documented window** (`temporaryTiming`): earliest to latest date in the record's fields or text, set-up and removal
  included. Upcoming and under way are listed; ended is left out unless a separate continuing scope qualifies; `temporary_timing_not_stated` when the
  full record has no dates; `temporary_timing_not_captured` when ingestion cut the text and stored no description. Bumbershoot 2026 is the last kind:
  its official record says removal by 9/8, the stored title is cut before that. The fix is connectors emitting the full description as `scope_text`.
- **Occupancy (#2526) runs after relevance**: an occupancy approval for routine work is not listed; TCO / Temporary C of O keep "Temporary".
- **Sources that publish a work description in a column the title never read now carry it as `scope_text`** (2026-11-02, `sources/scope-text.ts`,
  one helper used by all five connectors; `column_map.scope_text` on Brunswick, Durham, Cleveland, Sioux Falls, San Jose, Arlington TX, both Seattle
  permit datasets and the WA SEPA register). Cut at a word at 300 characters; emails and "User: …" account names removed; never a comments, notes,
  conditions or party column (test 3c). The ledger ignores `scope_text`, so no change events. Takes effect per ZIP on its next rolling refresh.
- ⚠️ **Measured on a 5,000-record national sample: 34% included, 23% routine, 43% relevance not established**, mostly families that publish no work
  description (Brunswick NC, Sioux Falls, San Jose, Loudoun ...). Areas served only by those sources get thin reports until ingest adds a description column.
- ⚖️ **The overview puts the largest new buildings first (founder 2026-11-02, "rank biggest impact developments first", "yes build nationally").** The engine
  reads each record's documented scale (`documentedScale`: units, stories, square feet, from the record's own words; never estimated, never from an existing
  building, never an address like "28467 Unit 1517") into `relevance.scale`. The view gives up to 4 of the 6 lines to new buildings largest first (units, then
  stories, then floor area; no stated size goes last), then changes of use that state units; the last lines stay one per kind. Test: `test/report-overview-scale.test.mjs`.
- ⚖️ **PARTNER-SAMPLE REVIEW, 2026-11-03 (founder, on the site-generated 3101 Western Ave PDF): applied in the shared code, `relevance-3`.**
  - Impact notes are the record's own scope only; the Type sentence (`QOL_BY_TYPE`) is no longer appended (supersedes the 2026-11-02 rule). A completed
    record says the work is recorded as completed, never "while the work is under way".
  - A temporary structure/market/booth/kiosk/canopy/exhibit/platform/seating/inflated structure is temporary activity (`TEMPORARY_INSTALLATION_RE`), never
    new construction; temporary activity keeps its agency stage (duration and stage are separate). The overview gives its documented window, the agency
    status and "Not confirmed: whether or when the installation or activity takes place".
  - A change of use that also builds a new building ("Construct new mixed-use building") is `new_construction` with its use and scale.
  - Change History prints Jody's stage in the report's words (Operating → "Completed (agency record)"); the ledger keeps the internal values. The legend and
    Stage chips split "Permit issued" and "Under construction"; a "Stage not stated" chip makes the chips add up. The printed PDF shows no filter chips.
  - The overview lists each street address once and its note states the selection method. Titles use the agency's full description when the feed cut the
    name or the name is only the address (SEPA). `@page` defines its own header; the subject loses a trailing comma; one read date is "on <date>".
  - Not changed: Jody Type labels (one classifier, `lib/project-type.js`, shared with Map 1) and the workspace name in the header (the account's own).
  - Tests: `test/report-partner-review.test.mjs`, `test/temporary-installation.test.mjs`.
- ⚖️ **Decided 2026-11-02 (founder "agree do all"): a fourth outcome, `NO_SIGNIFICANT_CHANGES`, "No significant nearby changes found"** (`activity-outcome-2`).
  An empty report whose records were all read and left out by the relevance rule says what Jody checked ("Jody checked N official records within R of
  this property. All of them describe routine work, such as interior remodels, repairs and office fit-outs. None documents a change the neighborhood would
  notice."), counted by kind from `activity.records_judged`. Nothing judged stays "No data ingested". **It never uses a free report** (`credit-rule-2`):
  these reports were "No data ingested" before, so charging did not change; making it charged is a separate founder call. Tests: national-report 10a2/11d2, the report view's tests 5l2-5l5, national7 R3.

<!-- END chunk 1 of 1 of piece 066-development-activity-report-national-7-2026-11-02-only-docum | last chunk of this piece -->
