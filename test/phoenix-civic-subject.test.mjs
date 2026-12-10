// ITEM 4 (founder ruling 2026-12-04): Civic is the permit's SUBJECT, not its permit class.
// A Phoenix permit whose own title names a school reaches Civic/Public even when its permit class is a
// fire-prevention (FP) type mapped to "other project". The FP type_map is NOT touched; a non-school FP
// permit stays Other; AVIATION FACILITY stays Civic/Public (the source's own class). Drives the SHIPPED
// arcgis connector, then the SHIPPED classifier.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };

const { arcgisForZip } = await import(join(root, 'supabase/functions/get-address-report/sources/arcgis.ts'));
const HS = globalThis.HS;
ok(HS && typeof HS?.projectType?.civicSubjectName === 'function', 'HS.projectType.civicSubjectName is exported by the shared classifier');

const REG = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const PHX = REG.arcgis.find((e) => e.registry_id === 'phoenix-building-permits');
ok(!!PHX && PHX.civic_subject === true, 'phoenix-building-permits opts in to civic_subject');
const others = REG.arcgis.concat(REG.socrata || [], REG.ckan || [], REG.csv || []).filter((e) => e.civic_subject && e.registry_id !== 'phoenix-building-permits');
ok(others.length === 0, 'no other registry entry opts in', others.map((e) => e.registry_id).join(','));

// The type_map is untouched: 96 types map to "other project" (every FP fire-prevention type among them),
// 1 maps to Civic/Public (AVIATION FACILITY), and no FP type maps anywhere else.
const FP = Object.entries(PHX.type_map).filter(([k]) => /^FP\b/i.test(k));
ok(Object.values(PHX.type_map).filter((v) => v === 'other project').length === 96, '96 types are still mapped to "other project"');
ok(FP.length > 0 && FP.every(([, v]) => v === 'other project'), 'every FP type is still mapped to "other project"', String(FP.length));
ok(Object.entries(PHX.type_map).filter(([, v]) => v === 'Civic/Public').map(([k]) => k).join() === 'AVIATION FACILITY', 'AVIATION FACILITY is still the one Civic/Public type');

// The keyword helper.
const yes = ['MADISON ROSE LANE ELEMENTARY SCHOOL', 'THRIVE POINT HIGH SCHOOL - SPRINKLERS', 'ST AGNES CATHOLIC SCHOOL', 'ELEMENTARY SCHOOL FIRE ALARM', 'Desert View School', 'HIGH SCHOOL SPRINKLER'];
const no = ['2301 E INDIAN SCHOOL', 'W INDIAN SCHOOL RD TENANT', 'BACK TO SCHOOL BASH', 'Aqua Ducks Swim School', 'Gattis School Rd', 'FIRE ALARM REPLACEMENT', 'Truck Driving School', 'ARCHANGEL MICHAEL SUNDAY SCHOOL', 'THE LABORERS TRAINING SCHOOL', 'LABORERS TRAINING SCHOOL - F/A'];
yes.forEach((n) => ok(HS.projectType.civicSubjectName(n) === true, 'school subject: ' + n));
no.forEach((n) => ok(HS.projectType.civicSubjectName(n) === false, 'not a school subject: ' + n));

// Through the shipped connector.
const DAY = (s) => Date.parse(s + 'T00:00:00Z');
const mk = (n, type, name) => ({ attributes: { OBJECTID: n, PER_NUM: 'P' + n, PERMIT_NAME: name, PERMIT_STAT: 'DONE', PER_TYPE_DESC: type,
  PER_ENT_DATE: DAY('2026-10-01'), PER_ISSUE_DATE: DAY('2026-10-05'), STREET_FULL_NAME: n + ' N 1ST ST' }, geometry: { x: -112.07, y: 33.45 } });
const FEATS = [
  mk(1, 'FP FIRE ALARM SYSTEM', 'DESERT VIEW ELEMENTARY SCHOOL'),
  mk(2, 'FP FIRE ALARM SYSTEM', 'JOES AUTO PARTS'),
  mk(3, 'FP FIRE ALARM SYSTEM', '2301 E INDIAN SCHOOL'),
  mk(4, 'AVIATION FACILITY', 'SKY HARBOR HANGAR'),
];
const FPTYPE = FP.find(([k]) => k === 'FP FIRE ALARM SYSTEM') ? 'FP FIRE ALARM SYSTEM' : FP[0][0];
FEATS.forEach((f) => { if (f.attributes.PER_TYPE_DESC.startsWith('FP')) f.attributes.PER_TYPE_DESC = FPTYPE; });
let served = false;
const deps = {
  zipCentroid: { lat: 33.45, lng: -112.07 },
  geocode: async () => null,
  fetch: async () => { const body = { features: served ? [] : FEATS, exceededTransferLimit: false }; served = true;
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }; },
};
const { sites } = await arcgisForZip('85004', [{ state: 'AZ', county: 'Maricopa' }], [PHX], deps);
const by = (id) => sites.find((s) => String(s.case_number) === id);
const typeKey = (s) => HS.classifyProjectType({ use_type: s.use_type, label: s.title, name: s.title })?.typeKey;
ok(sites.length === 4, 'four sample permits emitted', String(sites.length));
ok(by('P1') && typeKey(by('P1')) === 'civic', 'school-named FP permit routes to Civic', JSON.stringify(by('P1')?.use_type));
ok(by('P2') && typeKey(by('P2')) === 'other', 'non-school FP permit stays Other', JSON.stringify(by('P2')?.use_type));
ok(by('P3') && typeKey(by('P3')) === 'other', 'an address ending INDIAN SCHOOL stays Other', JSON.stringify(by('P3')?.use_type));
ok(by('P4') && typeKey(by('P4')) === 'civic', 'AVIATION FACILITY stays Civic', JSON.stringify(by('P4')?.use_type));

// Without the opt-in the same school-named FP permit stays Other (the override is registry-driven, not global).
served = false;
const { sites: s2 } = await arcgisForZip('85004', [{ state: 'AZ', county: 'Maricopa' }], [{ ...PHX, civic_subject: undefined }], deps);
const p1 = s2.find((s) => String(s.case_number) === 'P1');
ok(p1 && typeKey(p1) === 'other', 'without civic_subject the school-named FP permit stays Other', JSON.stringify(p1?.use_type));

process.exit(fails ? 1 : 0);
