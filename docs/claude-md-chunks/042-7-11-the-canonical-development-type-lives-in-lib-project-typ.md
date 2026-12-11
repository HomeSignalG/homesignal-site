<!-- CLAUDE.md lines 3701-3756 | piece 042-7-11-the-canonical-development-type-lives-in-lib-project-typ | chunk 1 of 1 -->
## 7.11 THE CANONICAL DEVELOPMENT TYPE LIVES IN `lib/project-type.js` — ONE CLASSIFIER, NO MAP RUNTIME (2026-09-24)

**What kind of development a record is** — Data center / Industrial / Residential / Roads &
infrastructure / Commercial / Civic & public / Other project — is decided in exactly one place:
`lib/project-type.js` (`CATEGORY_REGISTRY`, every precedence rule, `HS.classifyProjectType`).
It was **moved verbatim** out of `lib/map.js`, which now binds it from `HS.projectType` and
**throws on load** if the module is absent.

```
HS.classifyProjectType (lib/project-type.js)
   ├── HS.resolveMarker (lib/map.js) → Map 1 marker + PROJECT TYPE filter → MAPS evidence.visual.type_key
   └── HS.canonicalProjectType (lib/project-type.js) → ZIP page Development & Growth Type badge
```

- **Load order:** `lib/project-type.js` BEFORE `lib/map.js` on every page, test and harness.
  `test/project-type-authority.test.mjs` §6 checks the pages; the throw catches the rest.
- **The ZIP hosts load the Type module and NO map runtime** (`test/zcta-boundary-reader.test.mjs`
  §5a + §5a2). Pure domain logic may go on a public ZIP page; drawing, placement, geography,
  qualification and network code may not.
- **`HS.canonicalProjectType(app_projects row)` → `{ typeKey, label }`** is the entry point for any
  surface that shows a Type without drawing it. Its input projection is Map 1 ZIP mode's
  (`type`, `name`; **not** `type_raw`), and it equals the ZIP-mode chain on the whole committed
  class vocabulary. The label is the REGISTRY label — `resolveMarker().typeLabel` echoes the
  source string ("Civic/Public") and is not a Type vocabulary.
- **Type is not membership.** Whether Map 1 DRAWS a record (ZIP geography, the residential
  qualification gate) is a separate question; `canonicalProjectType` never asks it.
- **The Development & Growth "On the record" line still states the SOURCE type** (`lib/data.js`
  `factualSowhat`, raw `p.type`), deliberately. Pennhurst Data Centers reads `[DATA CENTER]`
  beside "On the record: Industrial · proposed". Collapsing the two is a separate decision.
- **Known and unchanged:** MAPS (`lib/maps-social-theme.js markerItemFor`) passes `type_raw` to the
  classifier and Map 1 ZIP mode does not, so a record whose only data-centre statement is
  `type_raw` is `datacenter` to MAPS and `industrial` to Map 1 (1 row in the 237,548-row parity
  corpus). The KEYWORD rule `typeKey: 'utility'` is not a registry key, so such a record has no Type
  bucket on Map 1 and no badge (1 row). Both predate the extraction.

### 7.11a The FACILITY identity lives there too — and it is not a Development Type (2026-09-24)

A regulated (EPA FRS) facility's badge on the ZIP page's **Regulated facilities nearby** cards
(⚠️ those cards are retired 2026-09-25 — see *WHAT'S CHANGING IS DEVELOPMENT · GOVERNMENT ·
LOCAL NEWS*; `HS.facTypeBadge` / `HS.facLifecycleLabel` remain as the shared helpers)
is Map 1's facility identity, decided once by `facilityIdentity` in `lib/project-type.js` (moved
verbatim out of `resolveMarker`; `resolveMarker` now calls it):

1. **DUAL** — the record's own CLASS field states a data centre → `datacenter` ("Data center").
2. **OVERLAY** — the class field maps a project Type (founder Overlay-on-Type, 2026-09-07):
   `industrial`/`logistics` → Industrial, `energy` → Roads & infrastructure.
3. **PLAIN** — nothing classifiable → `facility`, "Regulated facility" — the regulatory RECORD
   KIND, excluded from the Type filter keys. It is not a Development Type.

**Class field only — never the facility name, never the status.** "Operating" on those cards is
a literal lifecycle word in the template; the badge beside it is what kind of record it is.
`HS.canonicalFacilityType(row)` projects the `app_projects` facility row's `type` onto Map 1's
`layer` (the same value on the same registry_id: 73/73 matched, 0 differing, 2026-09-24).
**Membership is separate and still differs:** the ZIP page lists `app_projects` facility rows,
Map 1 draws only ZIP-member points from `zip_mode_report_sites` (e.g. 122 vs 73 in four ZIPs).

<!-- END chunk 1 of 1 of piece 042-7-11-the-canonical-development-type-lives-in-lib-project-typ | last chunk of this piece -->
