# ZIP page health: the definition (founder-approved 2026-12-06)

This replaces every earlier use of the word "Healthy" on the Subscriber ZIP Health card. Its code is `HS.feedStatus` and `HS.zipTileStatus` in `lib/acq-subscriber-zip-health.js`, the only place a health label is decided.

## Relationship to the Live bar (CLAUDE.md Rule #0b, unchanged)
Live = the wiring works; an honest-empty page is a correct end state; content volume is not the metric.
Health is a separate question: for each ZIP page tile, can we show evidence that it has records AND was read successfully recently?
A ZIP can be Live and still Unknown. Health never changes whether a ZIP is Live.

## Tiles (each has its own status; there is no overall badge)
1. Development  2. Local news  3. Government meetings  4. Government notices

## Labels (the Government Notices workbook's seven; no others)
- **Healthy**: successful read within the expected window, no failure in the last 48 h, AND the tile has records.
- **Verified zero**: successful recent read of a source that was checked and legitimately has nothing for this ZIP. The read is the proof; "declared but empty" is not.
- **Stale**: last successful read is older than the expected window.
- **Error**: a failed read in the last 48 h.
- **Unknown**: we cannot tell (no per-feed read time, no schedule, no record count).
- **N/A**: no source applies to this ZIP for this tile.
- **Paused**: the feed is deliberately switched off (active = false).
A label may never claim more than was measured. Nothing is Healthy by default.

## How a tile takes its status from its feeds
- Worst feed wins, in this order: Error, Stale, Unknown, then Healthy or Verified zero.
- Healthy and Verified zero in one tile show Healthy.
- Paused feeds do not lower the tile. If every feed in a tile is paused, the tile is Paused. If a tile has no applicable feed, it is N/A.

## What each tile can show today
- Development: read time = the ZIP report's `refreshed_at`; schedule from `public.source_expected_schedule`.
- Government meetings and notices: Unknown until per-feed read times exist (homesignal-ingest#1199).
- Local news: Unknown until per-ZIP read times exist.

## PROVISIONAL values (one list; revisit when the freshness SLA is decided)
The workbook records the development freshness SLA as undefined, so these are provisional:
- `development_expected_h` = 53 and `development_stale_h` = 72 (pg_cron job 14 rolling sweep; stored in `source_expected_schedule`).
- `window_local_news_days` = 14.
- `window_notices_past_days` = 365 and `window_notices_future_days` = 730.
- `window_meetings_days` = 730.
The names above are the keys of `HS.zipHealthProvisional`; a test fails if the code and this list disagree.
