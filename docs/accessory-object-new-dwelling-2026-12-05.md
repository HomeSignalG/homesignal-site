# A home being built with an attached object is development (2026-12-05, pre-launch)

**Defect.** In `HS.residentialActivity` (`lib/residential-qualify.js`, step 2) a development head ("Residential New Dwelling", "new construction", ...) is overruled when the record also names an accessory object (`ROUTINE_OBJECT`: solar, carport, patio, porch, deck, pool, shed, ...) and no scale noun. The rule exists for "NEW CARPORT". It also read "SINGLE-FAMILY DWELLING W/GARAGE AND ROOF MOUNTED SOLAR" as a standalone accessory and dropped a real new home.

**Found on** Spokane County: 32 of 419 "Residential New Dwelling" window rows (2026-12-04) read `ACCESSORY_OBJECT_OUTRANKS_DEV_HEAD`; all 32 are new homes (and 2 are new detached ADUs with a garage).

**Rule (rule `DWELLING_WITH_ATTACHED_OBJECT`).** A dwelling noun (dwelling, residence, home, house, sfr, sfd, adu, duplex) IMMEDIATELY followed by `w`, `with` or `including` is the thing being built; the object is its attachment. Applied only inside the existing accessory-conflict branch, per field, and only when nothing before that first phrase is an accessory object or an existing-property word (existing, remodel, repair, replace, convert, add, addition to, alter, upgrade, interior, reroof ...). Words after the phrase are not read, so a plat called "MEAD WORKS ADDITION" does not veto. Unchanged: "NEW CARPORT", "CARPORT FOR NEW HOME WITH SOLAR", "ADD PATIO TO HOME WITH POOL", "NEW DWELLING PATIO", anything with a trade class field, and every scale-noun case.

**Measured over production `app_projects` (record_kind = development), all 16 id-range chunks, old gate = origin/main, new gate = this change, both generated SQL forms run in the database.** Rows prefiltered to those whose name or type_raw contains a dwelling noun followed by w/with/including (the only rows the rule can change).

| feed | changed rows (ROUTINE -> DEVELOPMENT) |
|---|---:|
| chicago-building-permits | 761 |
| new-orleans-permits | 728 |
| memphis-dpd-building-permits | 116 |
| nashville-building-permits-issued | 24 |
| austin-issued-construction-permits | 13 |
| baltimore-county-permits | 13 |
| centre-county-pa-building-permits | 10 |
| kcmo-development-cases | 7 |
| montgomery-county-residential-permits | 4 |
| raleigh-building-permits | 3 |
| boulder-county-accela-applications | 2 |
| **total** | **1,681 rows (1,308 distinct source keys)** |

No row moved in any other direction (0 DEVELOPMENT -> ROUTINE, 0 other transitions).

**Genuineness check.** Every one of the 1,681 changed rows carries an explicit new-construction word (new, erect, construct, build, proposed) in its type or name: 1,681 of 1,681, 0 without. 6 rows also carry a repair/existing-type word AFTER the phrase; all 6 were read and are new homes ("PROPOSED 1 STORY SFR W/BASEMENT ... NOTE: EXISTING GARAGE ..." (garage stays), "CONSTRUCT 4STY SFD W/FINISHED LOWER LEVEL", Raleigh "New Single family home ... Reference DEMO-"). Samples of six per feed from two chunks were read: new homes with a garage, porch, deck, driveway, carport or basement, and Chicago/New Orleans two- and three-unit residences.

**Spokane (the trigger).** "Residential New Dwelling" window rows: 387 development before, **419 of 419** after.

**Scope.** Only rows typed Residential reach the gate on Map 1 and in the Development Activity Report; rows typed otherwise are unchanged either way. The rows move on the next materialization of each ZIP. SQL twin and generated copies regenerated; parity pinned by `test/residential-qualify-sql-parity.test.mjs` (the lookahead pattern is asserted to be in the emitted SQL, and the emitted SQL was run on a PostgreSQL 16 against 92 strings with 0 mismatches).

Tests: `test/residential-dwelling-with-object.test.mjs` (home-with-object cases, ordering and existing-property vetoes, unchanged accessory cases), `test/residential-qualify-sql-parity.test.mjs` (8 new strings).
