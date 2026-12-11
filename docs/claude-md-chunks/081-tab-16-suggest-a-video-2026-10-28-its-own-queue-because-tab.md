<!-- CLAUDE.md lines 6469-6493 | piece 081-tab-16-suggest-a-video-2026-10-28-its-own-queue-because-tab | chunk 1 of 1 -->
## TAB 16 "SUGGEST A VIDEO" (2026-10-28): its own queue, because Tab 16 and Tab 17 make different videos

Founder: *"both 16 and 17 need a suggest tab because they both render different style videos"*. Tab 16 is the Public Records
format (homesignal-ingest `video/`: one development record told from its own documents); Tab 17 is Impact Stories (Hot Topics).
- Tab 16's box is `lib/acq-video-suggest.js`, mounted into `#yv-suggest-host` beside the video list (`#yv-list-host`), so the
  list's automatic refresh never wipes typing. It no longer jumps to Tab 17.
- SQL of record `docs/youtube-video-suggestions.sql` (after `docs/impact-stories.sql`, for `_hs_is_admin`): table
  `youtube_video_suggestions` (RLS on, no visitor grants; status waiting → picked → made | declined | withdrawn; `made` needs
  `project_slug`; one open suggestion per title) and admin-only `hs_youtube_video_suggest` / `_suggestion_withdraw` /
  `_suggestions_list`. The page only adds and withdraws; a video session sets the status (service role).
- Links are where to start, never evidence: the video still uses only the record's fetched documents and `video/validate.py`.
- Tests: `test/video-suggest.test.mjs`, `test/video-suggest.browser.test.mjs`, `test/youtube_video_suggestions_pg`
  (`youtube-video-suggestions-suite.yml`).
- **Make video (founder, 2026-10-30: "is a button missing to have it generate?").** Each open suggestion has **Make
  video** (`hs_youtube_video_suggestion_make`, same file): one `youtube_video_suggestion_runs` row, dispatched to
  homesignal-ingest `video-suggestion-run.yml` on main (Claude on the founder's plan writes the project per
  `video/MAKE_VIDEO.md`; a keyless job validates it; it lands on main, is built and uploaded to Tab 16 for review).
  The run records made / declined (with the reason) / failed (back to waiting). Apply order: ingest workflow on main
  first, then the SQL, then the page.
- **Try again and Remove on a suggestion that was not made (founder, 2026-11-03: "you need buttons for this type of
  situation").** `hs_youtube_video_suggestion_retry(id, {links, note})` reopens a declined suggestion with the extra
  links/notes (same link rule as Add suggestion, `_hs_yvs_clean_links`) and starts Make video; the earlier decline stays
  in the run history. Withdraw also removes a declined one. Applied 2026-11-03 (migration
  `youtube_video_suggestion_retry_20261103`, live bodies md5-equal to the file). Tests: pg §6, browser 2j/2k.

<!-- END chunk 1 of 1 of piece 081-tab-16-suggest-a-video-2026-10-28-its-own-queue-because-tab | last chunk of this piece -->
