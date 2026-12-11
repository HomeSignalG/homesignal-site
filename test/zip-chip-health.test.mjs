// Tab 2 · Chip population (lib/acq-zip-chip-health.js). Offline: loads the SHIPPED Map 1 modules and the panel exactly as the browser does.
// Run: node test/zip-chip-health.test.mjs
//
// WHAT THIS PINS. (1) The panel is a view of Map 1, not a second classifier: its chip list is read from Map 1's registries, its
// population from HS.zipModeSites and its chip from HS.resolveTrackerMarker, so a change to Map 1 changes the panel and a
// bypass fails here. (2) The nine subscriber ZIPs, from stored row shapes read from production on 2026-12-03, land in the cells
// the Phase 1 audit measured. (3) EPA facility points never count. (4) The freshness rule is exactly the approved one and uses
// none of the fields the founder ruled out. (5) The expected-gap tier is explicit and can excuse only what its rules name.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadModules, inputFor, fixture, root, NOW } from './lib/zip-chip-fixture.mjs';

let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };
const HS = loadModules();
const src = readFileSync(join(root, 'lib/acq-zip-chip-health.js'), 'utf8');
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');   // comments out: pins read code, not prose

console.log('§1 chips come from Map 1’s own registries');
const keys = HS.zipChipKeys();
ok(keys.filter((k) => k.group === 'type').map((k) => k.key).join() === HS.CORE_TYPE_KEYS.join(), '1a: Type chips in the standard = the CORE Type keys (' + HS.CORE_TYPE_KEYS.join(',') + ')');
ok(HS.CORE_TYPE_KEYS.length === 7 && keys.filter((k) => k.group === 'type').length === 7, '1a2: exactly 7 core Type chips are in the pass/fail standard (the founder\'s 10 = these 7 + Operating, Approved, Proposed)', keys.length);
ok(HS.typeFilterKeys.filter((k) => !HS.CORE_TYPE_KEYS.includes(k)).join() === 'water,energy,forest,wetlands', '1a3: the four extra Types are Map 1 chips outside the standard');
ok(keys.filter((k) => k.group === 'stage').map((k) => k.key).join() === 'proposed,approved,operating,unknown', '1b: Stage chips = HS.STATUS_LEGEND_ROWS minus the facility row');
ok(keys.length === 11, '1c: eleven chips');
ok(/HS\.typeFilterKeys/.test(code) && /HS\.STATUS_LEGEND_ROWS/.test(code), '1d: the panel reads both registries at run time');
ok(HS.ZIP_CHIP_GAP_RULES.every((r) => r.chips.every((c) => keys.some((k) => k.key === c))), '1e: every chip a gap rule names is a real chip');

