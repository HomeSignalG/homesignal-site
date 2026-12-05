# Spokane County permit list: permit-type spellings and proposed dispositions (2026-12-04)

Source: the county's own permit spreadsheet (ArcGIS item 3fcb39ac614d41af9fd22b87af8ff245, md5 dbebdd53a11f38118a25e76bcd247496, 49,724 rows). Window = Issued Date from 2025-12-04 (6,601 rows). **108 distinct Permit Type spellings** (the older entry's type_map listed 51, from a vocabulary that has since changed). Spellings are verbatim, case and punctuation as the county writes them, trailing spaces trimmed.

The csv connector has no `extra_where`; the equivalent is `include_types` (an allowlist of the kept spellings below). Anything not listed is dropped at parse time, so an unseen spelling is also dropped; the runner FAILS on a spelling it has not seen.

## Dropped at source (40 spellings, 4,608 of 6,601 window rows)

| Permit Type (verbatim) | all rows | window |
|---|---:|---:|
| Mechanical Residential | 15,141 | 146 |
| Residential Roofing, Siding, Windows | 7,970 | 44 |
| Mechanical | 1,941 | 1,940 |
| Plumbing Residential | 1,682 | 28 |
| Reroof, Window Replacement, Siding | 1,581 | 1,579 |
| Mechanical Commercial | 961 | 14 |
| Residential Solar/Photo Voltaic - Prescriptive Roof Mounted | 685 | 2 |
| Project/Plan Revision | 656 | 97 |
| Plumbing | 544 | 543 |
| Mechanical, Residential | 431 | 0 |
| Plumbing Commercial | 392 | 1 |
| Safety Permit | 219 | 58 |
| On Site Septic Review | 217 | 0 |
| Fire - Alarm System | 195 | 21 |
| Fire - Auto Sprinkler System | 189 | 23 |
| Commercial Roofing, Siding, Windows | 166 | 2 |
| Fire - Alarm/Sprinkler System - Minor Alteration | 151 | 15 |
| Title Elimination | 148 | 16 |
| Safety Inspection | 125 | 0 |
| Sign - Wall/Marquee/Cabinet Replace | 116 | 1 |
| Fire Code | 86 | 10 |
| Fire - Alarm/Sprinkler System - Alteration | 79 | 13 |
| Mechanical, Commercial | 65 | 0 |
| Fire - Underground Fire Sprinkler Service | 65 | 7 |
| Sign Pylon | 64 | 3 |
| Plumbing, Residential | 62 | 0 |
| Roofing | 51 | 0 |
| Signs - Wall/Marquee/Cabinet replace | 49 | 0 |
| Solar/Photo Voltaic - Prescriptive | 44 | 0 |
| Plumbing, Commercial | 30 | 0 |
| Commercial Sign | 22 | 22 |
| On-site Septic Review | 20 | 20 |
| Windows | 18 | 0 |
| Fireworks Display | 17 | 2 |
| Signs - Pylon | 16 | 0 |
| Fence | 15 | 0 |
| Reissued after Expiration | 8 | 0 |
| Commercial Pre-Application Meeting | 3 | 0 |
| Commercial Preapplication | 3 | 1 |
| Siding | 1 | 0 |

## Kept, with the class the registry type_map would give (68 spellings, 1,993 window rows)

