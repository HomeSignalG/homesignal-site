import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreLayer, DAY } from '../scripts/feed_recon/arcgis_org.mjs';

const now = Date.UTC(2026, 11, 6);
const base = { name: 'x', geometryType: 'esriGeometryPoint', dateFields: [], statusFields: [], newestMs: null, recent45: null };

test('a fresh permit layer outranks a static one', () => {
  const live = scoreLayer({ ...base, name: 'Building Permits', dateFields: ['IssueDate'], statusFields: ['Status'], newestMs: now - 5 * DAY, recent45: 10 }, now);
  const stat = scoreLayer({ ...base, name: 'Parks' }, now);
  assert.ok(live.score > stat.score);
  assert.equal(stat.score, 2);
});
test('an old newest date earns less than a recent one, and license text never changes the score', () => {
  const l = { ...base, dateFields: ['d'], newestMs: now - 400 * DAY, recent45: 0 };
  const recent = scoreLayer({ ...l, newestMs: now - 10 * DAY }, now).score;
  assert.ok(recent > scoreLayer(l, now).score);
  assert.equal(scoreLayer({ ...l, license: { copyrightText: 'no commercial use' } }, now).score, scoreLayer(l, now).score);
});

test('survey and damage-assessment layers score zero', () => {
  const r = scoreLayer({ ...base, name: 'survey', service: 'Residential - HCCDA Initial Damage Assessment', dateFields: ['d'], statusFields: ['Status'], newestMs: now - DAY, recent45: 25 }, now);
  assert.equal(r.score, 0);
});
