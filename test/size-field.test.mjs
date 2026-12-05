// Offline pins for sources/size-field.ts: the registry `size` block and what a connector emits from it.
// Run: node test/size-field.test.mjs
import { readFileSync } from 'node:fs';
import { sizeField, statedNumber, SIZE_KEYS } from '../supabase/functions/get-address-report/sources/size-field.ts';

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.error(`  ✗ ${name}${detail ? '\n     ' + detail : ''}`); } };
const read = (row, ref) => (ref ? row[ref] : undefined);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('1) 0, null, empty, negative and non-numeric are NOT STATED');
for (const v of [0, '0', '0.0', '', '  ', null, undefined, -3, '-3', 'n/a', 'NaN', Infinity, '600 sq ft', true, {}, []]) ok(`not stated: ${JSON.stringify(v)}`, statedNumber(v) === null);
for (const [v, n] of [[600, 600], ['3,598', 3598], [' 262 ', 262], ['37', 37], ['0.3699', 0.3699], [4, 4]]) ok(`stated: ${JSON.stringify(v)} -> ${n}`, statedNumber(v) === n);

console.log('2) what a connector emits');
const austin = { proposed_no_of_lots: '262', proposed_no_of_units: null, gross_site_area_acres: '37', legal_description: 'LOT 1 OAK RANCH 133.4 ACRES' };
const blockA = { lots: 'proposed_no_of_lots', units: 'proposed_no_of_units', acres: 'gross_site_area_acres', scope: 'project' };
const emitted = sizeField(austin, blockA, read).size;
ok('emits only the stated quantities, with their source columns and scope', emitted.lots === 262 && emitted.acres === 37 && emitted.scope === 'project' && eq(emitted.fields, { acres: 'gross_site_area_acres', lots: 'proposed_no_of_lots' }) && Object.keys(emitted).sort().join() === 'acres,fields,lots,scope');
ok('a null unit is absent, not zero', !('units' in sizeField(austin, blockA, read).size));
ok('nothing stated -> no size key at all', eq(sizeField({ squareFootage: '0' }, { sqft: 'squareFootage' }, read), {}));
ok('no block -> nothing', eq(sizeField(austin, undefined, read), {}));
ok('acres without a declared scope is dropped (never guessed)', eq(sizeField({ a: '5' }, { acres: 'a' }, read), {}));
ok('acres with an unknown scope is dropped', eq(sizeField({ a: '5' }, { acres: 'a', scope: 'whole' }, read), {}));
ok('sqft needs no scope', sizeField({ squareFootage: '3598' }, { sqft: 'squareFootage' }, read).size.sqft === 3598);
ok('a column the block does not name is never read (legal_description acreage cannot leak in)', !JSON.stringify(sizeField(austin, blockA, read)).includes('133'));
ok('only the five size keys exist', eq(SIZE_KEYS, ['acres', 'lots', 'units', 'sqft', 'stories']));

console.log('3) both connectors wire it, once, in the record');
for (const f of ['arcgis', 'socrata']) {
  const src = readFileSync(`supabase/functions/get-address-report/sources/${f}.ts`, 'utf8').replace(/\/\/.*$/gm, '');
  ok(`${f}.ts spreads sizeField(row, entry.size, readCol) into the record`, (src.match(/\.\.\.sizeField\(row, entry\.size, readCol\)/g) || []).length === 1);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
