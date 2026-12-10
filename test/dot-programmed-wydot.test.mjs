// WYDOT STIP: Programmed = Approved (founder 2026-12-10, governance 0ag). Fails on the old proposed mapping.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const reg = JSON.parse(fs.readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
for (const id of ['wydot-stip-projects', 'wydot-stip-projects-lines']) {
  const e = reg.arcgis.find((x) => x.registry_id === id);
  assert.ok(e, id);
  assert.deepEqual(e.status_to_bucket.approved, [e.status_const], `${id}: approved`);
  assert.deepEqual(e.status_to_bucket.proposed, [], `${id}: nothing proposed`);
  assert.equal(e.extra_where, 'drft_year >= 2026', `${id}: window unchanged`);
}
console.log('dot-programmed-wydot: ok');
