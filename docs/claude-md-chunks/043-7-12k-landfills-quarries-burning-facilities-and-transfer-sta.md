<!-- CLAUDE.md lines 3757-3768 | piece 043-7-12k-landfills-quarries-burning-facilities-and-transfer-sta | chunk 1 of 1 -->
## 7.12k LANDFILLS, QUARRIES, BURNING FACILITIES AND TRANSFER STATIONS ARE INDUSTRIAL ⚖️ FOUNDER RULING (2026-11-01)

"classify them as industrial and give them each their own impact sentence". `heavyFacilityKind` in `lib/project-type.js`
(precedence 2.5 in `classifyProjectType`: after a stated data centre, before every class-field lookup) returns
`landfill | quarry | burning | transfer`; the record is Industrial (`shapeRule HEAVY:<kind>`, `facilityKind`) whatever bucket
its source used ("Solid Waste Transfer Station [Utility]"). This also changes those records' Map 1 pin and ZIP-page badge.
- Patterns need a facility phrase, and guards refuse street, creek and place names ("Landfill Rd", "Rock Quarry Road",
  "Gravel Pit Interchange", "Bitcoin mining", "hauled to the landfill"). Measured on production names 2026-11-01.
- The engine passes `type.kind` (national-report.ts, only when set); the report view gives each kind its own sentence
  (`QOL_BY_FACILITY`). Reports saved before have no kind and read as before.
- Test: `test/heavy-facility-type.test.mjs` (real production names, both directions).

<!-- END chunk 1 of 1 of piece 043-7-12k-landfills-quarries-burning-facilities-and-transfer-sta | last chunk of this piece -->
