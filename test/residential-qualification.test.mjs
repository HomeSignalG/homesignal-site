// RESIDENTIAL DEVELOPMENT QUALIFICATION — the founder rule of 2026-09-05, pinned.
//
//   Map 1 Residential = meaningful NEW residential development.
//   It is NOT routine work on an existing residential property.
//
// Every string below is VERBATIM from production `app_projects` (pulled 2026-09-05) unless
// marked "adversarial". The adversarial ones are the cases that broke an earlier draft of the
// rule and would silently come back without a test.
//
// These drive the REAL SHIPPED PATH — project row -> zipAuthSiteFromMarker -> trackerSiteItem
// -> resolveMarker — not a convenient approximation. The previous audit produced a false
// lifecycle defect by calling resolveMarker directly, so the page's own call shape is the only
// one asserted here.
//
// Run: node test/residential-qualification.test.mjs
import { readFileSync } from 'node:fs';
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };

global.window = { HS: {} };
await import('../lib/templates.js');
await import('../lib/project-type.js');
await import('../lib/map.js');
await import('../lib/residential-qualify.js');
await import('../lib/n5-radius.js');
await import('../lib/zip-authoritative.js');
const HS = global.window.HS;

// The real page path: one app_projects row + one authoritative marker -> a Map 1 site or null.
const MARKER = { project_ref: 'k', marker_seq: 1, lat: 38.9, lng: -77.5, marker_rule: 'POINT_AUTHORITATIVE' };
function site(p) {
  return HS.zipAuthSiteFromMarker(MARKER, Object.assign(
    { source_key: 'k', project_ref: 'k', status: 'Approved', source_ref: 'https://example.gov/r/1' }, p));
}
const shown = (p) => site(p) !== null;
const verdict = (p) => HS.residentialActivity(p).verdict;

// ── CLASS 1 — TRADE PERMITS ARE EXCLUDED ──────────────────────────────────────────────
ok(!shown({ type: 'Residential', type_raw: 'HVAC Residential', name: 'HVAC Residential 6131 SHOOTING STAR DR' }),
  '1: HVAC Residential is excluded');
ok(!shown({ type: 'Residential', type_raw: 'PLUMBING RESIDENTIAL', name: 'PLUMBING RESIDENTIAL 4410 S 3RD ST' }),
  '2: residential plumbing is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Electrical Residential', name: 'Electrical Residential 2201 W BROADWAY' }),
  '3: residential electrical is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Mechanical - Residential', name: 'Mechanical - Residential 900 E MAIN' }),
  '4: residential mechanical is excluded');
ok(!shown({ type: 'Residential', type_raw: 'APARTMENT COMPLEX', name: 'PLU 315 S ROCK ST U-601' }),
  '5: plumbing at an apartment complex is excluded (building type is not activity type)');
ok(!shown({ type: 'Residential', type_raw: 'APARTMENT COMPLEX', name: 'ELE 1500 S BROADWAY ST' }),
  '6: electrical at an apartment complex is excluded');
ok(!shown({ type: 'Residential', type_raw: 'NHC Residential Trade Permit', name: 'NHC Residential Trade Permit QUEEN' }),
  '6b: a source that maps its own trade permit to Residential is still excluded');

// ── CLASS 2 — ALTERATION / ACCESSORY / MAINTENANCE ARE EXCLUDED ───────────────────────
ok(!shown({ type: 'Residential', type_raw: 'Renovations/Remodels', name: 'Renovations/Remodels 204 SF remodel converting the existing single car garage bay' }),
  '7: an ordinary remodel is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Residential', name: 'Reroof existing single family dwelling' }),
  '8: a reroof is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Res', name: 'Res Replace 2 windows same size' }),
  '9: maintenance/replacement is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Deck', name: 'Building (Residential) 11513 W 115TH ST' }),
  '9b: a deck permit is excluded');
ok(!shown({ type: 'Residential', type_raw: 'Residential', name: 'ADDITION AND ALTERATION' }),
  '9c: an addition/alteration is excluded');

// ── CLASSES 5 & 6 — GENUINE DEVELOPMENT QUALIFIES ────────────────────────────────────
ok(shown({ type: 'Residential', type_raw: 'Residential', name: 'PIONEER CROSSING EAST RESIDENTIAL SUBDIVISION PHASE 2' }),
  '10: a residential subdivision qualifies');
