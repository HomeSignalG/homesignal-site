<!-- CLAUDE.md lines 6873-6895 | piece 097-tab-16-a-file-built-from-an-older-script-is-out-of-date-and | chunk 1 of 1 -->
## TAB 16: A FILE BUILT FROM AN OLDER SCRIPT IS "OUT OF DATE" AND CANNOT BE APPROVED (2026-11-07)

Founder: "fix this error so never happens again". Video 3014's main video version 4 was rebuilt at 15:16Z from a script
six minutes older than the founder's checklist note (#1051, 15:21Z) and showed as "Revised, awaiting review", checklist
included; its thumbnail v4 likewise predated the sentence and action line (#1060). SQL of record
`docs/youtube-video-outdated.sql` (after `docs/youtube-video-rebuild-applies-note.sql`; splices the live list and
file_decide, md5-guarded). Engine half: homesignal-ingest `scripts/video_project_heads.py` (CLAUDE.md there).
- **One decision, `_hs_yv_file_outdated(slug, key)`:** the version's recorded fingerprint (`meta.project_fp`, from the
  worker; for an original upload, the review row's) against `youtube_video_project_heads` (the script on main). The
  thumbnail compares `all`; the videos compare `video`, which leaves out thumbnail, action links, YouTube texts and notes,
  so a thumbnail-only change never flags a video. No fingerprint: out of date when the script changed after the file was
  made. No head (project not on main): unknown, blocks nothing.
- `hs_youtube_videos_list` sends `outdated` per file; `hs_youtube_video_file_decide` refuses to approve an out-of-date file
  (55006). The page says "Out of date", disables Approve and makes Full rebuild the main button.
- Tests: `test/youtube_video_revision_plans_pg/outdated.sql` (production's decide body, `live-decide.sql`),
  `test/youtube-video-outdated.browser.test.mjs`.
- **Each kind of file is compared on what it reads** (`docs/youtube-video-outdated-parts.sql`, after the file above):
  main video `main` (no Shorts), Shorts `video`, thumbnail `thumb` (no scenes, Shorts or voice). The first live
  reading (2026-11-07) showed why: #1049 changed only the Shorts' openings and the broad rule flagged 21 approved main
  videos and thumbnails. A version recorded before the parts is compared on `all`/`video` (never narrower); a file
  with no fingerprint uses the time its own part last changed (`<part>_changed_at`). Test:
  `test/youtube_video_revision_plans_pg/outdated-parts.sql`.

<!-- END chunk 1 of 1 of piece 097-tab-16-a-file-built-from-an-older-script-is-out-of-date-and | last chunk of this piece -->