console.log('§2 one truth path: no second classifier');
ok(/HS\.zipModeSites\(/.test(code) && /HS\.resolveTrackerMarker\(/.test(code) && /HS\.zipAuthSiteFromMarker\(/.test(code), '2a: population via zipModeSites, chip via resolveTrackerMarker, rebuilt rows via zipAuthSiteFromMarker');
ok(!/classifyProjectType|NAME_RULES|TYPE_EXACT|residentialQualif|categoryVisible|CATEGORY_REGISTRY\[[^\]]+\]\.(typeKey|shape)/.test(code), '2b: no re-implementation of the Type rules, the residential rule or the filter');
ok(!/['"](Utility|Industrial|Commercial|Residential|Civic|Development|other project)['"]/.test(code), '2c: no source type string is mapped to a chip here');
// an independent re-derivation through Map 1's own functions must give the same pins as the panel
let parity = true;
for (const zip of Object.keys(fixture.zips)) {
  const inp = inputFor(HS, zip);
  const sites = HS.zipModeSites(HS.zipReportSites(inp.report), inp.auth, inp.national.sites, [], []).filter((s) => s.scope === 'point');
  const mine = HS.zipChipSites(inp);
  const dev = sites.filter((s) => s.zip_authoritative === true || s.record_kind === 'national_project');
  parity = parity && mine.length === sites.length && mine.filter((i) => i.plane !== 'facility').length === dev.length;
  const byType = {}; mine.filter((i) => i.plane !== 'facility').forEach((i) => { byType[i.type] = (byType[i.type] || 0) + 1; });
  const direct = {}; dev.forEach((s) => { const m = HS.resolveTrackerMarker(s, (x) => (x && x.registry_id != null ? String(x.registry_id).trim() : '')); const c = m.categories.filter((k) => HS.typeFilterKeys.includes(k))[0]; direct[c] = (direct[c] || 0) + 1; });
  parity = parity && JSON.stringify(Object.keys(byType).sort().map((k) => [k, byType[k]])) === JSON.stringify(Object.keys(direct).sort().map((k) => [k, direct[k]]));
}
ok(parity, '2d: panel pins = Map 1’s own admission + resolver, on all 9 ZIPs (population and Type counts)');

console.log('§3 the nine subscriber ZIPs (row shapes read 2026-12-03)');
const want = {
  '07001': { backed: [], stale: ['infrastructure', 'proposed'], fac: ['industrial', 'unknown'] },
  '46124': { backed: ['infrastructure', 'proposed', 'approved'], stale: [], fac: ['industrial', 'unknown'] },
  '48854': { backed: ['datacenter', 'infrastructure', 'proposed'], stale: [], fac: ['industrial', 'unknown'] },
  '55024': { backed: [], stale: ['infrastructure', 'approved'], fac: ['industrial', 'unknown'] },
  '64166': { backed: ['other', 'proposed', 'approved'], stale: [], fac: [] },
  '85083': { backed: ['industrial', 'infrastructure', 'commercial', 'other', 'proposed', 'approved', 'operating'], stale: [], fac: ['unknown'] },
  '85755': { backed: ['infrastructure', 'approved'], stale: [], fac: ['industrial', 'unknown'] },
  '96740': { backed: ['infrastructure', 'proposed', 'approved'], stale: [], fac: ['industrial', 'unknown'] },
  '98684': { backed: ['residential', 'infrastructure', 'proposed', 'operating'], stale: [], fac: ['industrial', 'unknown'] }
};
const res = {};
Object.keys(want).forEach((zip) => {
  const r = res[zip] = HS.zipChipCells(inputFor(HS, zip), NOW);
  const of = (kind) => r.cells.filter((c) => c.kind === kind).map((c) => c.key).sort().join();
  ok(of('BACKED') === want[zip].backed.slice().sort().join(), zip + ': backed chips = ' + (want[zip].backed.join(',') || 'none'));
  ok(of('STALE') === want[zip].stale.slice().sort().join(), zip + ': stale chips = ' + (want[zip].stale.join(',') || 'none'));
  ok(of('FACILITY_ONLY') === want[zip].fac.slice().sort().join(), zip + ': facility-only chips = ' + (want[zip].fac.join(',') || 'none'));
  ok(r.tier === 'FAIL', zip + ': strict tier FAIL (not all 11 chips backed)');
});
ok(HS.zipChipScore(Object.values(res)).fail === 9 && HS.zipChipScore(Object.values(res)).pass === 0, '3a: scorecard reads 0 PASS, 9 FAIL');
ok(res['85083'].dropped === 13, '3b: 85083 — 13 Residential-gate drops (the RES PHOTOVOLTAIC group), so Residential is empty by gate, not by absence');
ok(res['85083'].cells.find((c) => c.key === 'residential').causes.some((x) => x.code === 'D'), '3c: 85083 Residential carries cause D');
ok(res['85755'].dropped === 1, '3d: 85755 — the one Tucson residential permit is dropped by the gate');

console.log('§4 EPA facility points never count as a populated development chip');
const fac = res['07001'].cells.find((c) => c.key === 'industrial');
ok(fac.kind === 'FACILITY_ONLY' && fac.count === 0 && fac.facilityCount === 20, '4a: 07001 Industrial = facility-only, 0 development pins, 20 facility points');
const onlyFac = inputFor(HS, '64166'); onlyFac.auth.projects = []; onlyFac.auth.markers = [];
onlyFac.report.sites = inputFor(HS, '07001').report.sites;
const rf = HS.zipChipCells(onlyFac, NOW);
ok(rf.backed === 0 && rf.cells.every((c) => c.kind !== 'BACKED'), '4b: a ZIP with facilities and no development rows has no BACKED chip');
ok(res['64166'].cells.find((c) => c.key === 'unknown').kind === 'EMPTY', '4c: 64166 has no facility points, so Lifecycle unknown is EMPTY, not facility-only');

console.log('§5 freshness = the approved rule, and only that');
ok(HS.ZIP_CHIP_FRESHNESS_WORDING === 'Fresh means: this ZIP’s latest accepted refresh is within 72 h and the source has no failure row for this ZIP in the last 48 h.', '5a: on-screen wording is the approved wording');
const infra = (r) => r.cells.find((c) => c.key === 'infrastructure').kind;
const at = (zip, hoursAgo) => HS.zipChipCells(inputFor(HS, zip, { refreshedAt: new Date(NOW - hoursAgo * 36e5).toISOString() }), NOW);
ok(infra(at('46124', 71)) === 'BACKED' && infra(at('46124', 73)) === 'STALE', '5b: 71 h since the latest accepted refresh is fresh, 73 h is stale');
ok(infra(res['07001']) === 'STALE' && res['07001'].cells.find((c) => c.key === 'infrastructure').causes[0].code === 'E', '5c: a failure row in 48 h makes the source not fresh (07001 nj-stip), cause E');
ok(infra(res['46124']) === 'BACKED', '5d: the same ZIP shape with no failure row is fresh');
const noHealth = inputFor(HS, '46124'); noHealth.health = null;
ok(infra(HS.zipChipCells(noHealth, NOW)) === 'STALE', '5e: no health facts at all is never fresh');
const repl = readFileSync(join(root, 'lib/acq-zip-chip-health.js'), 'utf8');
ok(!/last_seen|last_observed|not_complete|newest_filed|\.sources_count/.test(code), '5f: the ruled-out fields (last_seen_at, last_observed_at, not_complete, newest_filed) are not read');
ok(!/dev_refresh_generation|dev_change_source_health|v_dev_refresh_source_health/.test(code), '5g: it does not read the generation or health tables at all');
ok(res['96740'].sourceCount === 1 && res['96740'].scheduleCount === 0, '5h: the result says how many sources have a recorded schedule (0 of 1 here)');

console.log('§6 expected gaps are explicit and narrow');
const dcGap = (r) => r.cells.find((c) => c.key === 'datacenter').gap;
ok(dcGap(res['64166']) && dcGap(res['64166']).id === 'DC_NONE_FOUND', '6a: an empty Data center chip with a complete national read is the DC_NONE_FOUND expected gap');
ok(!dcGap(HS.zipChipCells(inputFor(HS, '64166', { nationalComplete: false }), NOW)), '6b: with a failed or truncated national read it is NOT excused');
ok(res['64166'].cells.find((c) => c.key === 'unknown').gap.id === 'STAGE_UNKNOWN_BY_DESIGN' && res['64166'].cells.find((c) => c.key === 'other').gap === null, '6c: Lifecycle unknown is excused by name; Other is excused only when empty (64166 has Other pins, so none needed)');
ok(res['85083'].cells.find((c) => c.key === 'residential').gap === null && res['85083'].cells.find((c) => c.key === 'civic').gap === null, '6d: nothing excuses an empty Residential or Civic chip (no rule claims a local source covers it)');
ok(res['07001'].cells.find((c) => c.key === 'infrastructure').gap === null, '6e: a STALE chip is never excused');
ok(!/LOCAL_SOURCE_SILENT/.test(code), '6f: no rule excuses a Type or Stage chip because "a local source exists" (needs declared coverage, held)');
// the tier function, on synthetic cells
const C = (kind, gap) => ({ kind, gap: gap ? { id: 'X' } : null });
ok(HS.zipChipTier([C('BACKED'), C('BACKED')], 'complete') === 'PASS', '6g: all backed = PASS');
ok(HS.zipChipTier([C('BACKED'), C('EMPTY', 1), C('FACILITY_ONLY', 1)], 'complete') === 'PASS_EXPECTED_GAPS', '6h: every gap excused = PASS with expected gaps');
ok(HS.zipChipTier([C('BACKED'), C('EMPTY', 1), C('EMPTY', 0)], 'complete') === 'FAIL', '6i: one unexcused gap = FAIL');
ok(HS.zipChipTier([C('BACKED'), C('STALE', 1)], 'complete') === 'FAIL', '6j: a stale chip fails even if a rule matched');
ok(HS.zipChipTier([C('BACKED'), C('BACKED')], 'not_measured') === 'FAIL', '6k: a ZIP whose map area is not measured cannot pass');

console.log('§7 cause codes (C needs the reader; without it the panel says so)');
const nb = res['48854'].cells.find((c) => c.key === 'approved');
ok(nb.kind === 'EMPTY' && nb.causes.some((x) => x.code === 'C' && /2 would land here/.test(x.text) && /2 unresolved/.test(x.text)), '7a: 48854 Approved is empty because 2 stamped rows are unresolved (POINT_REJECTED), cause C, split by the reader');
const noReader = HS.zipChipCells(inputFor(HS, '48854', { noCauses: true }), NOW);
ok(/reader is not applied, so this cannot be split/.test(noReader.cells.find((c) => c.key === 'approved').causes.map((x) => x.text).join(' ')), '7b: without the reader the same cause is counted but not split');
ok(res['48854'].notDrawn === 2, '7c: legacy refs (#seq) and authoritative refs are matched by base key: 5 stamped rows, 2 drawn, 2 keys not drawn');
ok(res['64166'].cells.find((c) => c.key === 'industrial').causes[0].code === 'A', '7d: with nothing stamped to explain an empty chip the cause is A? (declared coverage unknown)');
ok(/A\? /.test(src) && /source_declared_coverage is not applied/.test(src) && !/CAUSES\.B\)/.test(code), '7e: cause A is degraded to "declared coverage unknown" and B is not computed');

console.log('§8 rendering');
const results = Object.keys(res).map((z) => res[z]);
const hb = {}; Object.keys(want).forEach((z) => { hb[z] = inputFor(HS, z).health; });
const html = HS.acqZipChipHealth.renderAll(results, hb, NOW, { readerNote: 'x' });
ok(html.indexOf('Fresh means: this ZIP’s latest accepted refresh is within 72 h') > 0, '8a: the freshness wording is on screen');
ok(/Sources with an expected schedule recorded: <b>0 of 13<\/b>/.test(html), '8b: it shows that no source has a schedule (0 of 13 distinct sources in the fixture)');
ok(/0 \/ 9<\/div><div class="zch-l">ZIPs PASS/.test(html), '8c: headline scorecard is strict (0 / 9 PASS)');
ok((html.match(/class="zch-cell /g) || []).length === 0 && !/class="zch-zipn"/.test(html), '8d: the summary block holds no per-ZIP tile or chip cell');
ok(results.every((r) => (HS.acqZipChipHealth.blockHtml(r, NOW).match(/class="zch-cell /g) || []).length === 11), '8d2: each ZIP’s block (for its own Subscriber ZIP Health tile) has 11 cells (7 Type + 4 Stage)');
ok(html.indexOf('FAIL') > 0 && html.indexOf('Feeds (subscriber ZIPs only)') > 0 && /PASS \/ FAIL line sit inside that ZIP/.test(html), '8e: the scorecard and the feeds view are present, and the summary says the per-ZIP strips are in the tiles');
ok(/>FAIL<\/span>/.test(HS.acqZipChipHealth.blockHtml(results.find((r) => r.zip === '07001'), NOW)), '8e2: a ZIP’s block carries its PASS / FAIL pill');
ok(HS.zipChipSort(results)[0].backed <= HS.zipChipSort(results)[8].backed, '8f: failing ZIPs sort worst-first');
const evil = inputFor(HS, '46124'); evil.health.sources[0].registry_id = '<img src=x onerror=alert(1)>'; evil.auth.projects[0].registry_id = '<img src=x onerror=alert(1)>';
const evilHtml = HS.acqZipChipHealth.renderAll([HS.zipChipCells(evil, NOW)], { '46124': evil.health }, NOW, {}) + HS.acqZipChipHealth.blockHtml(HS.zipChipCells(evil, NOW), NOW);
ok(evilHtml.indexOf('<img') === -1 && evilHtml.indexOf('&lt;img') > 0, '8g: every value is escaped');
const feeds = HS.zipChipFeeds(results, hb, NOW);
ok(feeds.find((f) => f.registry === 'nj-stip-projects').stale['07001'] && feeds.find((f) => f.registry === 'phoenix-building-permits').fresh['85083'], '8h: feeds view: nj-stip is not fresh for 07001, phoenix is fresh for 85083');

console.log('§9 wiring and scope');
const page = readFileSync(join(root, 'acquisition.html'), 'utf8');
const idx = (re) => page.search(re);
ok(idx(/lib\/project-type\.js/) < idx(/lib\/map\.js/) && idx(/lib\/map\.js/) < idx(/lib\/residential-qualify\.js/) && idx(/lib\/residential-qualify\.js/) < idx(/lib\/n5-radius\.js/) &&
  idx(/lib\/n5-radius\.js/) < idx(/lib\/zip-authoritative\.js/) && idx(/lib\/zip-authoritative\.js/) < idx(/lib\/acq-zip-chip-health\.js/) && idx(/lib\/data\.js/) < idx(/lib\/acq-zip-chip-health\.js/), '9a: Map 1’s modules load before the panel, in Map 1’s order');
ok(idx(/acqSubscriberZipHealth\.mount/) < idx(/acqZipChipHealth\.mount/) && idx(/acqZipChipHealth\.mount/) < idx(/acqZipFeedHealth\.mount/) && idx(/name:'hs_subscriber_zip_health'/) < idx(/acqZipChipHealth\.mount/), '9b: the panel mounts in the first step of the ordered Tab 2 load, with Subscriber ZIP Health, so both share that one read (its position on the tab is fixed by the page markup)');
ok(!/hs_subscriber_zip_health\b[\s\S]{0,40}\.(insert|update|delete|upsert)\(/.test(code) && !/\.(insert|update|delete|upsert)\(/.test(code), '9c: the panel issues no write');
const rpcs = [...code.matchAll(/rpc\(([^,)]+)/g)].map((m) => m[1].trim()).sort().join();
ok(rpcs === "'app_zip_projects_markers','app_zip_projects_markers','hs_subscriber_zip_health','hs_zip_chip_causes','zip_mode_report_sites',HS.MAP1_DC_RPC", '9d: the only reads are Map 1’s three, the existing subscriber reader, and the optional parked reader (' + rpcs + ')');

console.log('§10 the parked row-cause reader');
const sql = readFileSync(join(root, 'docs/zip-chip-causes.sql'), 'utf8'), sqlc = sql.replace(/--.*$/gm, '');
ok(/NOT APPLIED/.test(sql), '10a: marked NOT APPLIED');
ok(!/\b(insert|update|delete|drop|alter|truncate)\b/i.test(sqlc) && !/create table|create view/i.test(sqlc), '10b: read-only: no DML or table DDL');
ok(/dashboard_admins/.test(sqlc) && /revoke all on function public\.hs_zip_chip_causes\(text\[\]\) from public, anon/.test(sqlc) && !/grant execute[^;]*anon/.test(sqlc), '10c: admin-gated, anon revoked');
ok(/class = 'eligible'/.test(sqlc), '10d: limited to subscriber ZIPs, so it is not a general reader');
const prior = ['docs/subscriber-zip-health.sql', 'lib/acq-subscriber-zip-health.js'];
ok(prior.every((f) => !/hs_zip_chip|zipChip/.test(readFileSync(join(root, f), 'utf8'))), '10e: the verdict file and the core function are untouched by this panel');

console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
