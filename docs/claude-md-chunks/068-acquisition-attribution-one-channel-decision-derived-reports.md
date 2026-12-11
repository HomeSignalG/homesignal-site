<!-- CLAUDE.md lines 6018-6029 | piece 068-acquisition-attribution-one-channel-decision-derived-reports | chunk 1 of 1 -->
## ACQUISITION ATTRIBUTION — ONE CHANNEL DECISION, DERIVED REPORTS (2026-10-23)

The Acquisition Dashboard counts by channel through ONE reader, `public.hs_acq_channel_report` (America/Los_Angeles days and weeks, UTC storage),
and ONE classifier, `public.classify_channel`. The browser (`lib/data.js` `HS.attr`) only reports utm values, the referring HOST and the landing PATH.
Full record, gaps and Phase 2 tags: `docs/acquisition-attribution-2026-10-23.md`; SQL of record `docs/acquisition-attribution.sql`.
- ⛔ **Never classify a channel in the browser or in a second query.** `unknown` is never counted as `direct`; history before tracking is
  `not_collected` and is never backfilled.
- ⛔ **The report page is not touched.** It calls no extra RPC and keeps no extra storage (`test/development-activity-reports.test.mjs` 3b/4d).
  Reports are credited at READ time to their brokerage's single active member's account touch; issuance does not record who made a report.
- Count reports from `report_snapshot`, not from credits. Exclude admins and test signups through `analytics_exclusion` (user ids, no emails).
- `attribute_report()` and the empty `report_attribution` table are retired and inert (a `DROP` hung through the MCP connection).

<!-- END chunk 1 of 1 of piece 068-acquisition-attribution-one-channel-decision-derived-reports | last chunk of this piece -->
