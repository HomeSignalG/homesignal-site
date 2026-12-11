<!-- CLAUDE.md lines 4079-4228 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 1 of 13 -->
## 7.1 EPA / REGULATORY IS A SEPARATE DATA PLANE FROM CORE MAP 1 PROJECTS ⚖️ FOUNDER DECISION (2026-09-07)

**Map 1 has TWO INDEPENDENT DATA PLANES.** The **core project plane** (project records, ZIP
coverage, Type, Lifecycle Status, location, source/evidence, detail, refresh + completion logic)
is REQUIRED. The **regulatory overlay plane** (EPA/FRS facilities, EPA-linked state/local/tribal/
federal records, purple `R` markers, regulatory freshness and refresh) is an OPTIONAL contextual
layer. The core plane must function fully when EPA is unavailable, empty, wrong, replaced, or
removed entirely.

⚖️ **DISPLAY LANGUAGE — OVERLAY ON TYPE, GLOBAL (founder, 2026-09-07, reversing the
keep-purple pin).** This is **every Map 1**, not a ZIP or a pin. `HS.resolveMarker` is
the sole pin authority for all ~12,722 ZIP reports, address mode, 2D / 3D aerial /
satellite, and the dashboard preview. Regulatory is an **overlay**, never the pin.

An EPA/FRS record whose **class fields** (`type` / `use_type` / `layer` / `category`)
map a project Type draws that **Type shape + operating/lifecycle colour**, with a
**purple R** on the Type pin. Turning Regulatory **OFF** drops the R and **leaves the
Type pin** (membership is `[typeKey, 'facility']`). Unmapped EPA (no classifiable class
field; FALLBACK:other / TERMINAL_NEUTRAL) stay a **purple square, no letter** — and under
the 2026-09-15 ruling below they have no base pin at all, because they match no Type.

⚖️ **REGULATORY IS ALWAYS AN INDEPENDENT VISUAL OVERLAY — FOUNDER RULING 2026-09-15.
It never decides whether a base pin exists.** Stated as the code, because this is the one
place a future session will be tempted to "simplify":

```js
basePinVisible          = recordIsInCurrentLoadedGeographicView
                          && recordMatchesAtLeastOneSelectedType;
regulatoryOverlayVisible = basePinVisible && regulatoryOverlayEnabled
                          && recordHasRegulatoryStatus;
```

Regulatory is **not** a Type, **not** a Type filter, **not** a status filter controlling
marker membership, **not** a condition that can remove / hide / count / classify /
suppress / render a base Type pin, and **not** a condition that can hide, disable, remove
or change the count of a Type chip. The seven Type chips always render, always clickable,
even at zero matches.

- **Reg ON → OFF** removes the R annotation only; **every base pin stays**, same shape,
  same colour, same count.
- **Reg OFF → ON** adds the R annotation only; **no new pin appears**.
- **Type ON → OFF** removes that Type's pins in **both** switch states, identically.

**`HS.categoryVisible` is where this lives, and the regulatory key is now ABSENT from it**
— it filters the membership set down to its Type keys and asks only the Type row. ⛔ **Do
not reintroduce `facility` there in any form**, flat any-of or special limb;
`test/map1-regulatory-not-a-type-bypass.test.mjs` §6 refuses the flat any-of by name, and
§3/§4 refuse the two limbs the superseded three-case rule carried.

**Membership is UNCHANGED** — still `[typeKey, 'facility']`, still one record → one
marker. What moved is which dimension ADMITS the record, never what it IS.

⚠️ **An untyped EPA record (`['facility']` alone — the standalone purple square) therefore
has NO base pin in any switch state.** Measured before shipping so the change is known to
cost nothing: **0 of 216,405 production facility records are untyped** (industrial 154,512
· energy 37,281 · logistics 23,868 · datacenter 744), so that shape is a contract guard,
not a live population.

*The dated measurements that produced this ruling stand as the receipt:* `facility` had
been an EXISTENCE GRANT outranking the Type row, reported twice from live ZIP pages — with
**Data center** the only Type checked, 78617 drew **30** pins and 75009 drew **27**, and
**not one of the 57 was a data centre**. They were EPA industrial/energy records
(`CONCRETE BATCH PLANT CELINA`, `CELINA HOT MIX PLANT`, `SANDHILL POWER PLANT`) drawn with
the Industrial triangle the resident had just unchecked; turning Regulatory off then
emptied the map, which is what "regulatory hides my data centers" looked like. Full
before/after matrix on both ZIPs: `docs/map1-regulatory-type-bypass-2026-09-15.md`.

