// NCDOT STIP: 5 + 5 split (founder 2026-12-10, governance 0ae). Fails on the old all-proposed constant.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const reg = JSON.parse(fs.readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
const PE = 'FUNDED FOR PRELIMINARY ENGINEERING ONLY';
function bucket(e, year) {
  for (const k of ['approved', 'proposed', 'operating']) if (e.status_to_bucket[k].includes(year)) return k;
  return 'exclude';
}
for (const id of ['ncdot-stip-projects-points', 'ncdot-stip-projects-lines']) {
  const e = reg.arcgis.find((x) => x.registry_id === id);
  assert.ok(e, id);
  assert.equal(e.status_const, undefined, `${id}: no status_const`);
  assert.equal(e.column_map.status_raw, 'ConstructionYear');
  for (let y = 2026; y <= 2030; y++) assert.equal(bucket(e, String(y)), 'approved', `${id} ${y}`);
  for (let y = 2031; y <= 2035; y++) assert.equal(bucket(e, String(y)), 'proposed', `${id} ${y}`);
  assert.equal(bucket(e, PE), 'proposed');
  assert.equal(bucket(e, 'NOT FUNDED'), 'exclude');
  assert.ok(e.extra_where.includes(PE) && !/NOT FUNDED/.test(e.extra_where));
}
// mutation: the old mapping (everything proposed) must be caught by the checks above
const old = { status_to_bucket: { approved: [], proposed: ['Programmed in the NCDOT 2026-2035 State Transportation Improvement Program'], operating: [] } };
assert.notEqual(bucket(old, '2027'), 'approved');
console.log('dot-programmed-ncdot: ok');
