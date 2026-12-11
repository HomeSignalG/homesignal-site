<!-- CLAUDE.md lines 6664-6703 | piece 089-engagement-tracker-tab-5-is-a-live-funnel-not-the-snapshot-2 | chunk 1 of 1 -->
## ENGAGEMENT TRACKER (Tab 5) IS A LIVE FUNNEL, NOT THE SNAPSHOT (2026-10-27)

Tab 5 now opens with a live card, `lib/acq-engagement.js`: posts published → impressions (not available: Bluesky has none) →
likes/reposts/replies → first visits → registrations → reports, then one row per post. It displays two admin-only readers
and decides nothing: `hs_bsky_maps_vs_shorts` (visits, registrations and reports, channel decided by `classify_channel`)
and `hs_bsky_post_engagement` (latest likes per post, `docs/bluesky-post-engagement.sql`, applied 2026-10-27), joined by
post id. A post never measured shows a dash, never 0.
- **Why:** the snapshot tiles counted 15 posts / 17 likes from the July pilot queue. `social_post_metrics` is FK'd to
  `social_posts_legacy`, so the 42 published MAPS posts had 0 snapshots (measured 2026-10-27). homesignal-ingest's
  `collect-social-metrics.js` now writes `public.bsky_post_metrics` for them after every ingest.
- The ingest-built snapshot HTML (incl. "Box Elder page visits" and the paused-drip banner) stays on the tab, collapsed and
  labelled not live and not re-verified. It is ingest-owned (`dashboard/build_dashboard.py`); do not edit it here.
- **Posts made by hand on Bluesky are listed too (2026-10-27).** Videos uploaded in the Bluesky app never enter
  `video_bluesky_jobs`, so the queue readers cannot see them. The collector also reads the account's own feed and stores
  every post no queue (or the July pilot table) knows as `bsky_post_metrics.kind = 'direct'` (post_id = the at:// uri,
  with `label`, `posted_at`, `media`). The card lists them as e.g. "VIDEO · direct" with likes, and a dash for visitors:
  their links carry no post tag, so their visitors count only as untagged Bluesky visitors.
- **A direct post gets visitors only through its own tag.** The collector reads `utm_content` out of the post's own
  jodytracks.com link (`utm_source=bluesky` only) into `bsky_post_metrics.utm_content`; `hs_bsky_maps_vs_shorts` returns
  `shorts_by_content` (video visits, registrations and reports per tag) and the card credits the post with its tag's row.
  No tag: a dash. The Impact Stories export's Bluesky link is `utm_source=bluesky&utm_medium=social&utm_campaign=shorts&
  utm_content=impact-<story>` (homesignal-ingest `impact/variants.py::bluesky_link`); it used `campaign=impact-…`, which
  classify_channel files as `bluesky_other_tagged`, credited to no video.
- **The followers card appears once.** `load()` runs on every auth change; `wireLive()` now replaces
  `#acq-followers-card` instead of inserting a second one.
- Test: `test/engagement-tracker.test.mjs` (fixture = the readers' real output).
- **YouTube card (2026-10-27, founder: "you tube channel needs to be tracked").** `lib/acq-youtube.js`, under the Bluesky card,
  displays one admin-only reader, `hs_youtube_engagement(p_days)` (`docs/youtube-engagement.sql`): subscribers and channel views,
  per-video views / likes / comments (MAIN or SHORT, the reader's `kind`, 3 minutes or less = Short), and first visits,
  registrations and reports whose channel is `youtube`.
  - **Counts:** homesignal-ingest's twice-daily `youtube_channel_sync.py` also asks for `statistics` on the calls it already makes
    (no extra quota) and appends to `youtube_video_metrics` / `youtube_channel_metrics` (RLS on, no visitor access). A hidden count
    is null. "In this period" needs a reading from within 2 days before the period started, else it is a dash.
  - **Visits:** `classify_channel` files `utm_source=youtube` and a youtube.com / youtu.be referrer as `youtube` (from 2026-10-27;
    older YouTube visits stay other_referral / other_tagged). The video descriptions link to jodytracks.com WITHOUT tags (the
    founder's exact closing text, ingest `video/build.py` V1_CLOSING), so visits reach the channel total but not one video; a link
    with `utm_content=<video id or its URL>` is credited to that video.
  - **Not measured:** watch time, impressions, CTR, traffic sources (YouTube Analytics needs the channel owner's OAuth consent; the
    sync runs with a public API key). Tests: `test/acq-youtube.test.mjs`, `test/youtube_engagement_pg` (`youtube-engagement-suite.yml`).

<!-- END chunk 1 of 1 of piece 089-engagement-tracker-tab-5-is-a-live-funnel-not-the-snapshot-2 | last chunk of this piece -->
