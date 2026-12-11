<!-- CLAUDE.md lines 6704-6738 | piece 090-tab-16-note-box-here-s-what-i-ll-change-before-anything-is-b | chunk 1 of 1 -->
## TAB 16 NOTE BOX: "HERE'S WHAT I'LL CHANGE" BEFORE ANYTHING IS BUILT (2026-10-30, YouTube plan step 6)

**Preview changes** (`lib/acq-youtube-videos.js`) calls `hs_youtube_video_plan_start`. The SQL of record is
`docs/youtube-video-revision-plans.sql`.
- It stores a `planning` row and dispatches homesignal-ingest `video-revise.yml` with `mode=plan`. Claude reads the note there,
  with no database key, and the worker stores the plan with `hs_youtube_revision_plan_ready`, which only the service role may
  call. **Reading a note changes no decision**: an approved file stays approved.
- The tile shows each part of the note and what it becomes, what will not be done, and **Confirm and build**.
  `hs_youtube_video_plan_confirm(plan, md5)` accepts only the md5 of the stored plan the page showed. It then records the note
  as the rejection, creates one revision carrying the plan (`youtube_video_revisions.confirmed_plan`), and dispatches the build.
  `_hs_yv_dispatch` sends that plan on every dispatch, so a retry builds the same plan.
- A plan made on an older file version comes back `stale` and builds nothing. One plan can be open per file. A reader that has
  not answered after 30 minutes is marked failed when the next plan starts.
- The plans list is an optional call: until the SQL is applied, the note box starts a revision directly, as before.
- **Apply order:** homesignal-ingest #973 (the new workflow inputs) first, then the SQL, then the page.
- Tests: `test/youtube_video_revision_plans_pg` (CI `youtube-video-revision-plans-suite.yml`), `test/youtube-video-plans.test.mjs`,
  `test/youtube-video-plans.browser.test.mjs`.
- **Step 7, one fix for every video that says the word** (`docs/youtube-video-revision-plans-also.sql`, applied after the
  step-6 file). Plan start records the other video files' current version and settings on the plan row (`others`); the
  worker plans the same PRONUNCIATION steps for each file that says the word (`plan.also`, homesignal-ingest
  `note_plan.also_plans`). The plan shows "Also fix this in:" with those files ticked; `hs_youtube_video_plan_confirm(plan,
  md5, also)` creates one revision per ticked file, rejected with the same note and built from its own plan and version
  (a ticked file with a newer version makes the plan stale; one being rebuilt refuses). Only pronunciation is shared.
  ⚠️ Replaying the step-6 file after this one brings back the two-argument confirm and the old plan start; re-apply this
  file after it.
- **Step 8, Full rebuild, and fixes built with the code that made the video** (`docs/youtube-video-rebuild.sql`, applied
  after the step-7 file). **Full rebuild** (`hs_youtube_video_rebuild`) makes a file again from the current script with
  its current version's settings, so a script correction (a legal name in project.json) reaches the video and every
  accepted fix is kept; fixes the new script has no place for are listed as "Fixes that no longer apply". It needs no
  note, rejects nothing, and cancels a plan waiting for Confirm on that file. `_hs_yv_dispatch` now sends `mode`
  (`rebuild` when the revision's plan says so) and `code`: the commit recorded on the version being fixed
  (`meta.code_commit`), `run:<id>` of a first version's build run (from `meta.master.url`), or empty. Engine:
  homesignal-ingest #977, which must be on main before this SQL is applied (an undeclared dispatch input is refused).
  ⚠️ Replaying `youtube-video-revision-plans.sql` after this file is refused by its own guard; re-apply this one after it.

<!-- END chunk 1 of 1 of piece 090-tab-16-note-box-here-s-what-i-ll-change-before-anything-is-b | last chunk of this piece -->
