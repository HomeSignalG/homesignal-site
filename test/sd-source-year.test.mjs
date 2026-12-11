// SD STIP follow-up (founder 2026-12-10): the publisher's FiscalYear is carried as source_year and stored in provenance.
// Offline: the registry maps it, the connector helper keeps only a real year, the connector spreads it, the parked SQL splice is guarded.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const reg = JSON.parse(fs.readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
const sd = reg.arcgis.filter((x) => x.registry_id.startsWith('sd-stip-'));
assert.equal(sd.length, 7);
for (const e of sd) {
  assert.equal(e.column_map.source_year, 'FiscalYear', `${e.registry_id}: source_year maps FiscalYear`);
  assert.ok(e.out_fields.includes('FiscalYear'), `${e.registry_id}: FiscalYear is requested`);
}
const { sourceYearField } = await import('../supabase/functions/get-address-report/sources/source-year.ts');
assert.deepEqual(sourceYearField('2027'), { source_year: '2027' });
assert.deepEqual(sourceYearField(2028), { source_year: '2028' });
assert.deepEqual(sourceYearField(' 2029 '), { source_year: '2029' });
for (const bad of [null, undefined, '', 'Preliminary', '27', '1999', '2101', '2027-2030', 20270]) assert.deepEqual(sourceYearField(bad), {}, String(bad));
const arc = fs.readFileSync('supabase/functions/get-address-report/sources/arcgis.ts', 'utf8');
assert.ok(arc.includes('...sourceYearField(readCol(row, cm.source_year)),'), 'arcgis spreads source_year');
const sql = fs.readFileSync('docs/app-refresh-zip-source-year.sql', 'utf8');
assert.ok(sql.includes("_expect constant text := 'f699b4abfc42fba7716ceb37fe19d0ee'") && /anchor occurs % times/.test(sql) && /reproduce the reviewed body/.test(sql), 'splice is guarded');
assert.ok(fs.existsSync('docs/app-refresh-zip-source-year.rollback.sql'));
console.log('sd-source-year: ok');
