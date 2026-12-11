<!-- CLAUDE.md lines 6739-6786 | piece 091-tab-19-data-center-claim-check-2026-10-30-built-sql-apply-or | chunk 1 of 1 -->
## TAB 19 · DATA CENTER CLAIM CHECK (2026-10-30) — BUILT; SQL APPLY ORDER BELOW

What people say about data centers, against what documented evidence shows. SQL of record `docs/claim-check.sql` (after
`docs/impact-stories.sql`, for `_hs_is_admin`); page `lib/acq-claim-check.js`; public pages `scripts/fact_check_pages.py`
(`/fact-checks/<slug>/` + `/fact-checks/`, family sitemap `fact-check`); engine homesignal-ingest `claimcheck/`.
- **Chain:** pg_cron `claim-check-tick` (every 15 min; slots 07:30 / 16:30 Pacific) or Scan Now → `claim_check_scans` →
  dispatch of ingest `claim-check-scan.yml` (YouTube Data API for the broadcaster channels in `claimcheck/config.py` and a
  search per watched person, plus Bluesky search) → `claim_check_scan_record`. "Request research" → `claim_check_research_runs`
  → ingest `claim-check-research-run.yml` (Claude on the founder's plan, no database key in that job) → `research.py check`
  (quote re-found verbatim at its source, every evidence URL fetched) → `claim_check_research_record`.
- **Guarantees (pinned by `test/claim_check_pg`, 59 checks):** a scan cannot set a verdict, quote or evidence; a verdict
  only comes from research that passed `_cc_research_problems`; False/Misleading need a contradicting source AND a verified
  quote; approval re-checks it; an edit after approval needs approval again; decisions and research versions are
  append-only; `claim_check_public_export()` (anon) returns approved claim checks only; corrections/retractions stay public.
- **No geography is a ranking input** (founder brief). Places are metadata.
- ⚖️ **Bluesky: Claim Check posts SHARE the MAPS and video times (founder, 2026-10-30, "share maps and video times").**
  Still 2 MAPS + 2 video times a day, at most 4 posts, 150 minutes apart; no time is added. Schedule takes the next free
  time of either kind (`bsky_next_slot_any`), which MAPS and video then cannot use. `schedule` is refused until
  homesignal-ingest migration `20261030180000` (which books claims in the schedule) sets `bsky_slots_enabled`. The posting
  is homesignal-ingest `publish-worker.mjs` (waits until the claim's page answers 200; links tagged `claim-check`). An edit
  is refused once the post is publishing/published and releases a scheduled time.
- **Not read (adapter rows say `not_built`):** transcripts/captions (owner-only on YouTube), X, TikTok, Reddit, local TV
  sites. Thumbnails are the platform's own image (CSP `img-src` adds `i.ytimg.com`, `cdn.bsky.app`) or a labelled
  placeholder; video plays only in the `youtube-nocookie` player and only when the source is embeddable.
- **Apply order:** merge the ingest PR first (a dispatch to a missing workflow is lost), then apply `docs/claim-check.sql`,
  then the ingest migration `20261030180000`, then deploy this page. `pages.yml` treats a missing export function (404 PGRST202) as "none yet".
- Tests: `test/claim_check_pg` (`claim-check-suite.yml`), `test/claim-check.test.mjs`, `test/fact-check-pages.test.mjs`.
- **Bluesky sources (2026-10-30):** a card reads "Bluesky post by <display name> (@handle)" and shows the post's own
  preview (`video.bsky.app` added to `thumbUrl` and the CSP), linked to the post. A re-scan fills a missing `publisher`,
  `speaker_name` or `person_id` and never replaces one already stored (suite 2f2/2f3). ⚖️ Founder: a reporter's post that
  quotes the speaker word for word with the clip (Aaron Rupar) is a usable quote source; research credits the reporter in
  `context`, which the public page prints.
- **A Bluesky video plays in the detail view (2026-10-30)** in Bluesky's own embed, `embed.bsky.app/embed/<did>/app.bsky.feed.post/<rkey>`,
  built from the source's `source_key` (now in `_cc_claim_json`). It is the platform's player, like YouTube's; CSP `frame-src` adds
  `embed.bsky.app`. Video previews also need `img-src https://video.cdn.bsky.app`: `video.bsky.app` answers with a redirect there.
- **Audit fixes (founder "fix all", 2026-10-31):**
  - `claim_check_claims.listed`: a scan unlists a stored candidate that no longer qualifies (homesignal-ingest
    `score.checkable`: Trending needs a number, amount or absolute fact). Both lists hide unlisted candidates; the row stays,
    and a later scan can list it again. Suite 2f4-2f6.
  - `claim_check_scan_claim` returns `known_claims` (every stored claim key); the scanner keeps an unlisted claim only when its
    key is in it. Its first version used known SOURCES and stored 214 new uncheckable posts (removed 2026-10-31). Suite 2f7.
    Applied to production 2026-10-31 (md5(prosrc) `2d3362db…`).
  - The Bluesky player is sandboxed (`allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`: no forms,
    no top-page navigation). Test 7d. The YouTube nocookie player is unchanged.
  - `verify-claim-check-media-live.yml` (daily 15:41 UTC): renders the LIVE page's own detail view, from its live script and
    CSP, for a real Bluesky post and a real YouTube video in Chromium. It fails on any preview that does not load, a player
    that does not answer, or any CSP violation.

<!-- END chunk 1 of 1 of piece 091-tab-19-data-center-claim-check-2026-10-30-built-sql-apply-or | last chunk of this piece -->