ok(shown({ type: 'Residential', type_raw: 'Site Dev Residential', name: 'Site Dev Residential OAKMONT PARK' }),
  '10b: a residential site development case qualifies');
ok(shown({ type: 'Residential', type_raw: 'Residential', name: 'NEW CONSTRUCTION 40 UNIT APARTMENT BUILDING' }),
  '11: genuine new multifamily construction qualifies');
ok(shown({ type: 'Residential', type_raw: 'RES', name: 'NEW New construction custom home' }),
  '12: genuine new single-family construction can qualify');

// ── CLASS 4 — GENERIC `Residential` FAILS CONSERVATIVELY ─────────────────────────────
ok(!shown({ type: 'Residential', type_raw: 'Residential', name: 'Residential 1009 SHARRON CREEK DR 28470' }),
  '13: generic Residential + an address alone does not qualify');
ok(!shown({ type: 'Residential', type_raw: 'SINGLE-FAMILY DETACHED', name: 'SINGLE-FAMILY DETACHED 23445 MORNING WALK DR' }),
  '14: a dwelling-TYPE label with no activity evidence fails conservatively');
ok(verdict({ type_raw: 'Residential Building', name: 'Residential Building 2317 S Red Oak Ave' }) === 'UNRESOLVED',
  '14b: no activity evidence is UNRESOLVED, never guessed into DEVELOPMENT');

// ── PRECEDENCE — STRONG NEGATIVE ACTIVITY OUTRANKS WEAK RESIDENTIAL-USE KEYWORDS ─────
ok(!shown({ type: 'Residential', type_raw: 'Residential', name: 'Residential Alteration' }),
  '15: "Residential Alteration" — the routine activity outranks the word "Residential"');
ok(verdict({ registry_id: 'dekalb-county-building-permits', type_raw: 'New Homes',
             name: 'Repairs to Existing Structure 1188 DRUID WALK' }) === 'ROUTINE',
  '15b: the WORK-TYPE column outranks the OCCUPANCY column (adversarial: DeKalb)');

// ── JACKSON COUNTY OR: PERMITTYPE is only Residential, the work is in the description (Oregon Phase 1, 2026-12-03) ─
const JK = 'jackson-county-or-building-permits';
for (const nm of ['Residential 3 BEDROOM 2 BATHROOM INITIAL DWELLING WITH ATTACHED GARAGE',
                  'Residential 27 X 48 3 BEDROOM 2 BATHROOM REPLACEMENT MANUFACTURED DWELLING',
                  'Residential 4 BEDROOM 2 BATH REPLACEMENT DWELLING WITH ATTACHED GARAGE',
                  'Residential 2 BEDROOM 2 BATHROOM INITIAL ADU WITH ATTACHED GARAGE',
                  'Residential 27 X 52 3 BEDROOM 2 BATH INITIAL MANUFACTURED DWELLING']) {
  ok(verdict({ registry_id: JK, type_raw: 'Residential', name: nm }) === 'DEVELOPMENT', '16a: Jackson new or replacement dwelling qualifies: ' + nm);
}
for (const nm of ['Residential New 200 amp service and 30 circuits for new shop.',
                  'Residential NEW PRESCRIPTIVE PV SYSTEM: 24.640 KWP ON ROOF OF EXISTING DWELLING',
                  'Residential New septic pump system FOR MANUFACTURED DWELLING',
                  'Residential NEW SEWER LINE INSTALL',
                  'Residential FIRE SPRINKLER SYSTEM FOR INITIAL DWELLING',
                  'Residential AWNING FOR REPLACEMENT MANUFACTURED DWELLING',
                  'Residential TEMP POWER FOR NEW DWELLING',
                  'Residential NEW PANEL FOR 27 X 48 3 BEDROOM 2 BATHROOM REPLACEMENT MANUFACTURED DWELLING',
                  'Residential new wood stove IN DWELLING']) {
  ok(verdict({ registry_id: JK, type_raw: 'Residential', name: nm }) === 'ROUTINE', '16b: Jackson trade or add-on work is not a dwelling: ' + nm);
}
// KNOWN MISS, stated rather than hidden: a real new-house permit that also names its electrical service reads as trade work.
ok(verdict({ registry_id: JK, type_raw: 'Residential', name: 'Residential New house with 400 Amp Service (439-25-002338-DWL)' }) === 'ROUTINE',
  '16d: known miss: "New house with 400 Amp Service" is read as trade work (1 row in the 2026-12-03 export)');
