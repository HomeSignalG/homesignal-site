<!-- CLAUDE.md lines 6248-6293 | piece 071-impact-stories-tab-17-2026-10-25-built-from-the-founder-s-v2 | chunk 2 of 2 -->
    - ⚠️ In that query, name every `jsonb_array_elements` output column (`e1(v)`, `e2(v)`). With two laterals each
      aliased `sh`, the second lookup's unqualified `sh` resolved to the FIRST lateral's column, so it compared a shot
      with itself.
    - When one photo is used for two subjects (choices or planned shots), the bar names the photo and both subjects.
      The engine half (homesignal-ingest #981) keeps such a photo for both subjects; before it, the second choice
      replaced the first and Stratos's Prepare stopped on "no licensed photo yet" for the Great Salt Lake.
  - **A set of photos per subject, approve per act (founder, 2026-10-30: "i should be able to click on a bunch of photos
    i approve and you can select the best fits. then approve under each act").**
    - **Photos:** "Add to your photos" adds a photo to its subject's set; it no longer replaces the one before.
      `impact_story_asset_choices.action` is `add` or `remove`; a photo is in the set while its newest row is `add`
      (`_hs_is_choices`). `hs_impact_story_unchoose_asset` takes one out. "Your photos" lists the whole set, each with
      Remove. The engine already picks the best fit per shot from a subject's photos.
      - Measured offline on Stratos: 1 photo per subject → 50% real imagery, 5 distinct photos; 2 per subject → 81%, 10.
    - **Upgrade:** the first apply adds the column and a `remove` row (actor `system:photo-set-migration`) for every
      photo the old newest-per-subject rule had replaced. Nothing a founder replaced comes back, and each story's set
      equals what it showed before. One photo per subject gives the same choice key, so current previews stay current.
    - **Approval:** each act (Short beat, thumbnail) has "Approve this act" (`vapprovegroup`). It approves every shot in
      that part in ONE call, `hs_impact_story_shots_approve` (2026-11-01): every shot is saved through
      `hs_impact_story_shot_decide` in one transaction, or none is, leaving any shot already rejected or asked a new photo for.
      Approving the last part calls `hs_impact_story_visuals_approve`, which still re-checks everything on the server.
      The per-shot Approve button is gone (Reject and Need new photo stay); "Approve everything at once" remains in the
      status bar.
    - Tests: pg 12V32-12V34 and the upgrade check in `run.sh`; `test/impact-stories.browser.test.mjs`.
    - **A bar pinned to the bottom of Visuals says what is happening and what to click next (2026-11-01, founder: "there
      need to be something that tells me something is processing or what to do next").** `visDock` (`#is-vdock`, sticky):
      pictures approved of all, parts approved, the next part by name with a "Go to" button, "Approve the visuals" when every
      part is done, "Render the videos" once approved, and a spinner with what is saving or how long previews take. While an act
      saves, its button reads "Saving…" and is disabled (`setBusy`). After an act is approved, the page moves to the next part
      still waiting. Measured on Stratos before this: the founder approved Acts 1-3 (9 of 33 pictures) and read it as everything.
    - **Rejecting asks in the page, never in a browser pop-up (2026-11-01).** Reject under a shot, and "Reject every photo
      in this act", open a note box in place (`S.vask`, `askBox`) with Reject and Cancel; nothing is saved until Reject is
      pressed. A shot with no photo needs a note, and the box says so. "Reject every photo in this act" saves through
      `hs_impact_story_photos_reject` in one transaction. Both new functions fall back to the one-at-a-time calls if the
      database does not have them yet (PostgREST `PGRST202`). Other steps still use the browser's dialogs. pg 12V35a-e.
  - ⚖️ **THE CODE FINDS THE PHOTOS (founder, 2026-11-04: "i never upload. the code is responsible for finding pics").**
    A visuals job whose manifest carries `auto_choices` (photos the engine found and used for an essential subject with none,
    homesignal-ingest `job.py::_prepare_with_found_photos`) has them recorded by `hs_impact_story_job_complete` as the story's
    photos (actor `system:auto-photo`; only complete licensed entries, never a rejected or already-chosen photo). When the
    founder changed nothing while the job ran, the manifest's `choices_key` is the key WITH them, so the previews read current.
    A stop for a missing photo now means the search found nothing usable: the page says so and asks for no upload. pg 12V36.
    **Apply order: this SQL before the ingest engine merges.**
  - **Not built yet** (P2 follow-ups): crop.
  - Hot Topics' "Create video" now says to approve the visuals first.
  - **Apply order:** merge the ingest engine, then apply this SQL, then deploy the page.
  - pg checks 12V1-12V16 plus 12r4b, 8 mutations caught.

<!-- END chunk 2 of 2 of piece 071-impact-stories-tab-17-2026-10-25-built-from-the-founder-s-v2 | last chunk of this piece -->
