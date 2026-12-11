// kcmo-building-permits: the permit class in `permit_type` ("CPPU - Building (Residential)" etc.) states whether the
// permit is for a residential or a commercial building, so it types the record (item 3, 2026-12-03). Before this all
// four classes were mapped to "Development", which Map 1 files under Other project. A class the registry does not list
// stays unclassified and is still Other. Drives the SHIPPED socrata connector, then the SHIPPED classifier.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };

const { socrataForZip } = await import(join(root, 'supabase/functions/get-address-report/sources/socrata.ts'));
global.window = global; global.HS = {};
new Function('window', 'HS', readFileSync(join(root, 'lib/project-type.js'), 'utf8'))(global, global.HS);

const REG = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const KC = REG.socrata.find((e) => e.registry_id === 'kcmo-building-permits');
ok(!!KC, 'registry carries kcmo-building-permits');

const row = (n, type, wc, proj) => ({ permit_number: n, issue_date: '2026-10-30T08:12:02.740', project: proj, permit_type: type, work_class: wc,
  permit_status: 'Issued', main_address_line1: n + ' Main St', main_address_line2: 'Kansas City, MO 64101' });
const ROWS = [
  row('R1', 'CPPU - Building (Residential)', 'New Single Family', 'New house'),
  row('C1', 'CPPU - Building (Commercial)', 'Tenant Finish', 'Office build-out'),
  row('R2', 'CPPU - Demolition (Residential)', 'Demolition', 'Demolish house'),
  row('C2', 'CPPU - Demolition (Commercial)', 'Demolition', 'Demolish warehouse'),
  row('X1', 'CPPU - Building (Mixed Use)', 'New', 'Unlisted subtype'),
];
let served = false;
const deps = {
  fetch: async () => { const body = served ? [] : ROWS; served = true; return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }; },
  geocode: async (a) => ({ lat: 39.1018, lng: -94.6022, match_type: 'Exact', matched_address: a }),
  zipCentroid: { lat: 39.1027, lng: -94.5986 },
};
const { sites } = await socrataForZip('64101', [{ state: 'MO', county: 'Jackson' }], [KC], deps);
const byCase = (id) => sites.find((s) => String(s.case_number) === id);
const key = (s) => { const i = global.HS.classifyProjectType({ use_type: s.use_type, label: s.title, name: s.title }); return i && i.typeKey; };

ok(sites.length === 5, 'all five sample permits emitted', String(sites.length));
ok(byCase('R1').use_type === 'Residential' && key(byCase('R1')) === 'residential', 'Building (Residential) -> Residential chip');
ok(byCase('C1').use_type === 'Commercial' && key(byCase('C1')) === 'commercial', 'Building (Commercial) -> Commercial chip');
ok(byCase('R2').use_type === 'Residential' && key(byCase('R2')) === 'residential', 'Demolition (Residential) -> Residential chip (Cambridge demolition precedent: typed by building class)');
ok(byCase('C2').use_type === 'Commercial' && key(byCase('C2')) === 'commercial', 'Demolition (Commercial) -> Commercial chip');
ok(key(byCase('X1')) === 'other', 'a class the registry does not list stays Other (not guessed)', String(key(byCase('X1'))) + ' / ' + byCase('X1').use_type);
ok(JSON.stringify(Object.keys(KC.type_map)) === JSON.stringify(['CPPU - Building (Residential)', 'CPPU - Building (Commercial)', 'CPPU - Demolition (Residential)', 'CPPU - Demolition (Commercial)']),
  'type_map lists exactly the four classes the extra_where admits');
ok(KC.recency_days === 365 && KC.file_date_kind === 'issued' && KC.status_to_bucket.approved.includes('Issued'), 'freshness and status mapping untouched');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
