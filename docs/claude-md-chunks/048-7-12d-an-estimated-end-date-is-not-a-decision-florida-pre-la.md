<!-- CLAUDE.md lines 3836-3845 | piece 048-7-12d-an-estimated-end-date-is-not-a-decision-florida-pre-la | chunk 1 of 1 -->
## 7.12d AN ESTIMATED END DATE IS NOT A DECISION (Florida pre-launch, 2026-10-20)

`column_map.decision_date` is read as a decision: `decisionEvidenceLevel()` returns `date_only`, and
`app_refresh_zip` falls back to it when `file_date` is empty and stamps `date_kind = 'decided'`.
`fdot-active-construction-projects` mapped it to `EstEndDate`, so 577 FDOT rows (390 in the future,
to 2029) read "(decided)" on generated project pages. Seven entries mapped a scheduled or estimated
end there (FDOT, UDOT x2, Clark NV, Lexington KY, Columbia MO, Lake County IL); none does now.
Never map an estimated, scheduled or end date as `decision_date`. Pinned by
`test/estimated-end-is-not-a-decision.test.mjs`. Receipt: `docs/florida-prelaunch-audit-2026-10-20.md`.

<!-- END chunk 1 of 1 of piece 048-7-12d-an-estimated-end-date-is-not-a-decision-florida-pre-la | last chunk of this piece -->