ok(verdict({ registry_id: 'some-other-county', type_raw: 'Residential', name: 'Residential 3 BEDROOM 2 BATHROOM INITIAL DWELLING WITH ATTACHED GARAGE' }) !== 'DEVELOPMENT',
  '16c: the Jackson name rules are keyed on the registry id, not on the words');
// ── SALEM OR: the class field names the dwelling (founder 2026-12-03, Oregon Phase 1) ─
for (const [tr, nm] of [['Single Family', 'Single Family 976 CHURCH ST NE'], ['Duplex', 'Duplex 551 BROWNING AV SE'],
    ['Triplex/Quadplex', 'Triplex/Quadplex 2751 WILMAR LN NW'], ['Multi Family', 'Multi Family 5502 LUNAR ST NE'],
    ['Multi Family Phased', 'Multi Family Phased 5518 LUNAR ST NE'], ['Accessory Dwelling Unit', 'Accessory Dwelling Unit 1485 BARNES AV SE UNIT A'],
    ['Manufactured Dwelling', 'Manufactured Dwelling 1652 WILTSEY RD SE SPC 12']]) {
  ok(verdict({ registry_id: 'salem-structure-permits', type_raw: tr, name: nm }) === 'DEVELOPMENT', '15c: Salem "' + tr + '" is a dwelling being built');
}
ok(verdict({ registry_id: 'salem-structure-permits', type_raw: 'Single Family', name: 'Single Family 2335 ELECTRIC ST SE' }) === 'ROUTINE',
  '15d: known miss, accepted by the founder 2026-12-03: a routine word anywhere outranks the Salem class rule, so "Single Family 2335 ELECTRIC ST SE" is read as routine (no street-name handling)');
ok(verdict({ registry_id: 'some-other-city', type_raw: 'Single Family', name: 'Single Family 976 CHURCH ST NE' }) !== 'DEVELOPMENT',
  '15e: the Salem rule is keyed on the registry id, not on the words');

// ── PORTLAND COMMERCIAL CONSTRUCTION: the occupancy names the dwelling building; the layer is new construction only (founder 2026-12-04) ─
const PDX = 'portland-commercial-construction-permits';
const PDX_T = 'Apartments/Condos (3 or more units)';
for (const [tr, d] of [[PDX_T, 'PDOX PS - NEW 31 UNIT APARTMENT BUILDING - W/21-081017/21-MT'],
                       [PDX_T, 'SINGLE PDF - NEW 3 STORY APARTMENT BUILDING WITH 9 UNITS.'],
                       [PDX_T, 'New 5-story 25-unit apartment bldg. and associated site work. w/20-217527-MT, 20-217530-CO'],
                       [PDX_T, 'PEACEFUL VILLA - SOUTH BLDG #1 - New 4 story, 117-unit affordable housing building with community room'],
                       [PDX_T, 'SINGLE PDF - NEW APARTMENT BUILDING WITH 4 UNITS.'],
                       ['Rowhouse (3 or more units)', 'NEW ROWHOUSE UNIT 1 OF 4-PLEX MIRROR OF UNIT 4'],
                       ['Special Residential', 'NEW GROUP HOME BUILDING']]) {
  ok(verdict({ registry_id: PDX, type_raw: tr, name: tr + ' ' + d }) === 'DEVELOPMENT', '17a: Portland new dwelling building qualifies: ' + d.slice(0, 60));
}
// the connector caps a title at 120 characters, so the real name of FOLDERKEY 5030572 ends before its "rooftop solar" and the building qualifies
ok(verdict({ registry_id: PDX, type_raw: PDX_T, name: "Apartments/Condos (3 or more units) JAMII COURT APTS - New 5 story, 96-unit affordable housing building with rooftop sol" }) === 'DEVELOPMENT', '17a2: a real 120-character-capped name (JAMII COURT, 96 units) qualifies');
ok(verdict({ registry_id: PDX, type_raw: PDX_T, name: PDX_T + ' SINGLE PDF - NEW ORNAMENTAL METAL FENCE AND GATE.' }) === 'ROUTINE',
  '17b: a fence on an apartment-typed permit stays routine (FOLDERKEY 4994412)');
