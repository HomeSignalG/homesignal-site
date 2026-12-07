// Two state-DOT feeds were broken at the address (verified live 2026-12-07, no token):
//   nj-stip-projects             .../STIP_Project_Locations/FeatureServer/0 now answers {"code":499,"message":"Token Required"}.
//                                NJDOT's public copy is ...STIP_Project_Locations__FY_24_33__/FeatureServer/1 (same 264 polylines).
//   mndot-stip-roadway-projects  layer 22 and layer 23 do not exist on the service any more.
//   mndot-chip-roadway-projects  The live layers are 2 (STIP Roadway, FY2027-2030) and 4 (CHIP Roadway, FY2031-2036).
// MnDOT's title column is spelled "Description" on the live layers; the entries carried "Descriptio" (the old
// shapefile-truncated name), which reads as a missing column and left every record untitled.
// Offline: the registry addresses, and the SHIPPED connector over feature rows shaped like the live ones.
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
const NJ = byId('nj-stip-projects'), STIP = byId('mndot-stip-roadway-projects'), CHIP = byId('mndot-chip-roadway-projects');
ok(!!NJ && !!STIP && !!CHIP, 'registry carries the three entries');

// ── 1. Addresses ────────────────────────────────────────────────────────────
const NJ_SVC = 'https://services.arcgis.com/HggmsDF7UJsNN1FK/arcgis/rest/services/Statewide_Transportation_Improvement_Program_STIP_Project_Locations__FY_24_33__/FeatureServer/1';
ok(NJ.service_url === NJ_SVC && NJ.dataset_url === NJ_SVC, 'NJ: reads the public FY_24_33 service, layer 1');
ok(!/STIP_Project_Locations\/FeatureServer/.test(JSON.stringify(NJ).replace(/_receipts[^]*$/, '')),
  'NJ: the token-gated original address is gone from the entry fields');
const MN = 'https://services.arcgis.com/qWbGMYB49y8mLbRt/arcgis/rest/services/2026_2035_Capital_Highway_Investment_Plan_Feature_Layers_view/FeatureServer/';
ok(STIP.service_url === MN + '2' && STIP.dataset_url === MN + '2', 'MN STIP: layer 2 (STIP Roadway Projects)');
ok(CHIP.service_url === MN + '4' && CHIP.dataset_url === MN + '4', 'MN CHIP: layer 4 (CHIP Roadway Projects)');
for (const [n, e] of [['STIP', STIP], ['CHIP', CHIP]]) {
  ok(!/FeatureServer\/(22|23)$/.test(e.service_url), `MN ${n}: not the dead layers 22 / 23`);
  ok(JSON.stringify(e.column_map.title) === '["Description"]', `MN ${n}: title column is "Description", not the truncated "Descriptio"`, JSON.stringify(e.column_map.title));
}

// ── 2. The shipped connector over rows shaped like the live layers ─────────────
const run = async (zip, cov, entry, features, centroid) => {
  let served = false;
  const fetch = async () => { const body = served ? { features: [] } : { features }; served = true; return { ok: true, status: 200, json: async () => body }; };
  return arcgisForZip(zip, cov, [entry], { fetch, zipCentroid: centroid });
};
const FARMINGTON = { lat: 44.66, lng: -93.15 };
const mn = (id, desc) => ({
  attributes: { OBJECTID: id, Fiscal_Year: 2029, Route_Name: 'I 35', County: 'DAKOTA', Description: desc, Project_Website: 'https://www.dot.state.mn.us/metro/projects.html', SP_Number: '019-650-' + id, Estimated_Project_Cost: '$40.8 M' },
  geometry: { paths: [[[-93.16, 44.65], [-93.14, 44.67]]] }
});
{
  const { sites } = await run('55024', [{ state: 'MN', county: 'Dakota' }], STIP, [mn(25, 'Reconstruct Interchange at I-35 and CR 50.')], FARMINGTON);
  ok(sites.length === 1, 'MN STIP: a Dakota County project is emitted', String(sites.length));
  ok(sites[0] && /Reconstruct Interchange at I-35/.test(String(sites[0].title || sites[0].label || '')), 'MN STIP: the record carries its Description as the title', JSON.stringify(sites[0] && (sites[0].title || sites[0].label)));
  ok(sites[0] && sites[0].bucket === 'approved' && String(sites[0].case_number) === '019-650-25', 'MN STIP: adopted programme -> approved, SP_Number is the case number');
}
{
  const { sites } = await run('55024', [{ state: 'MN', county: 'Dakota' }], CHIP, [mn(26, 'Resurface Hwy 3 in Rosemount')], FARMINGTON);
  ok(sites.length === 1 && sites[0].bucket === 'proposed', 'MN CHIP: the longer-range plan stays proposed', JSON.stringify(sites.map((s) => s.bucket)));
  ok(sites[0] && /Resurface Hwy 3/.test(String(sites[0].title || sites[0].label || '')), 'MN CHIP: the record carries its Description as the title');
}
{
  // The mutation this test exists to kill: the truncated column name leaves the title empty.
  const broken = JSON.parse(JSON.stringify(STIP)); broken.column_map.title = ['Descriptio'];
  const { sites } = await run('55024', [{ state: 'MN', county: 'Dakota' }], broken, [mn(27, 'Reconstruct Interchange at I-35 and CR 50.')], FARMINGTON);
  ok(!sites[0] || !/Reconstruct Interchange/.test(String(sites[0].title || sites[0].label || '')), 'MUTATION: "Descriptio" does not yield the description (the check above is not vacuous)');
}
{
  const AVENEL = { lat: 40.58, lng: -74.28 };
  const nj = { attributes: { OBJECTID: 1, UPC: '153920', ROUTE: '35', PROJECT_NAME: 'Route 35, Colonia Blvd', PROJ_RECD: Date.UTC(2015, 0, 21), DESCRIPT: 'test' }, geometry: { paths: [[[-74.29, 40.57], [-74.29, 40.59]]] } };
  const { sites } = await run('07001', [{ state: 'NJ', county: 'Middlesex' }], NJ, [nj], AVENEL);
  ok(sites.length === 1 && sites[0].bucket === 'approved', 'NJ: a project still maps Programmed -> approved after the address change', JSON.stringify(sites.map((s) => s.bucket)));
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
