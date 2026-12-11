<!-- CLAUDE.md lines 7162-7171 | piece 110-zip-page-health-what-healthy-means-founder-approved-2026-12 | chunk 1 of 1 -->
## ZIP PAGE HEALTH: WHAT "HEALTHY" MEANS ⚖️ FOUNDER-APPROVED (2026-12-06)

**"Healthy" is a per-tile claim about the whole ZIP page, never about "the ZIP report was refreshed".** The full definition is `docs/zip-page-health-definition.md`; its one decision lives in `HS.feedStatus` / `HS.zipTileStatus` (`lib/acq-subscriber-zip-health.js`), and nothing else may assign a health label.
- **Separate from the Live bar (Rule #0b, unchanged).** Live = the wiring works and an honest-empty page is fine. Health asks whether each ZIP page tile (development, local news, government meetings, government notices) has records AND a successful recent read. A ZIP can be Live and still Unknown.
- **Labels are the Government Notices workbook's seven only:** Healthy, Stale, Error, Verified zero, Unknown, N/A, Paused. Inventing another label is not allowed.
- **A label may never claim more than was measured.** Nothing is Healthy by default. A refresh on schedule is not Healthy by itself; the tile also needs records (or a read that verified zero) and no failure in 48 h.
- **Each tile has its own status; there is no overall badge** until the founder asks for one.
- **Worst feed wins:** Error, Stale, Unknown, then Healthy or Verified zero (both in one tile shows Healthy). Paused feeds never lower a tile; all paused = Paused; no applicable feed = N/A.
- **Today:** government meetings and notices are Unknown until per-feed read times exist (homesignal-ingest#1199); local news is Unknown until per-ZIP read times exist. The 53 h / 72 h development rule and the "has records" windows are PROVISIONAL, listed in one place (`HS.zipHealthProvisional`, mirrored in the doc), until the freshness SLA is decided.
- Test: `test/subscriber-zip-health.test.mjs` §8 (fails if a label outside the seven appears, a roll-up badge appears, or the provisional list and the doc disagree).
<!-- END chunk 1 of 1 of piece 110-zip-page-health-what-healthy-means-founder-approved-2026-12 | last chunk of this piece -->