// KNOWN MISS, accepted by the founder 2026-12-04, same class as the Salem ELECTRIC ST row: a routine word anywhere outranks the family rule.
ok(verdict({ registry_id: PDX, type_raw: PDX_T, name: PDX_T + ' PATH HOME APARTMENTS -**9/22/26 UPDATED - SOLAR and BESS SEPARATE PERMITS** 4-story 38-unit affordable multi-family' }) === 'ROUTINE',
  '17c: known miss, accepted by the founder 2026-12-04: "PATH HOME APARTMENTS ... SOLAR and BESS SEPARATE PERMITS" (FOLDERKEY 5253718, a 38-unit building) reads routine because of "solar"');
ok(verdict({ registry_id: 'some-other-city', type_raw: PDX_T, name: PDX_T + ' PDOX PS - NEW 31 UNIT APARTMENT BUILDING' }) !== 'DEVELOPMENT',
  '17d: the Portland rule is keyed on the registry id, not on the words');
// KNOWN FALSE POSITIVE, outside the 730-day window (FOLDERKEY 2590449): a foundation permit on an apartment-typed record is kept.
ok(verdict({ registry_id: PDX, type_raw: PDX_T, name: PDX_T + ' UNDERPIN EAST WALL WITH HELICAL ANCHORS AS PART OF LANE BUILDING PROJECT 06-125618CO' }) === 'DEVELOPMENT',
  '17e: known false positive (outside the window): "UNDERPIN EAST WALL WITH HELICAL ANCHORS" is kept');
// KNOWN ORDERING ISSUE, out of scope (shared vocabulary untouched): older dwellings with a routine word are dropped.
ok(verdict({ registry_id: PDX, type_raw: PDX_T, name: PDX_T + ' NEW 23 UNIT CONDOMINIUMS OVER PARKING GARAGE' }) === 'ROUTINE',
  '17f: known routine-word ordering issue: "NEW 23 UNIT CONDOMINIUMS OVER PARKING GARAGE" reads routine because of "garage"');

// ── EXCLUDED RECORDS CANNOT RE-ENTER, AND ARE NOT RETYPED ────────────────────────────
// lib/map.js NAME_RULES matches a bare /residential/, so without the gate running BEFORE
// type resolution these would be readmitted as Residential by their own names.
const hvac = { type: 'Residential', type_raw: 'HVAC Residential', name: 'HVAC Residential 6131 SHOOTING STAR DR' };
ok(HS.resolveMarker({ type: 'Residential', use_type: 'Residential', name: hvac.name }).typeKey === 'residential',
  '16a: control — the classifier alone WOULD call the excluded record Residential');
ok(site(hvac) === null, '16b: the gate drops it before the classifier can readmit it');
ok(site(hvac) === null && HS.residentialActivity(hvac).verdict === 'ROUTINE',
  '17: an excluded record becomes NO Map 1 object — it is never relabelled Development or other');

// ── RETAINED RESIDENTIAL KEEPS THE EXISTING VISUAL CONTRACT ──────────────────────────
const keeper = { type: 'Residential', type_raw: 'Residential', name: 'NEW CONSTRUCTION 40 UNIT APARTMENT BUILDING' };
const km = HS.resolveTrackerMarker(site(keeper));
ok(km.typeKey === 'residential' && km.shape === 'pentagon' && km.legendLabel === 'Residential',
  '18: retained Residential resolves to the pentagon');
ok(HS.resolveTrackerMarker(site(Object.assign({}, keeper, { status: 'Proposed' }))).shape === 'pentagon'
  && HS.resolveTrackerMarker(site(Object.assign({}, keeper, { status: 'Operating' }))).shape === 'pentagon',
  '19: shape stays TYPE-driven — Stage does not change it');
ok(HS.resolveTrackerMarker(site(Object.assign({}, keeper, { status: 'Proposed' }))).color === HS.LIFECYCLE_HEX.proposed
  && HS.resolveTrackerMarker(site(Object.assign({}, keeper, { status: 'Operating' }))).color === HS.LIFECYCLE_HEX.operating,
  '20: colour stays STAGE-driven');
