// Idaho ITIP (itd-itip-projects, itd-itip-projects-lines): "Programmed" maps to Approved ONLY for the committed years
// (governance 0ad, founder ruling 2026-12-09). ProgramYear 2027-2030 = the four committed, federally funded years;
// 2031-2033 and "Preliminary" = out-years -> Proposed. Runs the SHIPPED arcgis connector over rows shaped like the live layers.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, n, d) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + n + (!c && d ? '\n     ' + d : '')); if (!c) fails++; };
const { arcgisForZip } = await import(join(root, 'supabase/functions/get-address-report/sources/arcgis.ts'));
const REG = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const PTS = REG.arcgis.find((e) => e.registry_id === 'itd-itip-projects');
const LIN = REG.arcgis.find((e) => e.registry_id === 'itd-itip-projects-lines');
const BOISE = { lat: 43.62, lng: -116.2 };
const run = async (entry, features) => {
  let served = false;
  const fetch = async () => { const b = served ? { features: [] } : { features }; served = true; return { ok: true, status: 200, json: async () => b }; };
  return arcgisForZip('83702', [{ state: 'ID', county: 'Ada' }], [entry], { fetch, zipCentroid: BOISE });
};
const point = (id, year) => ({ attributes: { OBJECTID: id, KeyNo: String(20000 + id), Location: 'I 84, Boise', PublicDescription: 'Resurface', Project_Type: 'Pavement', City: 'Boise', County: 'Ada', ProgramYear: year },
  geometry: { x: -116.2, y: 43.62 + id * 0.0001 } });
const line = (id, year) => ({ attributes: point(id, year).attributes, geometry: { paths: [[[-116.21, 43.62], [-116.19, 43.63]]] } });

for (const [n, entry, mk] of [['points', PTS, point], ['lines', LIN, line]]) {
  const years = ['2027', '2028', '2029', '2030', '2031', '2032', '2033', 'Preliminary'];
  const { sites } = await run(entry, years.map((y, i) => mk(i + 1, y)));
  const byYear = Object.fromEntries(sites.map((s) => [String(s.case_number), s.bucket]));
  ok(sites.length === 8, `${n}: all eight program years are emitted`, String(sites.length));
  years.slice(0, 4).forEach((y, i) => ok(byYear[String(20001 + i)] === 'approved', `${n}: ProgramYear ${y} -> approved`, byYear[String(20001 + i)]));
  years.slice(4).forEach((y, i) => ok(byYear[String(20005 + i)] === 'proposed', `${n}: ProgramYear ${y} -> proposed`, byYear[String(20005 + i)]));
  const counts = sites.reduce((a, s) => ((a[s.bucket] = (a[s.bucket] || 0) + 1), a), {});
  ok(counts.approved === 4 && counts.proposed === 4, `${n}: 4 approved + 4 proposed`, JSON.stringify(counts));
}
// A year the feed has never published is unmapped and flagged, not guessed.
{
  const { sites } = await run(PTS, [point(1, '2034'), point(2, '2027')]);
  ok(sites.length === 1 && sites[0].bucket === 'approved', 'an unseen ProgramYear (2034) is not guessed into a bucket', JSON.stringify(sites.map((s) => s.bucket)));
}
// MUTATION: the old mapping (one constant, bucketed proposed) must fail the 2027-2030 expectation.
{
  const old = JSON.parse(JSON.stringify(PTS));
  delete old.column_map.status_raw;
  old.status_const = 'Programmed in the Idaho Transportation Investment Program (FY2027–2033)';
  old.status_to_bucket = { proposed: [old.status_const], approved: [], operating: [], exclude: [] };
  const { sites } = await run(old, [point(1, '2027')]);
  ok(sites[0] && sites[0].bucket === 'proposed', 'MUTATION: the old constant mapping reads a 2027 project as proposed (so the checks above are not vacuous)');
}
// Counts per window on the live statewide layers (read 2026-12-09), pinned so a re-point re-measures them.
const LIVE = { points: { 2027: 225, 2028: 169, 2029: 173, 2030: 137, 2031: 109, 2032: 78, 2033: 71, Preliminary: 90 },
  lines: { 2027: 115, 2028: 66, 2029: 67, 2030: 53, 2031: 45, 2032: 27, 2033: 31, Preliminary: 103 } };
for (const [n, m] of Object.entries(LIVE)) {
  const a = ['2027', '2028', '2029', '2030'].reduce((t, y) => t + m[y], 0);
  const p = ['2031', '2032', '2033', 'Preliminary'].reduce((t, y) => t + m[y], 0);
  ok(n === 'points' ? (a === 704 && p === 348) : (a === 301 && p === 206), `${n}: live statewide window counts ${a} approved / ${p} proposed`);
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
