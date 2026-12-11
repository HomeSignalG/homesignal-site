<!-- CLAUDE.md lines 6494-6531 | piece 082-impact-stories-auto-discovery-tab-17-hot-topics-2026-10-27-b | chunk 1 of 1 -->
## IMPACT STORIES AUTO-DISCOVERY, TAB 17 "HOT TOPICS" (2026-10-27): Bluesky is a lead, never evidence

Scheduled scans (08:00 and 14:00 Pacific by default, plus Scan Now) find Bluesky discussions about development, land,
water and health near homes, rank them out of 100, and show them above the Impact Stories library. SQL of record
`docs/impact-discovery.sql` (after `docs/impact-stories.sql`); page `lib/acq-impact-discovery.js`; engine homesignal-ingest
`impact/discovery/` (scanner, research runbook) and three dispatch-only workflows.
- **Chain:** pg_cron `impact-discovery-tick` (every 10 min) or Scan Now → `impact_discovery_scans` → dispatch of ingest
  `impact-discovery-scan.yml` → `impact_discovery_scan_claim / _record / _finish`. A research session (scheduled Claude Code
  routine, `impact/discovery/RESEARCH.md`) builds a source pack in `impact/sources/<slug>` and a V3 draft, merges them, then
  calls `impact_discovery_research` + `impact_discovery_prepare` through ingest `impact-discovery-research.yml`. The tick then
  runs Check Sources → Analyze → Generate through `_hs_is_request` (the same checks as the founder's buttons) and marks the
  topic "Auto-discovered — Ready for Review".
- **Gates (pinned by `test/impact_discovery_pg`, 77 checks):** nominated only with an independent (non-social) source, a score
  at or above `nominate_score` (80) and a timely topic; a story only from a `verified` topic with a source slug; at most
  `max_prepare_per_scan` (1) per scan; never a second story for one topic or source pack (same pack → `duplicate_of`); the
  experimental track (broader public accountability) is never prepared automatically unless `experimental_auto`; a scan never
  undoes a founder decision or downgrades research; a failed scan records no candidates and the overview shows the failure.
- **Never automatic:** approval, render, publishing. Those gates are unchanged.
- `_hs_is_request(story, kind, scope, new, actor)` is now the one place a pack/analyze/generate/validate job is checked;
  `hs_impact_story_request` is the admin wrapper around it.
- Performance per category is first-party only (`acquisition_touch` on `utm_campaign = 'impact-<8>'`, report snapshots, paid
  credits); YouTube / Shorts / Bluesky engagement are reported as `not_collected`. Learning moves a score by at most ±5 and
  only after 50 attributed visits and 3 stories in a category.
- Apply order: this SQL, then the page, then the ingest workflows (the dispatch targets `impact-discovery-scan.yml` on main).
- **Start research and Create video (founder, 2026-10-28: no Claude window needed).** Each unresearched topic has **Start
  research** (`hs_impact_discovery_research_start` → `impact_discovery_research_runs`, one active per topic → dispatches ingest
  `impact-research-run.yml`, Claude on the founder's plan). The run claims, researches, checks, lands the pack on main and
  calls `impact_discovery_research_complete`; a verified run creates the story for the founder who pressed it, and the tick
  prepares it. Once the script is approved in the story, the card's **Create video** calls the story's own
  `hs_impact_story_render` (the database refuses an unapproved script, pg 18m). Apply order: ingest workflow merged first
  (a dispatch to a missing workflow is lost), then this SQL, then the page. Tests: pg 18a-18m, `impact-discovery` 3f2/3i,
  browser 8a-8g.
- **Suggest a topic (founder, 2026-10-28).** A form in Hot Topics calls
  `hs_impact_discovery_suggest`: a candidate with `origin = 'founder'`, no Bluesky lead (the lead columns are nullable only for
  that origin), status `nominated`, shown first as "Your pick". Pasted links are leads, never evidence; the verified-source-pack
  rule and every story check are unchanged. Scans never match or hand out founder topics; the per-scan prepare limit is for
  scanned topics; performance is split by origin. Suite: `test/impact_discovery_pg` §17.

<!-- END chunk 1 of 1 of piece 082-impact-stories-auto-discovery-tab-17-hot-topics-2026-10-27-b | last chunk of this piece -->
