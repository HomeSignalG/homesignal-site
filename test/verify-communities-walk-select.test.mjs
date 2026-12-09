// The rotating-quarter walk selection (scripts/lib/walk-select.mjs) and the canary file it is paired with.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectWalk, dayOfYearUTC } from '../scripts/lib/walk-select.mjs';

const rows = Array.from({ length: 400 }, (_, i) => ({ zip: String(10000 + i * 7).padStart(5, '0'), state: 'XX' }));
const canary = ['10007', '10700', '99999'];            // 99999 is not in the registry

// 1. each ZIP is walked in exactly one quarter, and the four quarters together cover every ZIP
const seen = new Map();
for (let q = 0; q < 4; q++) {
  const s = selectWalk(rows, { rotate: 'quarter', quarter: q, canary: [] });
  assert.equal(s.walked.length, 100, `quarter ${q} walks a quarter`);
  for (const r of s.walked) seen.set(r.zip, (seen.get(r.zip) || 0) + 1);
}
assert.equal(seen.size, 400); assert.ok([...seen.values()].every((n) => n === 1));

// 2. the canary is in EVERY quarter, once, and a missing one is reported, not dropped silently
for (let q = 0; q < 4; q++) {
  const s = selectWalk(rows, { rotate: 'quarter', quarter: q, canary });
  const zips = s.walked.map((r) => r.zip);
  assert.ok(zips.includes('10007') && zips.includes('10700'));
  assert.equal(new Set(zips).size, zips.length, 'no ZIP twice');
  assert.deepEqual(s.canary_missing, ['99999']); assert.equal(s.canary_in_run, 2);
}

// 3. the quarter follows the date: day-of-year mod 4, UTC
assert.equal(dayOfYearUTC(new Date('2026-01-01T00:00:00Z')), 1);
assert.equal(dayOfYearUTC(new Date('2026-12-04T23:59:59Z')), 338);
assert.equal(selectWalk(rows, { rotate: 'quarter', now: new Date('2026-12-04T09:17:00Z') }).quarter, 338 % 4);
assert.equal(selectWalk(rows, { rotate: 'quarter', now: new Date('2026-12-05T09:17:00Z') }).quarter, 339 % 4);

// 4. spread: a quarter is not one end of the ZIP range
const q0 = selectWalk(rows, { rotate: 'quarter', quarter: 0 }).walked;
assert.ok(q0[0].zip < '10100' && q0[q0.length - 1].zip > '12500');

// 5. no rotation: every ZIP, or the first N for a capped run (behaviour unchanged)
assert.equal(selectWalk(rows, {}).walked.length, 400);
assert.equal(selectWalk(rows, { sample: 150 }).walked.length, 150);

// 6. the committed canary file: ~100 ZIPs, unique, every state, every page type
const c = JSON.parse(readFileSync(new URL('../scripts/lib/verify-communities-canary.json', import.meta.url), 'utf8')).zips;
assert.ok(c.length >= 95 && c.length <= 105, 'about 100 canary ZIPs: ' + c.length);
assert.equal(new Set(c.map((z) => z.zip)).size, c.length);
assert.ok(c.every((z) => /^\d{5}$/.test(z.zip)));
assert.equal(new Set(c.filter((z) => z.state).map((z) => z.state)).size, 50, 'every state');
for (const k of ['pass-indexable-median', 'pass-noindex', 'coverage_coming', 'coverage-panel:specialized_zip', 'coverage-panel:verification_pending', 'coverage-panel:unverified']) {
  assert.ok(c.some((z) => z.kind === k), 'page type ' + k);
}
// the workflow keeps its promises
const y = readFileSync(new URL('../.github/workflows/verify-communities.yml', import.meta.url), 'utf8');
assert.ok(!/^\s*push:/m.test(y), 'no push trigger');
assert.match(y, /cron: '17 9 \* \* \*'/);
assert.match(y, /verify-capped:[\s\S]*timeout-minutes: 20/);
assert.match(y, /ROTATE: \$\{\{ github\.event_name == 'schedule' && 'quarter' \|\| '' \}\}/);
console.log('verify-communities walk selection: all checks passed');
