# Subscriber ZIP coverage work from PR #3062: what was kept and where it lives (2026-12-06)

PR #3062 (branch `claude/eager-hopper-5wjvwy`, draft, opened 2026-11-19) was closed without merging. It conflicted with main
(81 commits behind, same four files rewritten by #3175, #3194, #3195, #3202, #3224). The three dated documents next to this note
were carried over unchanged as the record of that audit. They are history, not instructions: every state in them is as of 2026-11-19.

Not carried into main (still on the preserved branch, nothing deleted):
- `docs/subscriber-zip-lifecycle.sql` and `test/subscriber_zip_lifecycle_pg/` (parked, never applied; built against the Tab 2 core as it was then).
- `docs/subscriber-zip-health-core-revision.{apply.sql,rollback.sql,diff}` and `scripts/build-subscriber-zip-health-revision.py`. The apply guard
  needs live body md5 `3998bbf2…`; the live body is now `13d15c83…`, so it would refuse.
- The multi-finding verdict `HS.subscriberZipFindings` (ten states, simultaneous findings, worst-wins) in `lib/acq-subscriber-zip-health.js`,
  and the "SUBSCRIBER ZIP COVERAGE POLICY" section it added to `CLAUDE.md`. Main has `HS.subscriberZipVerdict` and the per-source status
  (Healthy, Verified zero, Unverified) instead.

Nothing here is applied or enabled. Applying any migration needs the founder's explicit approval in the same session.
