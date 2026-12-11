<!-- CLAUDE.md lines 6123-6293 -->
## IMPACT STORIES, TAB 17 (2026-10-25): built from the founder's v2.4 handoff

A separate emotion-led story workflow: Library -> Intake -> Story Outline -> Script & Shorts -> Media -> Distribution ->
Results.
- ⚖️ **ONE INTEGRATED NARRATIVE (founder, 2026-10-26).** Fear, Anger and Motivation are not competing choices. Step 2,
  Story Outline, always shows all three sections (FEAR: what could affect residents? ANGER: what deserves scrutiny?
  MOTIVATION: what can residents do?), each with its beat, supporting records, counterevidence, unknowns, evidence
  status (Supported / Needs qualification / Omitted) and proposed narration, plus the eight-act integrated outline with
  running times. ONE approval, `narrative`, covers the arc, outline, main script, QOL, both Shorts and packaging
  (founder: "single integrative narrative"). `hs_impact_story_angle` is retired (raises a readable message);
  per-section notes go through `hs_impact_story_section_revision` as story events, and a Claude Code session rewrites
  the draft from them. Old per-part approval rows stay as history and can no longer be decided.
- Page `lib/acq-impact-stories.js`; SQL of record `docs/impact-stories.sql`; engine homesignal-ingest `impact/` +
`impact-story-job.yml`. Tabs 11 and 16 are untouched; the catalog only READS `youtube_video_reviews` slug/title.
- Every slow action returns a job receipt (`impact_story_jobs`, one active per story, idempotency key = story|kind|version|
  scope|pack). Versions are immutable rows; saves use an expected-version lock.
- The one approval is effective only while the narrative's md5 is unchanged, the engine passed it on the current version
  against the current pack, and the pack is <= 30 days old. Any edit inside the narrative needs approving again.
- ✅ **RENDERING AND MEDIA REVIEW ARE BUILT (2026-10-26, handoff v2.4 M3).**
  - **Render.** `hs_impact_story_render` dispatches one job of kind `render`, keyed by story, version,
    narrative hash and renderer version, so a double click never renders twice. It needs the narrative approved.
    The engine is homesignal-ingest `impact/render/` and `impact-story-render.yml`.
  - **Storage.** Files land in the PRIVATE bucket `impact-media`. The only read policy is admin-only, and the
    page downloads each file as a blob (the CSP allows only `blob:` media).
  - **Records.** `job_complete` records one `impact_story_assets` row per file (main, short_a, short_b,
    thumbnail), each with its checks, QC stills and shot list. The main video and the thumbnail are required.
  - **Review.** Media Review approves or requests a fix (note plus m:ss) per file, through
    `hs_impact_story_media_decide`. Decisions are append-only.
  - **Staleness.** A file made from a different narrative hash than the current approval is stale and cannot be
    approved.
  - ⛔ **Destination approval, publishing and metrics are NOT built.** There is no publish button. Export lists
    the approved files for a manual upload.
- Apply order (render):
  1. Merge the ingest render engine first, because the Render button dispatches `impact-story-render.yml` from `main`.
  2. Apply `docs/impact-stories.sql` (bucket, tables, functions).
  3. Deploy the page.
- ⚖️ **V3, THE EMOTIONAL DISCOVERY ENGINE (2026-10-27, `impact-story/3`; engine homesignal-ingest `impact/storycraft.py`).**
  Story Outline shows, for a V3 draft: what residents could lose (findings by area, each with its strength of evidence),
  the conflict, the protections, whether residents can still take part, the three concepts (concern, accountability,
  empowerment) with their scores and arcs A-F, the selected one, and the quality gate. "Lead with this concept instead"
  records a `concepts` revision note (no paid API; a Claude Code session rewrites the draft). Script & Shorts gains a
  "Visual plan & assets" tab: every shot's picture, its feeling, camera and source, each photo's license and credit
  (from the engine's check report), missing pictures flagged, and the Shorts timing. `_hs_is_artifact` adds discovery,
  concepts and selection to the one approval ONLY when present, so a v2 body hashes as before (pg checks 13a-13d). Render
  key is `impact-render-2`. Apply order: this SQL first (backward compatible), then the page, then the ingest engine.
- ⚖️ **QUALITY GATES IN MEDIA REVIEW (2026-10-27; engine homesignal-ingest `impact/visual_gate.py`, `impact/currency.py`,
  `impact/assets/acquire.py`).** A file whose `qc.quality.ok` is false is `blocked` and cannot be approved; Media Review shows
  each video's failures, required actions and metrics against targets (planned storyboard and the rendered file frame by
  frame), the latest-development check, and a render the engine stopped (missing essential photo / outdated status) with
  licensed Commons candidates. `hs_impact_story_choose_asset` accepts only a candidate that blocked render recorded
  (`impact_story_asset_choices`, append-only, newest per subject wins); the choices are frozen into the next render job's
  input and its key (`impact-render-3|<md5 of choices>`). `hs_impact_story_job_fail` gained `p_result` (old callers still
  work). Files rendered before the gates carry no quality report and are not blocked by it. pg checks 12r1-12r7.
- Apply order (integrated narrative): apply the SQL, deploy the page, then merge the ingest engine, so the page and the
  data never disagree. Tests: `test/impact_stories_pg/` (84 checks + the upgrade path),
  `test/impact-stories.test.mjs`, `test/impact-stories.browser.test.mjs`.
