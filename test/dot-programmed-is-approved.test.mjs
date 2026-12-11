// A record from an ADOPTED programme source (STIP, CIP, capital programme) whose status is
// "Programmed" is Stage = Approved, not Proposed (founder rule, 2026-12-03; governance §0aa).
// Draft / candidate / pending records stay Proposed. Drives the SHIPPED connector
// (sources/arcgis.ts) over feature rows built from the statuses the feeds really publish
// (Michigan: live groupBy of PHASE_STATUS x STIP_STAT_DESC, 2026-12-03). No network.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };

let arcgisForZip;
try { ({ arcgisForZip } = await import(join(root, 'supabase/functions/get-address-report/sources/arcgis.ts'))); }
catch (e) { console.log('FAIL — import sources/arcgis.ts (needs Node >= 22.18)\n     ' + e.message); process.exit(1); }

const REG = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const byId = (id) => REG.arcgis.find((e) => e.registry_id === id);
const MI = byId('mdot-stip-projects'), NJ = byId('nj-stip-projects');
ok(!!MI && !!NJ, 'registry carries mdot-stip-projects and nj-stip-projects');

const run = async (zip, cov, entry, features, centroid) => {
  let served = false;
  const fetch = async () => { const body = served ? { features: [] } : { features }; served = true; return { ok: true, status: 200, json: async () => body }; };
  return arcgisForZip(zip, cov, [entry], { fetch, zipCentroid: centroid });
};
const FUT = Date.UTC(2027, 6, 9);

// ── 1. Michigan: map by the feed's OWN per-record status (PHASE_STATUS + STIP_STAT_DESC) ──
const LANSING = { lat: 42.58, lng: -84.48 }; // 48854 Mason MI
const mi = (id, phase, stip) => ({ attributes: { ID: id, JOBNET_ID: id, PHASE_STATUS: phase, STIP_STAT_DESC: stip, RPT_RTE_NAME: 'M-36', RPT_LOC_DESC: 'test ' + id, PHASE_SCHD_OBLG_DATE: FUT }, geometry: { x: -84.48, y: 42.58 } });
{
  const feats = [mi(1, 'Programmed', 'Approved'), mi(2, 'Programmed', 'Pending'), mi(3, 'Active', 'Approved'), mi(4, 'Completed', 'Approved'),
    mi(5, 'Abandoned', 'Approved'), mi(6, 'Suspended', 'Approved'), mi(7, 'Active', 'Pending')];
  const { sites, reports } = await run('48854', [{ state: 'MI', county: 'Ingham' }], MI, feats, LANSING);
  const b = (id) => (sites.find((s) => String(s.case_number) === String(id)) || {}).bucket;
  ok(b(1) === 'approved', 'MI: Programmed + STIP status Approved -> approved (the adopted programme)', String(b(1)));
  ok(b(2) === 'proposed', 'MI: Programmed + STIP status Pending (draft) -> STILL proposed', String(b(2)));
  ok(b(3) === 'approved', 'MI: Active + Approved -> approved (unchanged)', String(b(3)));
  ok(b(4) === 'operating', 'MI: Completed + Approved -> operating (unchanged)', String(b(4)));
  ok(b(5) === undefined && b(6) === undefined, 'MI: Abandoned and Suspended stay excluded');
  ok(b(7) === undefined && reports[0].unmapped_statuses.some((u) => u.status === 'Active Pending'),
    'MI: a combination the feed has never published (Active + Pending) is NOT guessed; it is flagged unmapped, fail closed');
}
{
  const vals = Object.values(MI.status_to_bucket).flat();
  const published = [['Abandoned', 'Approved'], ['Abandoned', 'Pending'], ['Active', 'Approved'], ['Completed', 'Approved'], ['Programmed', 'Approved'], ['Programmed', 'Pending'], ['Suspended', 'Approved']];
  ok(published.every(([a, c]) => vals.includes(a + ' ' + c)), 'MI: all 7 live PHASE_STATUS x STIP_STAT_DESC combinations are mapped (live groupBy 2026-12-03)');
  ok(!MI.status_to_bucket.proposed.includes('Programmed') && JSON.stringify(MI.column_map.status_raw) === '["PHASE_STATUS","STIP_STAT_DESC"]',
    'MI: the bare "Programmed" is no longer a proposed key; status_raw reads both fields');
  ok(MI.recency_days === 1825, 'MI: freshness is untouched (recency_days unchanged)');
}

// ── 2. New Jersey: the whole layer is the adopted FY2024-2033 STIP; the feed carries no status column ──
{
  const AVENEL = { lat: 40.58, lng: -74.28 };
  const nj = { attributes: { OBJECTID: 1, UPC: '153920', ROUTE: '35', PROJECT_NAME: 'Route 9 to Colonia Boulevard', PROJ_RECD: Date.UTC(2015, 0, 21), DESCRIPT: 'test' }, geometry: { paths: [[[-74.29, 40.57], [-74.29, 40.59]]] } };
  const { sites } = await run('07001', [{ state: 'NJ', county: 'Middlesex' }], NJ, [nj], AVENEL);
  ok(sites.length === 1 && sites[0].bucket === 'approved', 'NJ: status_const Programmed -> approved', JSON.stringify(sites.map((s) => s.bucket)));
  ok(NJ.status_to_bucket.proposed.length === 0 && NJ.extra_where === 'PROJ_RECD IS NOT NULL' && !('recency_days' in NJ),
    'NJ: freshness untouched (extra_where PROJ_RECD IS NOT NULL, no recency_days)');
}

// ── 3. Every state-DOT source this rule is applied to maps Programmed -> approved ──
const approvedKeys = (id) => byId(id).status_to_bucket.approved;
for (const id of ['mndot-stip-roadway-projects', 'modot-stip-locations-accepted']) {
  ok(approvedKeys(id).some((k) => /programmed/i.test(k)) && !byId(id).status_to_bucket.proposed.some((k) => /programmed/i.test(k)),
    id + ': Programmed -> approved (unchanged by this PR)');
}
ok(byId('adot-tip-fy2026-2030').status_to_bucket.approved.length === 1 && byId('adot-tip-fy2026-2030').status_to_bucket.proposed.length === 0,
  'adot-tip-fy2026-2030: adopted-programme constant -> approved (unchanged by this PR)');

// ── 4. A draft / candidate programme keeps Proposed ──
ok(byId('mndot-chip-roadway-projects').status_to_bucket.proposed.includes('Planned'),
  'mndot-chip-roadway-projects (MnDOT years 5-10 plan) stays proposed');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
