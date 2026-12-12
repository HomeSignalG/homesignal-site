// Offline pin for the ZIP-scope validator: its decision self-test, the run() reader against a fake database
// (a violating ZIP must FAIL, a clean one PASS, an unreadable read must THROW, never pass), and a source check
// that the validator contains no radius/centroid logic. No network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selfTest, evaluateZip } from '../scripts/lib/zip-polygon-membership.mjs';
import { run } from '../scripts/verify-zip-polygon-membership.mjs';

for (const r of selfTest()) assert.ok(r.ok, 'self-test: ' + r.name);

const square = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };
const mk = (rowsByZip, boundaryByZip, { rowsStatus = 200, boundaryStatus = 200 } = {}) => async (url, opts) => {
  const u = String(url);
  if (u.includes('/rpc/app_zcta_boundary')) {
    const zip = JSON.parse(opts.body).p_zip;
    return { ok: boundaryStatus === 200, status: boundaryStatus, json: async () => boundaryByZip[zip] };
  }
  const zip = /zip=eq\.(\d{5})/.exec(u)[1];
  return { ok: rowsStatus === 200, status: rowsStatus, json: async () => rowsByZip[zip] || [] };
};
const cfg = { SUPABASE_URL: 'https://x.invalid', APIKEY: 'k' };
const good = { status: 'boundary_complete', geometry: square };
const quiet = () => {};

// violating ZIP fails
assert.equal(await run({ zips: ['11111'], config: cfg, log: quiet, fetchImpl: mk({ '11111': [{ lat: 5, lng: 5 }, { lat: 50, lng: 50 }] }, { '11111': good }) }), 1);
// clean ZIP passes
assert.equal(await run({ zips: ['22222'], config: cfg, log: quiet, fetchImpl: mk({ '22222': [{ lat: 5, lng: 5 }] }, { '22222': good }) }), 0);
// no polygon but stored rows fails (no radius fallback)
assert.equal(await run({ zips: ['33333'], config: cfg, log: quiet, fetchImpl: mk({ '33333': [{ lat: 5, lng: 5 }] }, { '33333': { status: 'not_measured', geometry: null } }) }), 1);
// an unreadable read throws, never "passes"
await assert.rejects(run({ zips: ['44444'], config: cfg, log: quiet, fetchImpl: mk({}, { '44444': good }, { rowsStatus: 500 }) }), /NOT a pass/);
await assert.rejects(run({ zips: ['44444'], config: cfg, log: quiet, fetchImpl: mk({}, {}, { boundaryStatus: 500 }) }), /NOT a pass/);
// a ZIP whose rows sit just outside the edge fails: nearness never counts
assert.equal(evaluateZip('55555', [{ lat: 5, lng: 10.0001 }], good).ok, false);

// the validator carries no radius/centroid method
for (const f of ['../scripts/lib/zip-polygon-membership.mjs', '../scripts/verify-zip-polygon-membership.mjs']) {
  const code = readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/radius|centroid|haversine|within_circle|miles/i.test(code), f + ' must contain no radius or centroid logic');
}
console.log('zip-polygon-membership: all checks passed');