🛑 **SUPERSEDED — the interim "three cases" rule (#1218, merged `f680eba`, same day).** It
kept two limbs where Regulatory could still decide a base pin: it could REMOVE one (an
untyped record with the switch off) and it could RENDER one (typed EPA records when no
Type was selected, the *"turn OFF every Map 1 type except EPA"* scenario). Both are gone.
Evidence on 542 real 78617 records after the fix: Reg ON→OFF with all types on **542 →
542**; Industrial only **53 → 53**; Data center only + Reg ON **0 pins**; no Type selected
+ Reg ON **0 pins**. The assertions that moved with it are in the seven test files this
change touches — `map1-dual-identity.browser` §4 now asserts an empty map rather than the
old acceptance scenario.

📌 **STILL OPEN, measured and deliberately NOT fixed here: regulatory is STILL a STATUS
bucket.** `STATUS_FILTER_KEYS` contains `'facility'`, and `resolveMarker` stamps
`statusKey:'facility'` / `statusLabel:'Regulated facility'` on every facility branch while
the same object says `lifecycle:'operating'` — two contradictory status answers per record,
already frozen into **29 of 66** rows of `test/fixtures/delvalle-golden/expected.json` as
`popup_lifecycle: "Regulated facility"`. **Zero resident-visible effect today** (no
production surface reads `statusLabel` or `HS.statusVisible`; the page's status dimension
reads `mk.lifecycle` via `bucketOf`, and unchecking "Operating now" correctly removes all 30
EPA pins on 78617), so it is latent. Fixing it regenerates the golden baseline — a separate
unit, not to be bundled with a resident-visible filter change.

Logistics (`LAYER_EXACT`) maps to **Industrial**, not Commercial: that is how
**DE-ANDA TRUCKING** (`type: 'logistics'`) lands on the Industrial chip. It is an
example of the global rule, not a special case. Classification is class-fields-only —
the name is not a Type.

**Considered and rejected as #1121 wrote it:** overlay-on-Type with
`categories: ['facility']` only, so toggle OFF **removed the pin**. That membership
was the defect; the Type-shape + R language is now the ruling. Do not revive
facility-only membership. Dual-identity data centres are unchanged
(`[datacenter, facility]`, octagon + R).

**PHASE 1 IS SHIPPED (A + B). PHASE 2 IS NOT — and the difference matters.**

### ✅ Phase 1A — the EPA recovery path can no longer control the core cron
`epa_recovery_proof_check()` paused `dev-reports-rolling-refresh` (jobid 14, the NATIONAL core
project refresh) when ONE ZIP's EPA facility count came back short, and `epa_recovery_step2()`
refused to resume it until EPA was healthy. Both `cron.alter_job` calls are gone; a **DB
assertion refuses any `epa_*` function that can mutate a cron job**. EPA-only recovery work is
untouched — step2 still refuses to fire the proof while EPA is failing, and
`epa_recovery_repair()` still raises without a passed proof.
SQL of record: `docs/epa-decouple-phase1a-core-cron-switch.sql`.

### ✅ Phase 1B — the core write no longer rides on the EPA write
ONE `update development_reports` set `sites`, `counts` and `refreshed_at` together with the EPA
guard in its WHERE clause, so **refusing the regulatory half refused the core half**. Step (d) now
composes two planes independently. SQL of record: `docs/epa-decouple-phase1b-split-write.sql`.

- 🔑 **THE DISCRIMINATOR IS `x ? 'registry_id'`, and it was proven in BOTH directions before use.**
  Across ALL 3,515,892 stored sites, three independent tests agree with **ZERO disagreements**:
  has-a-`registry_id`-key (215,398), `relevance is null` (215,398), `src` starts with `EPA FRS`.
  On 359 live payloads the registry_id count **equals `counts.facilities` on 359 of 359**, so the
  split REPRODUCES the engine's number rather than recomputing it. Control: 3,300,494 non-facility
  sites, so the zero means something.
- ⚠️ **THE REFUSAL SEMANTICS ARE NOT RELAXED — only its BLAST RADIUS changed.** A failed or
  untrustworthy EPA read still never overwrites a stored facility layer with zero. When it fires,
  stored facility sites and count carry forward verbatim, `facilities_unavailable` still reports
  the count as UNKNOWN rather than 0, and the overlay clock does not advance.
- 🆕 **`development_reports.facilities_refreshed_at`** exists because the split created a NEW
  honesty gap: core now advances while EPA is down, so a shared timestamp would have started
  claiming the facility layer was refreshed when it was not. Backfilled to `refreshed_at`, the
  correct historical value (before the split the planes could only move together).
- **The old combined-zero guard is SUBSUMED, not dropped** — `cachedDev>0` → CORE GUARD 2 fires;
  `cachedDev=0` → the core write is 0-over-0 and the facility half is caught by the EPA refusal.
  Both limbs are pinned; removing either fails `test/dev-refresh-plane-split.test.mjs`.

### What it was costing, measured live during a real FRS outage (2026-09-07)
Both probes were failing (429 / peer-reset) while the audit ran, so this is measured, not modelled:
**51 ZIP refreshes refused in ONE HOUR, 46 of them holding project data, 6,532 core project
records fetched from first-party permit sources and discarded.** Structural exposure: **11,565 of
12,722 cached reports (90.9%)** carry `counts.facilities > 0`; 10,344 also carry projects. The
refusal also froze `refreshed_at`, so **2,533 of the 2,563** rows attempted-but-not-written in 48h
carried cached facilities — EPA outages were rendering as core staleness.

### Verified after apply (one `dev_refresh_collect()` run, 78 rows written)
Cohort frozen beforehand in `public.epa_split_probe_20260907`. **26 EPA-refused → all 26 advanced
their CORE plane (was 0), all 26 held the overlay clock, all 26 preserved facility count AND sites
exactly, 0 zeroed.** 52 wrote both planes. **2 core-blocked** (22192, 22307 — `ArcGIS error: Token
Required`, protecting 373→33 and 40→21, `epa_refused` FALSE on both, so the core guard fires
independently of EPA). 26+52+2 = 80; 26+52 = 78 = rows written. Exact. Table-wide after:
`counts.facilities` ≠ stored facility-site count on **0 of 12,722**; overlay clock ahead of core on
**0**; legitimately behind on **32** (the split, visible in the data).

<!-- END chunk 1 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
