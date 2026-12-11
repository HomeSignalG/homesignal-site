<!-- CLAUDE.md lines 6323-6353 | piece 073-impact-stories-tab-17-style-checks-are-warnings-a-fix-run-th | chunk 1 of 1 -->
## IMPACT STORIES, TAB 17: STYLE CHECKS ARE WARNINGS; A FIX RUN THAT NEVER STARTED IS "STALLED" (audit, 2026-11-11)

Measured 2026-11-11: 11 stories, 24 finished renders, 65 of 72 videos failed the visual quality gate, 0 videos ever approved;
one story went through 13 fix batches and 9 renders. The founder asked for the audit's plan to be carried out.
- **A video that failed ONLY style checks can be approved after watching it.** `_hs_is_style_warnings(qc)` is the one
  decision: file checks passed, quality failed, every failure carries a code, none in `_hs_is_hard_quality_codes()`
  (`audio_defect`). `_hs_is_media` still reports such a file `blocked` (so the automatic fix and the status keep working)
  with `approve_anyway: true` and `style_warnings`; `hs_impact_story_media_decide` accepts the approval and records
  "Approved with style warnings: …". A failed file check, an audio defect, an out-of-date file and outdated news still block.
  The page shows the video with **Approve anyway** beside Request a fix (not while an automatic fix is running).
- **Style checks get ONE automatic fix round per story** (`_hs_is_auto_fix`; event `auto_fix_skipped` after that). File-check
  and hard failures are still fixed every time. This narrows the 2026-11-07 rule below: after the one round, a style-failed
  video is shown with its warnings.
- **A fix batch nobody claimed for 30 minutes reads `stalled`** (`_hs_is_fix_batch`), so the next step says to press Fix.
  Before, a batch whose GitHub run was cancelled in the queue said "Claude is making the fixes" for four days.
- Apply file (generated from the DDL of record, guarded on the live bodies): `docs/impact-style-warnings-apply-2026-11-11.sql`.
- **A fix run that never started is sent again by itself (2026-11-11).** `public.impact_fix_redispatch_tick()` (pg_cron
  `impact-fix-redispatch`, every 10 minutes) re-sends a batch still `plan_queued` or `queued` that no run has claimed:
  15 minutes after the last send, at most 3 times, only within 24 hours of the request (or the plan's confirm), never for
  an archived story. Each send is a `fix_batch_redispatched` event. After 3 tries the batch reads `stalled` as before
  and waits for Fix. Measured that day: three batches had sat unclaimed for up to four days after a lost dispatch.
  pg checks 12R1-12R8 (4 deliberate breaks caught).
- Engine half (package-server outage, dead runners recorded): homesignal-ingest CLAUDE.md, same date.
- Tests: pg 12r6, 12S0-12S5 (4 deliberate breaks caught); `test/impact-stories.browser.test.mjs` "style-only failure".
- **Visuals shows the shots that need a look first (same audit).** When some shots of the open video passed every check and
  some did not, each act draws only the ones that need a look (flagged, blocked, rejected, a new photo asked for, a request
  on file) and counts the rest; "Show every shot" (`data-act="vall"`, `S.vall`) draws them all, and "Show it" in the
  attention list does too. "Approve this act" still approves the whole act. Page only, no SQL.
- **Approved pictures survive a code-only change** (engine, homesignal-ingest CLAUDE.md, same date): a render no longer
  sends a story back to Prepare just because video code merged after the approval.

<!-- END chunk 1 of 1 of piece 073-impact-stories-tab-17-style-checks-are-warnings-a-fix-run-th | last chunk of this piece -->