- ⚖️ **VISUALS STEP: ONE APPROVAL FOR EVERY PICTURE BEFORE RENDER (2026-10-29; plan homesignal-ingest
  `docs/impact-visuals/PLAN-v3-2026-10-29.md`, P2).** The workflow is Script & Shorts → **Visuals** → Media Review.
  - **Prepare:** `hs_impact_story_visuals_prepare` queues a job of kind `visuals` on the render workflow. It renders one
    still per shot with the video's own compositor (no video) and writes JPEG previews to
    `impact-media/<story>/visuals/<job>/`. The bucket now also allows `image/jpeg`.
  - **The set:** `job_complete` records an immutable `impact_story_visual_manifests` row. Every shot is `clear`,
    `flagged` (worth a look) or `blocked`.
  - **When the set is out of date:** `_hs_is_visuals` reads it as `stale` when the narrative, the sources, the photo
    choices or the renderer moved.
  - **Approve all visuals:** `hs_impact_story_visuals_approve` is ONE action, append-only in
    `impact_story_visual_events`. It re-checks on the server:
    - it is the current set and the hash the page showed;
    - no shot is blocked;
    - every photo has its license, file, checksum and cleared rights;
    - every preview is inside the job's folder;
    - the engine's preview-equals-render self-check passed.
  - **Render** now requires approved visuals. It freezes `visual_manifest {hash, opts}` into the job and its key, and the
    engine refuses a plan that hashes to anything else.
  - **Other photos:** `hs_impact_story_choose_asset` also takes the alternatives a finished visuals job offered. A new
    choice makes the set stale.
  - **The page:** the contact sheet lists shots that need you first, has a Main / Short A / Short B / Thumbnail switch, and
    loads previews as blobs, only those on screen.
  - **Use your own photo (2026-10-30, P2).** The Visuals step has an upload form per subject (`discovery.subjects`):
    JPEG or PNG under 15 MB, a credit shown on screen, "this photo shows this site" (else REPRESENTATIVE), and the
    statement "I own this photo or have permission to use it in JODY Tracks videos." (the same words the database stores).
    - The page hashes the file (SHA-256) and uploads it with the admin's own session to `impact-media/<story>/uploads/<uuid>`.
      Storage policy `impact_media_admin_upload` allows exactly that: an admin INSERT into an uploads folder, `.jpg` or
      `.png`. There is no update or delete policy.
    - `hs_impact_story_upload_photo` then checks the subject, the stored file's size and type, and the statement, records
      it in `impact_story_uploads` (append-only), and makes it that subject's photo choice (`upload_id`; a choice now
      comes from a job or an upload, never neither). Previews then read stale, as for any new choice.
    - The engine (homesignal-ingest `storycraft.upload_problems`, `assets.storage_get`) checks the sha256 against the
      bytes and decodes the image under the pixel limit before showing it.
    - Apply order: merge the ingest engine first, then apply this SQL, then deploy the page.
  - **Reject a photo (2026-10-30, founder: "reject all photos in act 5, 6, 7").** Each still that shows a photo has
    "Reject this photo", and each act has "Reject every photo in this act".
    - `hs_impact_story_photo_reject` only accepts a photo the NEWEST previews show. Rows go in
      `impact_story_photo_rejections`, which is append-only; the newest row per photo decides.
      `hs_impact_story_photo_restore` ("Use it again") undoes a rejection.
    - `_hs_is_choice_key` adds the rejected ids to the key, but only when there are some, so older previews stay current.
      Prepare and render both freeze `rejected_photos` into the job input.
    - The engine (homesignal-ingest `impact/render/plan.py`, `job.rejected_files`) shows the photo nowhere in that story.
      It searches new licensed candidates for the photo's subjects, leaves the rejected file out, and offers them under
      "Other licensed photos".
    - A rejection removes the photo from every shot that uses it, in every video.
    - **Approve / Reject / Need new photo under every shot** (founder, same day: "i need an approve, reject, need new
      photo, under every picture"). `hs_impact_story_shot_decide` writes to `impact_story_shot_decisions`, which is
      append-only and tied to the manifest id and hash; the newest decision per shot counts.
      - Reject on a shot with a photo also rejects that photo.
      - Reject on any other shot needs a note, and it blocks "Approve all visuals" (state `needs_fixes`) until that shot
        is approved or the previews are prepared again.
      - Need new photo adds the shot's subject to `more_photos_for`, which the next Prepare carries to the engine as a
        new search.
      - Not built: alternatives shown already composed into the shot. They are shown as photos.
    - pg checks 12V19-12V29.
  - ⚖️ **NO ILLUSTRATIONS (founder, 2026-10-30).** The engine never draws a picture (homesignal-ingest CLAUDE.md, V3
    "NO ILLUSTRATIONS, EVER"). A shot with no photo carries `photo_needed`, shows its record, and the page says "No photo
    yet: showing the record. Choose a photo below." No page text may offer or describe a drawing (browser test).
    A picture set that still carries a drawn shot (made before the engine change) reads `stale` and is refused by
    approval (`_hs_is_visuals`, `hs_impact_story_visuals_approve`; applied 2026-10-30; pg check 12V30).
  - **One status bar, kept approvals, duplicate-photo warning (founder, 2026-10-30: "the ui design is bad").**
    - The top of the Visuals step (`#is-visbar`, `visStatusBar`) always says where things stand and the one next step,
      with the action buttons in it. While a Prepare runs it says when it started, that it usually takes 8 to 15 minutes,
      and that the pictures below are the previous set.
    - `_hs_is_visuals` returns `carried_decisions`: an Approve on the previous previews is shown again ("Approved earlier
      (same picture)") on a shot whose picture did not change. "Same picture" is `_hs_is_shot_print(shot)`: photo
      checksum (else id), layout, on-screen text, map, label, cited records, drawing and missing-photo note. Narration and
      timing are left out. Only Approve carries; a decision on the new previews replaces it. It is shown only: the one
      "Approve all visuals" is unchanged. pg checks 12V31a-c.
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

