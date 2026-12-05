// A home being built is not a "standalone accessory object" because it has a garage, patio or solar attached (founder,
// pre-launch 2026-12-05). Measured on Spokane County: 32 of 419 "Residential New Dwelling" window rows read
// ACCESSORY_OBJECT_OUTRANKS_DEV_HEAD and were dropped; all 32 were real new homes ("SINGLE-FAMILY DWELLING W/GARAGE AND
// ROOF MOUNTED SOLAR"). The rule: a dwelling noun IMMEDIATELY followed by w / with / including is the thing built.
import { readFileSync } from 'node:fs';
global.window = { HS: {} };
await import('../lib/residential-qualify.js');
const HS = global.window.HS;
let fails = 0;
const ok = (c, m, d) => { if (c) console.log('PASS - ' + m); else { fails++; console.log('FAIL - ' + m + (d ? '\n     ' + d : '')); } };
const rid = 'spokane-county-permits-xls';
const run = (name, type_raw = 'Residential New Dwelling', registry_id = rid) =>
  HS.residentialActivity({ registry_id, type_raw, name: type_raw + ' ' + name });
const real = [
  'SINGLE-FAMILY DWELLING W/GARAGE AND ROOF MOUNTED SOLAR, ELECTRIC (GSL 12)',
  'SINGLE-FAMILY DWELLING W/ATTACHED CARPORT, ELECTRIC (GSL 12)',
  'SINGLE FAMILY DWELLING WITH ATTACHED RV BAY AND GARAGE WITH ROOF MOUNTED SOLAR-ELEC (GSL 12)',
  'NEW SFR W/ ATTACHED GARAGE WITH ATTACHED SHOP AND CARPORT BY BREEZEWAY - 12 GSL',
  'NEW SINGLE FAMILY RESIDENCE WITH CRAWL SPACE, COVERED PATIO, GARAGE, GAS HEAT.',
  'CONSTRUCT A DETACHED ADU W/ AN ATTACHED GARAGE AND COVERED PATIO- 12 GSL',
  'SINGLE-FAMILY DWELLING W/GARAGE, ROOF MOUNTED SOLAR, AND ATTACHED ADU, GAS (GSL 12)',
  'NEW HOME INCLUDING PORCH AND DECK'
];
for (const n of real) {
  const a = run(n);
  ok(a.verdict === 'DEVELOPMENT' && a.rule === 'DWELLING_WITH_ATTACHED_OBJECT', `a home built with an attached object is development: ${n.slice(0, 60)}`, JSON.stringify(a));
}
const stay = [
  'NEW CARPORT FOR EXISTING HOME',
  'CARPORT FOR NEW HOME WITH SOLAR',                 // the object comes BEFORE the dwelling noun's connector? no: home WITH solar, but carport leads
  'NEW DECK ON EXISTING HOME WITH STAIRS',
  'NEW DWELLING PATIO',
  'NEW CARPORT',
  'REMODEL HOUSE WITH NEW DECK',
  'ADD PATIO TO HOME WITH POOL',
  'CONVERT GARAGE TO ADU WITH PORCH',
  'NEW POOL',
  'NEW DECK AND SOLAR FOR HOUSE'
];
for (const n of stay) {
  const a = run(n);
  ok(a.rule !== 'DWELLING_WITH_ATTACHED_OBJECT', `unchanged (not the dwelling-with rule): ${n}`, JSON.stringify(a));
}
// Previously-routine accessory results that must stay routine.
for (const n of ['NEW CARPORT', 'NEW POOL', 'NEW DWELLING PATIO', 'NEW DECK AND SOLAR FOR HOUSE', 'NEW CARPORT FOR EXISTING HOME']) {
  const a = run(n);
  ok(a.verdict === 'ROUTINE', `still routine: ${n}`, JSON.stringify(a));
}
// A scale noun still wins on its own path; trade work stays routine by class field.
ok(run('NEW 40 UNIT APARTMENT WITH POOL').verdict === 'DEVELOPMENT', 'a large development with a pool is unchanged');
ok(HS.residentialActivity({ registry_id: rid, type_raw: 'Mechanical', name: 'Mechanical SINGLE FAMILY DWELLING W/ SOLAR' }).verdict === 'ROUTINE',
  'a trade class field still outranks it');
// A name that is a plan/case/address LABEL is never read for the dwelling phrase.
ok(HS.RESIDENTIAL_VOCABULARY.dwelling_with.every(p => /^[a-z0-9 ]+$/.test(p)) && HS.RESIDENTIAL_VOCABULARY.dwelling_with_veto.every(p => /^[a-z0-9 ]+$/.test(p)),
  'every dwelling-with phrase is a pure literal (the SQL twin depends on it)');
ok(HS.RESIDENTIAL_VOCABULARY.dwelling_with.length === 24, '8 dwelling nouns x 3 connectors = 24 phrases', String(HS.RESIDENTIAL_VOCABULARY.dwelling_with.length));
process.exit(fails ? 1 : 0);