const unk = HS.resolveTrackerMarker(site(Object.assign({}, keeper, { status: null })));
ok(unk.color === HS.LIFECYCLE_HEX.unknown && unk.statusLabel === 'Lifecycle unknown',
  '21: an unknown lifecycle stays honestly unknown, never guessed to Operating');

// ── OTHER MAP TYPES ARE UNTOUCHED ────────────────────────────────────────────────────
ok(shown({ type: 'Commercial', type_raw: 'Commercial', name: 'HVAC replacement at 100 Main St' }),
  '22a: a COMMERCIAL trade permit is untouched — this gate only scopes Residential');
ok(shown({ type: 'data center', type_raw: 'Data Center', name: 'Data center electrical upgrade' }),
  '22b: Data center is untouched');
ok(shown({ type: 'Roads & infrastructure', type_raw: 'Utility', name: 'Water main repair' }),
  '22c: Roads & infrastructure is untouched');
ok(HS.resolveMarker({ _facility: true, name: 'X' }).categoryKey === 'facility',
  '22d: Regulated facility is untouched');

// ── RAIL / COUNT SEMANTICS ───────────────────────────────────────────────────────────
const payload = {
  status: HS.ZIP_AUTH_COMPLETE,
  projects: [
    { project_ref: 'a', source_key: 'a', type: 'Residential', type_raw: 'HVAC Residential', name: 'HVAC Residential 1 A ST', status: 'Operating', source_ref: 'u' },
    { project_ref: 'b', source_key: 'b', type: 'Residential', type_raw: 'Residential', name: 'NEW CONSTRUCTION 12 UNIT TOWNHOMES', status: 'Approved', source_ref: 'u' }
  ],
  markers: [
    { project_ref: 'a', marker_seq: 1, lat: 1, lng: 2, marker_rule: 'POINT_AUTHORITATIVE' },
    { project_ref: 'b', marker_seq: 1, lat: 1, lng: 2, marker_rule: 'POINT_AUTHORITATIVE' }
  ]
};
const sites = HS.zipAuthSitesFrom(payload);
ok(sites.length === 1 && HS.zipAuthProjectCount(sites) === 1,
  '23: the rail counts 1, not 2 — a non-qualifying record is not a project');
ok(/^1 project across the whole of ZIP 20148/.test(HS.zipAuthNote(payload, '20148', sites)),
  '23b: the ZIP note states the qualifying count, so map and count agree');

// ── ADDRESS MODE MAKES THE SAME DECISION AS ZIP MODE ─────────────────────────────────
const row = { source_key: 'a', feature_id: 'f1', marker_lat: 1, marker_lng: 2, distance_mi: 0.4 };
ok(HS.n5SiteFromRow(row, { source_key: 'a', type: 'Residential', type_raw: 'HVAC Residential', name: 'HVAC Residential 1 A ST', status: 'Operating', source_ref: 'u' }) === null,
  '24a: address mode excludes the same record ZIP mode excludes');
ok(HS.n5SiteFromRow(row, { source_key: 'b', type: 'Residential', type_raw: 'Residential', name: 'NEW CONSTRUCTION 12 UNIT TOWNHOMES', status: 'Approved', source_ref: 'u' }) !== null,
  '24b: address mode retains the same record ZIP mode retains');

// ── ADVERSARIAL: the cases that broke earlier drafts ─────────────────────────────────
ok(verdict({ type_raw: 'Residential', name: 'NEW HOPE RD' }) === 'UNRESOLVED',
  'A1: adversarial — a street starting "NEW" is not a development (weak head needs its own noun)');
ok(verdict({ type_raw: 'Residential', name: 'NEW CASTLE DR' }) === 'UNRESOLVED',
  'A2: adversarial — "NEW CASTLE DR" is an address, not new construction');
ok(verdict({ type_raw: 'Residential', name: 'Sundeck Lane 45' }) === 'UNRESOLVED',
  'A3: adversarial — "Sundeck" must not match the phrase " deck "');
ok(verdict({ registry_id: 'denton-county-dev-permits', type_raw: 'ADDITION TO HOUSE', name: 'ADDITION TO HOUSE SMITH' }) === 'ROUTINE',
  'A4: a family dev-type rule cannot override an explicit routine activity');
