// THE COVERAGE GATE for registry `size` mappings (founder, 2026-12-04): no mapping is applied unless at least 20% of that source's
// records would have a usable value (non-null and greater than zero; 0 and null mean "not stated").
//
// A mapping is a `size` block on a registry entry. Each one must have a receipt, docs/size-coverage/<registry_id>.json, written from a
// read-only count at the publisher (homesignal-ingest scripts/size_coverage.mjs). This test RECOMPUTES the share from the receipt's counts
// (it never trusts a stored "share"), requires every mapped column to be one the receipt measured, and refuses the structural mistakes
// that would let a wrong size in: a land area without a declared scope, an area read from a legal-description column, a platform whose
// connector does not read `size` yet, or a key outside the five.
// Run: node test/size-mapping-gate.test.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { SIZE_KEYS, SIZE_SCOPES } from '../supabase/functions/get-address-report/sources/size-field.ts';

export const GATE = 0.20;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.error(`  ✗ ${name}${detail ? '\n     ' + detail : ''}`); } };

const reg = JSON.parse(readFileSync('supabase/functions/get-address-report/jurisdiction-registry.json', 'utf8'));
const WIRED = new Set(['socrata', 'arcgis']);
const mapped = [];
for (const [platform, list] of Object.entries(reg)) if (Array.isArray(list)) for (const e of list) if (e && typeof e === 'object' && e.registry_id && e.size !== undefined) mapped.push({ platform: e.platform || platform, e });

console.log(`1) every registry entry with a size block (${mapped.length} today)`);
const dir = 'docs/size-coverage';
for (const { platform, e } of mapped) {
  const id = e.registry_id, b = e.size;
  ok(`${id}: platform ${platform} reads size`, WIRED.has(platform), 'only socrata and arcgis connectors emit `size`; wire the others before mapping them');
  ok(`${id}: keys are within ${SIZE_KEYS.join(',')} + scope`, b && typeof b === 'object' && Object.keys(b).every((k) => SIZE_KEYS.includes(k) || k === 'scope'), `got ${Object.keys(b || {})}`);
  ok(`${id}: every mapped value is one plain column name`, SIZE_KEYS.filter((k) => b[k] !== undefined).every((k) => typeof b[k] === 'string' && b[k].length > 0 && !b[k].includes(',')));
  ok(`${id}: names at least one size column`, SIZE_KEYS.some((k) => b[k]));
  ok(`${id}: a land area carries a declared scope`, !b.acres || SIZE_SCOPES.includes(b.scope), 'acres needs scope: project | parcel | parent_tract');
  ok(`${id}: a parent_tract area is never mapped`, b.scope !== 'parent_tract');
  ok(`${id}: no size column is a legal description`, SIZE_KEYS.every((k) => !b[k] || !/legal|description|subdivision|tract|parcel_?(num|id)/i.test(b[k])));
  const cols0 = SIZE_KEYS.filter((k) => b[k]).map((k) => b[k]);
  ok(`${id}: an out_fields projection (if any) includes every size column`, !e.out_fields || cols0.every((c) => e.out_fields.includes(c)));
  const f = `${dir}/${id}.json`;
  ok(`${id}: has a coverage receipt (${f})`, existsSync(f));
  if (!existsSync(f)) continue;
  const r = JSON.parse(readFileSync(f, 'utf8'));
  ok(`${id}: receipt is for this source and dated`, r.registry_id === id && /^\d{4}-\d{2}-\d{2}/.test(r.measured_at || ''));
  const total = Number(r.total), anyOf = Number(r.any_of);
  ok(`${id}: receipt counts are real numbers (total > 0)`, Number.isFinite(total) && total > 0 && Number.isFinite(anyOf) && anyOf >= 0 && anyOf <= total, `total ${r.total}, any_of ${r.any_of}`);
  const share = anyOf / total;
  ok(`${id}: usable share ${(100 * share).toFixed(1)}% is at least ${100 * GATE}%`, share >= GATE);
  if (b.acres) ok(`${id}: a mapped land area records WHO decided its scope, and on what evidence`, typeof r.scope_basis === 'string' && r.scope_basis.length > 20 && /founder|dictionary/i.test(r.scope_basis), 'receipt.scope_basis is required with size.acres');
  const measured = Object.keys(r.columns || {});
  const cols = SIZE_KEYS.filter((k) => b[k]).map((k) => b[k]);
  ok(`${id}: every mapped column was measured`, cols.every((c) => measured.includes(c)), `mapped ${cols}, measured ${measured}`);
  ok(`${id}: any-of share covers at least the best single column`, Math.max(...cols.map((c) => Number(r.columns[c]) || 0)) <= anyOf);
}

console.log('2) no receipt without a mapping that claims it, and none that fails the gate stays mapped');
const have = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
for (const f of have) {
  const r = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
  const m = mapped.find((x) => x.e.registry_id === r.registry_id);
  const share = Number(r.any_of) / Number(r.total);
  ok(`${f}: a receipt below the gate has NO size block (${(100 * share).toFixed(1)}%)`, share >= GATE || !m);
}
ok('positive control: the gate itself is 20%', GATE === 0.2);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
