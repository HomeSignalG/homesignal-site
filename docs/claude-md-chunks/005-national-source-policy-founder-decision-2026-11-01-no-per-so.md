<!-- CLAUDE.md lines 227-247 | piece 005-national-source-policy-founder-decision-2026-11-01-no-per-so | chunk 1 of 1 -->
## NATIONAL SOURCE POLICY ⚖️ FOUNDER DECISION (2026-11-01) — NO PER-SOURCE APPROVAL, ANYWHERE

**Official government development records flow into maps, feeds and Development Activity Reports without owner approval.**
Record of the decision, in the founder's words: `docs/national-source-policy-2026-11-01.md`. Removal plan and audit:
`docs/national-source-eligibility-architecture-2026-11-01.md`.
- **A record needs its source family and its official record link**, plus the existing accuracy rules. A record with no
  source family is left out (provenance) and the report says so; trace it and restore its family rather than dropping data.
- ⛔ **Do not reintroduce** a per-source allowlist, a terms check, a "silent or permissive" check, a class approval or a
  review queue. `supabase/functions/_shared/report-rights.json`, `scripts/build-report-rights.mjs` and the R7 tests are
  deleted; `test/no-source-allowlist.test.mjs` fails if any comes back.
- **Adding a source is its registry entry.** No rights file edit, no fingerprint, no founder approval, and no N5
  classification migration: each generation's open gives every source without a `geo.n5_accepted_source` row its Map 1
  treatment from the publisher's own layer (`scripts/n5_classify_sources.py`; non-ArcGIS or ArcGIS Table -> PROVEN, ArcGIS
  layer with geometry -> RECOVERY, unreadable metadata -> asked again next open). Existing rows always win. Preview with
  `n5-generation.yml` mode `classify` (writes nothing).
- **Credit lines** a publisher requires live in `supabase/functions/_shared/source-attribution.json` (3 today). Absence
  means "no credit", never "excluded". Add a line only with the publisher's own evidence on file.
- **Known legal restrictions still apply:** a source whose own written terms forbid commercial use is not wired (NDDOT work
  zones). Nobody has to go looking for terms.
- Superseded and kept as history, each with a notice: the R7 ruling, the September rights audit, the clearance template.

<!-- END chunk 1 of 1 of piece 005-national-source-policy-founder-decision-2026-11-01-no-per-so | last chunk of this piece -->
