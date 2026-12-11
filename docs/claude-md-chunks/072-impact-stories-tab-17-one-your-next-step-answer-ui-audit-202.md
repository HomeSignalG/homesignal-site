<!-- CLAUDE.md lines 6294-6322 | piece 072-impact-stories-tab-17-one-your-next-step-answer-ui-audit-202 | chunk 1 of 1 -->
## IMPACT STORIES, TAB 17: ONE "YOUR NEXT STEP" ANSWER (UI audit, 2026-11-03; founder: "I have no idea what is needed from me")

- **Videos are current only when made from the approved script AND the approved picture set** (`_hs_is_media`: the render
  job's `input.visual_manifest.hash` must equal the approved set's hash; `stale_reason` = `narrative` | `pictures`). Before
  this, Stratos (rendered Oct 29, pictures approved Nov 2) told the founder to review three failed, out-of-date videos.
- **Videos rendered by a job that started before 2026-10-30 17:31:56Z carry the old background hum** (homesignal-ingest
  #980 removed it then). `_hs_is_media` flags them (`hum`); Media Review says so and makes Render the main button.
- **`_hs_is_status.owner`** = `you` | `working` | `done` | `archived`. The workspace shows ONE box (`nextBox`): "Your next
  step" with one button, "Working on it" (nothing needed), "Something went wrong" with Retry, or "Done". A finished job is
  not shown. The header has no second next-step button. The library groups cards by owner, above Hot Topics, one label each.
- Media Review: one plain sentence, Watch, Approve / Request a fix (a greyed Approve says why); sizes, checks and stills
  fold under Details; out-of-date videos fold under "The old videos". Media Review is red only when the founder has
  something to fix there. Source chips show the record's first words, not ids.
- Tests: `test/impact_stories_pg` 12e2, 12i2-12i4; `test/impact-stories.browser.test.mjs` (the Stratos case; 11 checks fail on
  the pre-audit page).
- **The Media review step follows what the founder already did (founder, 2026-11-07: "the update in needs you needs to be
  automatic once i review and complete an action").** `_hs_is_status` no longer says "Review each video and the thumbnail"
  whatever was decided. In order: auto-fix running (working) · a fix plan waiting for Confirm (you) · Claude writing the plan
  or making the fixes (working) · a stalled or needs_you batch · fix requests saved but not sent · the files not yet reviewed
  by name · blocked videos with no request. The library re-reads the list every 8 s while any story is "Working on it" and
  redraws only the cards (`scheduleLibraryPoll`). Tests: pg 12i, 12k3, 12f3b, 12P5b, 12f6d;
  `test/impact-stories-library-refresh.browser.test.mjs`.
- **A render refused because the approved pictures changed (2026-11-07).** The engine raises `VisualsChanged` when the
  approved pictures no longer hash the same (e.g. code merged after the approval) and fails the job with
  `{code: visuals_changed}` (homesignal-ingest #1043). `_hs_is_visuals_changed` reads that code, or, for renders failed
  before it, the engine's own two sentences. With it the visuals read `stale` ("The video code changed…"), Retry and Render
  are refused, the next step is Prepare the visuals, and `_hs_is_status.job.visuals_changed` lets the page drop Retry
  (#2655/#2657 built that box). pg 12z1-12z3.

<!-- END chunk 1 of 1 of piece 072-impact-stories-tab-17-one-your-next-step-answer-ui-audit-202 | last chunk of this piece -->