ok(verdict({ registry_id: 'denton-county-dev-permits', type_raw: 'HOUSE', name: 'HOUSE LENNAR HOMES OF TEXAS INC' }) === 'DEVELOPMENT',
  'A5: Denton PermitType=HOUSE is a new dwelling permit and qualifies');

// ── SPOKANE COUNTY WA manufactured-home placement (registry spokane-county-permits-xls) ──────────
// Strings are VERBATIM Project Description / Permit Type values from the county's permit list pulled 2026-12-04.
{
  const act = (type_raw, name) => HS.residentialActivity({ registry_id: 'spokane-county-permits-xls', type_raw, name: type_raw + ' ' + name });
  for (const [t, n] of [
    ['Residential Manufactured Home Placement', 'MANUFACTURED HOME PLACEMENT/2026 (GSL 39#)'],
    ['Residential Manufactured Home Placement', 'PLACEMENT OF A DOUBLEWIDE MANUFACTURED HOME (GSL 55#)'],
    ['Manufactured Home Placement', 'MANUFACTURED HOME PLACEMENT (GSL-39#)'],
    ['Manufactured Home Placement', 'PLACEMENT OF A DOUBLEWIDE MANUFACTURED HOME (GSL 43#)']
  ]) {
    const a = act(t, n);
    ok(a.verdict === 'DEVELOPMENT' && a.rule === 'FAMILY_TYPE_RAW', 'S1 Spokane manufactured-home placement qualifies by its permit type: ' + n.slice(0, 50) + ' (' + a.rule + ')');
  }
  // Replacement wording is the national rule's, not this entry's: the evidence names REPLACEMENT_DWELLING, never FAMILY_TYPE_RAW.
  const r = act('Residential Manufactured Home Placement', 'MANUFACTURED HOME PLACEMENT-REPLACING EXISTING MANUFACTURED HOME (GSL 39#)');
  ok(r.verdict === 'DEVELOPMENT' && r.rule === 'REPLACEMENT_DWELLING', 'S2 replacement wording is handled once, by the national rule (' + r.rule + ')');
  // The family rule runs after every routine check, so a routine-worded placement permit is not lifted by it. (Measured
  // 2026-12-04: 8 of 126 placement rows are routine-worded, e.g. "...ATTACHED PORCH AS ADU"; several of them are real
  // new or rebuilt homes, recorded in the PR as residual, not changed here.)
  const t = act('Residential Manufactured Home Placement', 'MFH PLACEMENT W/ ATTACHED PORCH AS ADU - GSL 50#');
  ok(t.verdict === 'ROUTINE' && t.rule === 'ROUTINE_ANYWHERE', 'S3 the family rule never outranks a routine check (' + t.verdict + '/' + t.rule + ')');
  // The type is exact: a park permit is not a home placement, and the same words under another registry id get no family rule.
  ok(act('Manufactured Home Park/Replacement', 'PARK').verdict !== 'DEVELOPMENT', 'S4 "Manufactured Home Park/Replacement" is not listed');
  ok(HS.residentialActivity({ registry_id: 'some-other-county', type_raw: 'Manufactured Home Placement', name: 'Manufactured Home Placement PLACEMENT OF MANUFACTURED HOME (GSL 39#)' }).verdict !== 'DEVELOPMENT', 'S5 the entry is scoped to its own registry id');
}

