<!-- CLAUDE.md lines 2923-2933 | piece 033-7-11b-a-missed-atlas-or-epoch-read-pages-dc-acquisitions-202 | chunk 1 of 1 -->
## 7.11b A MISSED ATLAS OR EPOCH READ PAGES — `dc_acquisitions` (2026-10-23)

Both daily data-centre reads (homesignal-ingest `ingest-compute-atlas.yml` 09:40 UTC, `ingest-epoch-ai.yml`
10:10 UTC) got no GitHub runner on 2026-10-21 and 2026-10-23 and wrote nothing; the hourly monitor read nothing
about them. `docs/dc-acquisitions-monitor.sql` splices an alertable `dc_acquisitions` check into
`pipeline_health_tick()` (same splice discipline as ingest's `20261023160000`; it lives here because ingest's
Step-2A isolation gate forbids that repo naming `dc_*` objects). For every ACTIVE `dc_source` distribution it
fails when no `SUCCESS_COMPLETE` run completed in 30 h, or the newest run failed or is still open after 2 h.
Measured first: all 92 runs ever were `SUCCESS_COMPLETE`; the only 48 h gaps in 30 days are the two missed days.
When it pages, dispatch that source's ingest workflow with `mode=apply`. Test: `test/dc_acquisitions_monitor_pg`.

<!-- END chunk 1 of 1 of piece 033-7-11b-a-missed-atlas-or-epoch-read-pages-dc-acquisitions-202 | last chunk of this piece -->