| Permit Type (verbatim) | class | all rows | window |
|---|---|---:|---:|
| Commercial Alteration | Commercial | 30 | 30 |
| Commercial New Building | Commercial | 355 | 29 |
| Commercial Miscellaneous Structure | Commercial | 15 | 15 |
| Commercial/Multi Family New Building | Commercial | 9 | 9 |
| Commercial Alterations/Tenant Improvements | Commercial | 128 | 6 |
| Commercial Duplicate Building on Same Site | Commercial | 32 | 6 |
| Commercial Alterations - Minor | Commercial | 130 | 5 |
| Commercial Addition | Commercial | 41 | 5 |
| Commercial Phase, SHELL ONLY | Commercial | 7 | 3 |
| Commercial Phased Structure COMPLETION | Commercial | 3 | 1 |
| Commercial Phased Footing/Foundation Only | Commercial | 1 | 1 |
| Commercial Phased Completion | Commercial | 1 | 1 |
| Commercial Building, New | Commercial | 147 | 0 |
| Commercial Alterations / Tenant Improvements | Commercial | 48 | 0 |
| Commercial Phased, FOOTING/FOUNDATION ONLY | Commercial | 34 | 0 |
| Commercial Change of Use | Commercial | 28 | 0 |
| Commercial Coach | Commercial | 11 | 0 |
| Commercial Phased, Final Only | Commercial | 3 | 0 |
| Demolition | Development | 477 | 108 |
| Grading | Development | 27 | 27 |
| Grading - Residential | Development | 123 | 13 |
| Grading - Commercial | Development | 71 | 10 |
| Blasting | Development | 62 | 7 |
| Commercial Grading | Development | 50 | 0 |
| Residential Grading | Development | 33 | 0 |
| Timber Harvest | Development | 2 | 0 |
| Residential New Dwelling | Residential | 419 | 419 |
| Residential Accessory Structure | Residential | 1,113 | 371 |
| Residential Alteration | Residential | 721 | 250 |
| Residential Miscellaneous | Residential | 157 | 156 |
| Residential New Single-Family Dwelling | Residential | 3,798 | 109 |
| Residential Manufactured Home Placement | Residential | 104 | 104 |
| Residential Accessory Structure (Garage, Carport, Lean-To, Shop) | Residential | 2,658 | 81 |
| Residential Addition | Residential | 538 | 77 |
| Residential Multi Use Plan | Residential | 29 | 29 |
| Manufactured Home Placement | Residential | 640 | 22 |
| Residential Deck | Residential | 464 | 16 |
| Residential Minor Alteration | Residential | 669 | 15 |
| Residential New Duplex | Residential | 108 | 10 |
| Residential Dwelling/Garage - MUPs One SFD | Residential | 28 | 6 |
| Swimming Pool - Residential | Residential | 201 | 5 |
| Residential Change of Use | Residential | 194 | 4 |
| Residential Patio/Roof Cover | Residential | 129 | 2 |
| Residential Phased, Footing/Foundation | Residential | 15 | 2 |
| Residential Dwelling/Garage - One SFD | Residential | 1,063 | 1 |
| Residential Retaining Wall | Residential | 63 | 1 |
| Residential Relocation | Residential | 13 | 1 |
| Residential Two Family MUP | Residential | 4 | 1 |
| Residential New Zero Lot Line Dwelling | Residential | 209 | 0 |
| Residential MUP | Residential | 80 | 0 |
| Swimming Pool - Res | Residential | 41 | 0 |
| Manufactured Home Park/Replacement | Residential | 21 | 0 |
| Residential Dwelling - Two Family | Residential | 12 | 0 |
| Residential Dwelling/Garage - MUPS Zero Lot Line | Residential | 4 | 0 |
| Residential Dwelling - Fire Disaster Rebuild | Residential | 4 | 0 |
| Residential, Shell Only | Residential | 1 | 0 |
| Residential Phased, Shell | Residential | 1 | 0 |
| Residential Phased, Final | Residential | 1 | 0 |
| Residential Modular Home | Residential | 1 | 0 |
| Townhouse | Residential | 1 | 0 |
| Solar/Photovoltaic Install | Utility | 32 | 32 |
| Tower | Utility | 29 | 3 |
| Residential Solar/Photo Voltaic - Ground Mount | Utility | 45 | 0 |
| Solar/Photo Voltaic - Ground Mount | Utility | 9 | 0 |
| Solar/Photo Voltaic - NonPrescriptive | Utility | 4 | 0 |
| Commercial Solar/Photo Voltaic - NonPrescriptive | Utility | 3 | 0 |
| Commercial Solar/Photo Voltaic - Ground Mount | Utility | 1 | 0 |
| Reservoir | Utility | 1 | 0 |

Kept classes are what Map 1 draws: "Residential" rows then go through the Residential gate (`HS.residentialActivity`), which drops routine permit types (accessory structure, alteration, deck, patio) and keeps new dwellings. Kept but not drawn is intentional: a county that publishes these must not silently lose them.

## Judgement calls to confirm

- Solar: rooftop prescriptive types dropped; ground mount, non-prescriptive and "Solar/Photovoltaic Install" (32 window rows, roof or ground not stated) kept as Utility.
- Tower, Reservoir: Utility (as the older entry). Blasting, Timber Harvest, Demolition, Grading: Development.
- Septic reviews, Safety permits and inspections, Fire code and alarm/sprinkler work, signs, fences, re-roof/window/siding, Project/Plan Revision, Title Elimination, "Reissued after Expiration", Fireworks Display and the two Commercial pre-application types are dropped.
- "Manufactured Home Park/Replacement" is kept as Residential and is NOT in the Residential gate family rule (no window rows).

## Status vocabulary (founder, 2026-12-05) against the 17 spellings in the file

| Status | all rows | window | bucket |
|---|---:|---:|---|
| CLOSED | 35,020 | 3,697 | operating |
| EXPIRED WITH INSPECTIONS PENDING | 6,930 | 0 | exclude |
| ISSUED | 4,731 | 2,829 | approved |
| EXPIRED | 2,352 | 14 | exclude |
| APPLICANT CANCELLED | 345 | 5 | exclude |
| CANCELLED | 220 | 41 | exclude |
| FEES REFUNDED | 65 | 0 | exclude |
| DELETED | 23 | 0 | exclude (not in the founder list: proposed, confirm) |
| FINALED | 20 | 9 | operating |
| OTHER REQ'S NEED TO BE ADDRESSED | 5 | 3 | NOT IN THE FOUNDER LIST: run would fail on it; confirm |
| MEETING CONCLUDED | 3 | 1 | NOT IN THE FOUNDER LIST: run would fail on it; confirm |
| NOT SUBMITTED | 2 | 0 | NOT IN THE FOUNDER LIST: run would fail on it; confirm |
| READY TO ISSUE | 2 | 0 | approved |
| DENIED | 2 | 0 | NOT IN THE FOUNDER LIST: run would fail on it; confirm |
| IN PROCESS | 2 | 2 | proposed |
| APPROVED NOT ISSUED | 1 | 0 | excluded, counts logged |
| REISSUED | 1 | 0 | excluded, counts logged |

## Founder rulings, 2026-12-05 (final include_types: 59 of 108)

- Dropped from the allowlist after review: Demolition (108 window rows), Grading (27), Blasting (7), Solar/Photovoltaic Install (32), and every other grading or land-clearing spelling: Grading - Residential (13), Grading - Commercial (10), Commercial Grading (0), Residential Grading (0), Timber Harvest (0). 49 spellings are dropped in all; the CSV still carries every window row, so any type can be re-added in the registry entry.
- Kept: Tower (3), Residential Miscellaneous (156), Residential Multi Use Plan (29), Residential Relocation (1), Residential Retaining Wall (1); the Residential gate filters them.
- Status: DENIED goes to the `denied` bucket (the 7.05 decision-history contract); the other 11 excluded statuses stay excluded.
