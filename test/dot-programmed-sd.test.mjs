// SDDOT STIP: Programmed = Approved by layer (founder 2026-12-10, governance 0af). Fails on the old proposed mapping.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const reg = JSON.parse(fs.readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
const sd = reg.arcgis.filter((x) => x.registry_id.startsWith('sd-stip-'));
assert.equal(sd.length, 7, 'seven wired SD layers');
for (const e of sd) {
  assert.deepEqual(e.status_to_bucket.approved, ['Programmed'], `${e.registry_id}: Programmed is approved`);
  assert.deepEqual(e.status_to_bucket.proposed, [], `${e.registry_id}: nothing proposed`);
  assert.equal(e.status_const, 'Programmed');
  assert.ok(!/DOT_STIP_Developmental|2030-2033/i.test(e.service_url), 'developmental layers stay dropped');
}
const old = { status_to_bucket: { proposed: ['Programmed'], approved: [] } };
assert.notDeepEqual(old.status_to_bucket.approved, ['Programmed']); // mutation: old mapping fails the checks above
console.log('dot-programmed-sd: ok');