// ── REPLACEMENT DWELLING — national (founder 2026-12-03; own PR 2026-12-04) ───────────────
// A dwelling built to replace a dwelling is new residential development, in every county feed. Strings are
// VERBATIM production app_projects names (read 2026-12-04) or the county's own wording (Spokane WA). The roof,
// siding, window and repair jobs that share the words "replace" and "house" must NOT qualify.
{
  const verdict = (registry_id, type_raw, name) => HS.residentialActivity({ registry_id, type_raw, name }).verdict;
  const YES = [
    ['centre-county-pa-building-permits', 'Mobile Home', 'PER OWNER REPLACING HOUSE WITH NEWER HSE'],
    ['centre-county-pa-building-permits', 'Dwelling', 'Remove and Replace SFR'],
    ['centre-county-pa-building-permits', 'Dwelling', 'Replace existing mobile home with new mo'],
    ['centre-county-pa-building-permits', 'Dwelling', 'REPLACE MOBILE HOME W/ 1056SF MH'],
    ['boulder-construction-permits', 'Building Permit - Single Family Detached Dwelling', 'One-bedroom, two-bathroom primary single family replacement dwelling. First floor (1,059 sf) includes gym, stu'],
    ['montgomery-county-residential-permits', 'CONSTRUCT', 'CONSTRUCT Customer Wants To Use ePlans,Construct new SFD to replace SFD destroyed by fire, overall dimensions'],
    ['x', 'Residential', 'MANUFACTURED HOME PLACEMENT/2026 -REPLACING EXISTING MH (GSL 71#)'],
    ['x', 'Residential', 'MANUFACTURED HOME PLACEMENT-REPLACING EXISTING MANUFACTURED HOME (GSL 39#)'],
    ['x', 'Residential', 'MANUFACTURED HOME PLACEMENT-REPLACING OLD MANUFACTURED HOME/2027 (GSL 55#)'],
    ['x', 'Residential', 'REPLACE (E) MFH WITH NEW MFH IN DIFFERENT LOCATION- 39# GSL'],
    ['jackson-county-or-building-permits', 'Residential', 'Residential 4 bedroom 3.5 bathroom replacement dwelling with attached garage and covered porch']
  ];
  for (const [r, t, n] of YES) ok(verdict(r, t, n) === 'DEVELOPMENT', 'R1 replacement dwelling qualifies: ' + n.slice(0, 62));
  const NO = [
    ['hartford-building-permits', 'Residential', 'Residential Full Roof Replacement - House.  Remove existing roof shingles and replace with 10 SQ new architect'],
    ['minneapolis-ccs-permits', 'Res', 'Res Replace Dwelling Roof. Tear off old asphalt shingles, inspect flashings and repair as needed'],
    ['minneapolis-ccs-permits', 'Res', 'Res LOWER, MAIN AND 2ND FLOOR REMODEL WORKS WITH WINDOWS REPLACEMENT OF EXISTING SINGLE FAMILY HOUSE. AAJ (PRO'],
    ['baltimore-county-permits', 'Res. Permit - Alteration/Addition', 'Res. Permit - Alteration/Addition ALTERATIONS TO REPAIR/REPLACE SFD FIRE DAMAGES TO INCLUDE: ROOFING, SHEATHIN'],
    ['memphis-dpd-building-permits', 'RES', 'ALT This was a house fire.  Replacing top of house, attic framing & replacing the house back to its original c'],
    ['x', 'Residential', 'Window replacement house'],
    ['x', 'Residential', 'Replacement house siding and gutters'],
    ['x', 'Residential', 'Replacement home front door'],
    ['x', 'Residential', 'Replacement home deck'],
    ['jackson-county-or-building-permits', 'Residential', 'Residential SPACE # 18 - AWNING FOR REPLACEMENT MANUFACTURED DWELLING ** ALMEDA FIRE'],
    ['jackson-county-or-building-permits', 'Residential', 'Residential woodstove for replacement manufactured dwelling 439 24 001389 md with spark arrestor'],
    ['jackson-county-or-building-permits', 'Residential', 'Residential temp electrical service for replacement dwelling 439 25 002338 dwl'],
    ['x', 'Residential', 'Replacement dwelling partition and parcel line change']
  ];
  for (const [r, t, n] of NO) ok(verdict(r, t, n) !== 'DEVELOPMENT', 'R2 not a replacement dwelling: ' + n.slice(0, 62));
  // The class field still outranks the phrase.
  ok(verdict('x', 'Interior Remodel', 'replacement dwelling') === 'ROUTINE', 'R3 a routine class field outranks the replacement phrase');
  // The founder's Jackson rule survives the move out of the family block.
  ok(verdict('jackson-county-or-building-permits', 'Residential', 'Residential REPLACEMENT MANUFACTURED DWELLING 439 24 000697 MD') === 'DEVELOPMENT', 'R4 Jackson replacement dwelling still qualifies');
  ok(!JSON.stringify(HS.RESIDENTIAL_VOCABULARY.family_rules['jackson-county-or-building-permits'].dev_name_phrases).includes('replacement dwelling'), 'R5 the replacement phrases live in the shared gate, not the Jackson block');
  ok(HS.RESIDENTIAL_VOCABULARY.replacement_dwelling.every((p) => /^ [a-z0-9 ]+ $/.test(p)) && HS.RESIDENTIAL_VOCABULARY.replacement_veto.every((p) => /^ [a-z0-9 ]+ $/.test(p)), 'R6 every replacement phrase is space-delimited literal text (the SQL twin can carry it)');
  ok(verdict('jackson-county-or-land-use-permits', 'Zoning', 'Zoning REPLACEMENT MANUFACTURED DWELLING 439 24 000697 ZON') !== 'DEVELOPMENT', 'R7 a Zoning land-use row for a replacement dwelling is not drawn as Residential by the replacement rule');
  ok(verdict('jackson-county-or-land-use-permits', 'Subdivision', 'Subdivision replacement dwelling lot 4') !== 'DEVELOPMENT', 'R8 a Subdivision row is excluded from the replacement rule');
  ok(verdict('jackson-county-or-land-use-permits', 'Site Plan Review', 'Site Plan Review replacement dwelling') !== 'DEVELOPMENT', 'R9 a Site Plan Review row is excluded from the replacement rule');
  ok(HS.RESIDENTIAL_VOCABULARY.land_use_class.every((p) => /^ [a-z0-9 ]+ $/.test(p)), 'R10 every land-use class phrase is space-delimited literal text');
}

