<!-- CLAUDE.md lines 6611-6633 | piece 086-videos-bluesky-queue-2026-10-24-built-sql-parked-not-applied | chunk 1 of 1 -->
## VIDEOS -> BLUESKY QUEUE (2026-10-24) - BUILT, SQL PARKED (NOT APPLIED)

Per-item approval (Main Video, Short 1, Short 2; tab 16) now creates one Bluesky job per item in `public.video_bluesky_jobs`
(`docs/video-bluesky-queue.sql`) inside the approval's own transaction; tab 12 has a **VIDEOS** view (`lib/acq-bluesky-videos.js`) that only monitors,
cancels and retries. There is no second approval. MAPS/ALERTS (`social_posts`, `hs_approve_social_post`) are untouched. The publisher and the full
runbook are in homesignal-ingest `docs/VIDEO_BLUESKY.md`. Tests: `test/video-bluesky-queue.test.mjs`, `.browser.test.mjs`, and the SQL state machine on a
disposable Postgres in `test/video_bluesky_queue_pg` (CI: `video-bluesky-queue-suite.yml`).

**YouTube links found automatically (2026-10-25) - SQL PARKED (NOT APPLIED):** `docs/youtube-channel-sync.sql` adds
`public.youtube_channel_videos` (one row per channel video, written only by ingest's twice-daily sync) and fills a project's
`youtube_url` when its main video is matched and verified public. It never replaces an existing link and never links a
video from the first import. Tab 16 shows what the sync found; typing a link by hand is now only for an exception. Every
video post also carries `https://jodytracks.com`. Tests: `test/youtube_channel_sync_pg` (CI `youtube-channel-sync-suite.yml`),
`test/youtube-channel-sync.test.mjs`. Runbook: homesignal-ingest `docs/VIDEO_BLUESKY.md`.

**Thumbnails are Bluesky posts too (founder, 2026-11-07).** `docs/video-bluesky-thumbnail.sql` adds `'thumbnail'` as a
fourth queue item (a fail-closed splice of the live bodies plus the table's `file_key` check). Approving a Tab 16 thumbnail
creates its one job; it takes a VIDEO time (no time added) and waits for the YouTube main video's link like the other items.
Tab 16 draws the thumbnail's Bluesky box only when `hs_video_jobs_list` lists it; Tab 12 previews it as an image. The
publisher half (image post, shrunk under 1 MB) is homesignal-ingest #1071. ⚠️ Replaying `docs/video-bluesky-queue.sql`,
`docs/youtube-video-file-decide-queue-apply.sql` or `docs/youtube-video-outdated.sql` drops the thumbnail again: re-apply
the thumbnail file after any of them. Tests: `test/video_bluesky_queue_pg` §13 + 4f/11g, `test/video-bluesky-queue.browser.test.mjs`.

<!-- END chunk 1 of 1 of piece 086-videos-bluesky-queue-2026-10-24-built-sql-parked-not-applied | last chunk of this piece -->
