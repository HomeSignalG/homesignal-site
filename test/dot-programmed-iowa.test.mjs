// Iowa DOT Five Year Program: Programmed = Approved (founder 2026-12-10, governance 0ah). Fails on the old proposed mapping.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const reg = JSON.parse(fs.readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
const e = reg.arcgis.find((x) => x.registry_id === 'iowa-dot-five-year-program');
assert.ok(e);
assert.deepEqual(e.status_to_bucket.approved, [e.status_const]);
assert.deepEqual(e.status_to_bucket.proposed, []);
assert.ok(/2027-2031/.test(e.status_const));
// the bid-project entries are unrelated and keep their own status words
const bid = reg.arcgis.find((x) => x.registry_id === 'iowa-dot-bid-projects');
assert.deepEqual(bid.status_to_bucket.proposed, ['New']);
console.log('dot-programmed-iowa: ok');
