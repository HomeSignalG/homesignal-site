<!-- CLAUDE.md lines 7113-7123 | piece 107-government-civic-notice-window-in-app-refresh-zip-founder-ru | chunk 1 of 1 -->
## GOVERNMENT & CIVIC NOTICE WINDOW IN `app_refresh_zip` ⚖️ FOUNDER RULING (2026-11-27) — BUILT, NOT APPLIED

A Government & civic notice shows by its OWN date: `notice_date >= today - 14 AND notice_date <= today + 90`, where notice_date is the existing sane
`published_at` else `created_at::date`. It replaces the old rule (`created_at >= now() - 14 days`, ingest time), which hid a future-dated notice
ingested more than 14 days ago (measured 2026-11-27: 2,110 alerts across 132 communities; ZIP 80021 lost two Jefferson County BoCC items of 11-17).
Order under the 48 cap: upcoming soonest first, then past newest first, then id. ONLY the notice insert changes: the Local News insert (own 14-day
ingest window) and the shortcut inserts (`app_notice_in_window`) are untouched; the 365/730 floor stays.
- SQL of record `docs/app-refresh-zip-notice-window.sql` (+ `.rollback.sql`): a splice of the live body, fail-closed on its md5 guard, archived first.
  ⚠️ Another session splices `app_refresh_zip` too: if the live md5 moved, the migration refuses; re-read the live body and re-author the guard.
- Pages change only on each ZIP's next refresh (about every 53 hours). Test: `test/app-refresh-zip-notice-window.test.mjs` (disposable Postgres).

<!-- END chunk 1 of 1 of piece 107-government-civic-notice-window-in-app-refresh-zip-founder-ru | last chunk of this piece -->