// ── RAIL DE-DUP — one project = one card (the contract the card-grain probe enforces) ───
// The functions are EXTRACTED FROM THE SHIPPED PAGE and executed, not re-implemented here: a
// copy would pass while the page regressed. Narrowing Residential made room under the 12-row
// cap, which turned the probe's long-standing LATENT duplicate condition actual - 76135 drew
// one TxDOT corridor project 7 times.
const pageSrc = readFileSync(new URL('../development-map.html', import.meta.url), 'utf8');
const grabFn = (name) => {
  const i = pageSrc.indexOf('function ' + name + '(');
  if (i === -1) throw new Error('not found in development-map.html: ' + name);
  let depth = 0, j = pageSrc.indexOf('{', i);
  for (let k = j; k < pageSrc.length; k++) {
    if (pageSrc[k] === '{') depth++;
    else if (pageSrc[k] === '}') { depth--; if (depth === 0) return pageSrc.slice(i, k + 1); }
  }
  throw new Error('unbalanced: ' + name);
};
const railEnv = (0, eval)('(function(){' + grabFn('railKey') + '\n' + grabFn('dedupeByProject')
  + '\nreturn { dedupeByProject: dedupeByProject, railKey: railKey };})()');
const corridor = [
  { zip_project_ref: 'arcgis:txdot-projects-info-all:000814132' },
  { zip_project_ref: 'arcgis:txdot-projects-info-all:000814132' },
  { zip_project_ref: 'arcgis:txdot-projects-info-all:000814132' },
  { zip_project_ref: 'arcgis:txdot-projects-info-all:207901054' }
];
ok(railEnv.dedupeByProject(corridor).length === 2,
  '25: one road project drawn as many markers becomes ONE rail card');
ok(railEnv.dedupeByProject([{ label: 'a' }, { label: 'b' }, { label: 'c' }]).length === 3,
  '26: rows with NO project identity are never collapsed — two real permits at one address both keep a card');
// Since 2026-11-15 the columns follow the filters: listInto takes its rows from visibleSplit(),
// which de-dups first and then keeps the visible rows, so the cap still sees de-duped rows.
ok(/function visibleSplit\(items\)\{\s*var all = dedupeByProject\(items \|\| \[\]\);/.test(pageSrc)
  && /var split = visibleSplit\(items\);\s*items = split\.shown;[\s\S]{0,1200}items\.slice\(0, LIST_CAP\)/.test(pageSrc)
  && /var LIST_CAP = 12;/.test(pageSrc),
  '27: the page de-dups BEFORE the 12-row cap, so the cap can never hide a duplicate');
ok(/<div class='rec' data-ref='\"\+esc\(railKey\(s, i\)\)\+\"'/.test(pageSrc),
  '28: every rail row carries its project identity, so one-project-one-card is checkable in the DOM');

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILURE(S)`);
process.exit(fails === 0 ? 0 : 1);
