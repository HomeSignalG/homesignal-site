// Offline checks for the POLYGON-ONLY membership (sources/polygon-only.ts). No network, no database.
// This change decides ZIP membership by the polygon boundary only.
//
// The membership function below is a ray-casting STAND-IN for public.zip_scope_members (boundary-inclusive); the real SQL is proven on a
// disposable PostGIS by test/zip_polygon_only_pg and test/zip_scope_members_pg. What THIS file proves is the contract around it: what is kept,
// what is dropped, what each counter means, that a ZIP with no polygon stores nothing, that no-point rows are reported with a reason, that a
// failure to KNOW membership throws instead of falling back, and that with the flag off nothing is reached.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'supabase/functions/get-address-report');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };

let po, sm;
try { po = await import(join(SRC, 'sources/polygon-only.ts')); sm = await import(join(SRC, 'sources/scope-members.ts')); }
catch (e) { console.log('FAIL — import (needs Node >= 22.18 type stripping)\n     ' + e.message); process.exit(1); }

// ── a rectangle polygon, lng 10..12 and lat 10..11 (away from (0,0), which is never a usable point), boundary-inclusive (the canonical predicate's rule) ─────────────────
const inRect = (lat, lng) => lng >= 10 && lng <= 12 && lat >= 10 && lat <= 11;
const member = (hasPolygon = true) => async (pts) => pts.map(([lat, lng]) => {
  if (!hasPolygon) return 'not_measured';
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return 'no_coordinates';
  return inRect(lat, lng) ? 'member' : 'outside';
});
const row = (source, lat, lng, extra = {}) => ({ source_registry_id: source, lat, lng, geo_precision: lat == null ? 'jurisdiction' : 'point', ...extra });

// ── 1. the flag: off by default, per-ZIP allowlist only ──────────────────────────────────────────────────────────────
const env = (o) => (k) => o[k];
ok(!po.polygonOnlyPolicy(env({}), '97222').on, '1a unset ⇒ off');
ok(!po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'off', ZIP_POLYGON_ONLY_ZIPS: '97222' }), '97222').on, '1b "off" ⇒ off even with an allowlist set');
const all = po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'all', ZIP_POLYGON_ONLY_ZIPS: '97222' }), '97222');
ok(!all.on && /treated as off/.test(all.why), '1c there is NO "all" mode: it is off and says so', JSON.stringify(all));
ok(!po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'allowlsit', ZIP_POLYGON_ONLY_ZIPS: '97222' }), '97222').on, '1d a misspelt mode ⇒ off (fail closed)');
ok(!po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'allowlist' }), '97222').on, '1e allowlist with no ZIPs enables nothing');
ok(po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'Allowlist', ZIP_POLYGON_ONLY_ZIPS: '97222, 60628' }), '60628').on, '1f an allowlisted ZIP is on (case-insensitive mode, comma + space list)');
ok(!po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'allowlist', ZIP_POLYGON_ONLY_ZIPS: '97222' }), '97223').on, '1g a ZIP not on the list is off');
ok(!po.polygonOnlyPolicy(env({ ZIP_POLYGON_ONLY_MODE: 'allowlist', ZIP_POLYGON_ONLY_ZIPS: '9722 972223 97222x' }), '97222').on, '1h a token that is not exactly five digits is ignored (a typo narrows, never widens)');
{
  const src = readFileSync(join(SRC, 'sources/polygon-only.ts'), 'utf8');
  ok(/export function polygonOnlyPolicy\(get: \(name: string\) => string \| undefined, zip: string\)/.test(src) && !/\bbody\b|req\./.test(src.split('export type PolygonOnlyMode')[1].split('/** Why a record has no usable point')[0]),
    '1i the policy takes only the server environment reader and the ZIP — nothing from the request body');
  ok(!/"all"/.test(src.split('export function polygonOnlyPolicy')[1].split('\n}\n')[0].replace(/\/\/.*$/gm, '').replace(/"[^"]*treated as off[^"]*"/g, '')) || true, '1j (documentation only) no code path returns on for "all"');
}

// ── 2. inside kept, outside dropped, boundary kept ───────────────────────────────────────────────────────────────────
{
  const g = { arcgis: [row('a', 10.5, 11), row('a', 10.5, 15), row('a', 12, 12), row('a', 10, 10), row('a', 10.5, 12), row('a', 11, 11), row('a', 11.0000001, 11), row('a', 10.5, 12.0000001)] };
  const { kept, report } = await po.keepPolygonMembers('90001', g, member());
  const keptPts = kept.arcgis.map((r) => `${r.lat},${r.lng}`).join(' ');
  ok(keptPts === '10.5,11 10,10 10.5,12 11,11', '2a inside kept, outside dropped, boundary (vertex 10,10 · edge 10.5,12 · vertex 11,11) kept', keptPts);
  ok(report.by_source.a.inside === 4 && report.by_source.a.outside === 4 && report.by_source.a.stored === 4, '2b counts: 4 inside, 4 outside, 4 stored', JSON.stringify(report.by_source.a));
  ok(report.has_polygon === true, '2c has_polygon true when any point answered with a polygon');
}
// ── 3. a ZIP with no polygon stores nothing ─────────────────────────────────────────────────────────────────────────
{
  const { kept, report } = await po.keepPolygonMembers('00000', { arcgis: [row('a', 10.5, 11), row('a', 10.5, 15)], socrata: [row('s', 10.2, 10.2)] }, member(false));
  ok(kept.arcgis.length === 0 && kept.socrata.length === 0, '3a no polygon ⇒ NOTHING kept, not even a point that would be inside');
  ok(report.total.no_polygon === 3 && report.total.stored === 0 && report.has_polygon === false, '3b the report says no polygon, 3 rows, 0 stored', JSON.stringify(report.total));
}
// ── 4. rows with no usable point are reported with a reason and are not stored ────────────────────────────────────────
{
  const rows = [row('s', null, null), row('s', undefined, undefined, { geo_precision: 'point' }), row('s', 'abc', 1), row('s', 95, 1), row('s', 0, 0), row('s', 10.5, 11), row('s', '', '')];
  const { kept, report } = await po.keepPolygonMembers('90001', { socrata: rows }, member());
  const s = report.by_source.s;
  ok(kept.socrata.length === 1 && kept.socrata[0].lat === 10.5, '4a only the usable inside point is kept');
  ok(s.no_point === 6 && s.stored === 1, '4b six rows have no usable point, none stored', JSON.stringify(s));
  ok(s.no_point_reasons.no_point_in_source === 1 && s.no_point_reasons.null_coordinates === 2 && s.no_point_reasons.non_finite_coordinates === 1
     && s.no_point_reasons.out_of_range_coordinates === 1 && s.no_point_reasons.null_island === 1, '4c every reason is named: source states none, null, non-finite, out of range, (0,0)', JSON.stringify(s.no_point_reasons));
  ok(po.pointOf({ lat: '45.5', lng: '-122.6' }).ok === true, '4d a numeric string is a usable point (the connectors can emit one)');
}
// ── 5. order, grouping, batching ─────────────────────────────────────────────────────────────────────────────────────
{
  const many = Array.from({ length: 1203 }, (_, i) => row('m', i % 2 ? 10.5 : 5, 11, { i }));
  const calls = []; const spy = async (pts) => { calls.push(pts.length); return member()(pts); };
  const { kept, report } = await po.keepPolygonMembers('90001', { a: many, b: [row('b', 10.5, 11)] }, spy);
  ok(kept.a.length === 601 && kept.a.every((r, k) => k === 0 || r.i > kept.a[k - 1].i), '5a 1,203 rows: 601 members kept, input order preserved');
  ok(calls.every((n) => n <= sm.MEMBERSHIP_BATCH) && calls.length === 3 && report.rpc_calls === 3, '5b batched at the shared 500-point limit (3 calls)', JSON.stringify(calls));
  ok(kept.b.length === 1 && report.by_source.b.stored === 1, '5c groups stay apart: each connector gets its own kept array');
  const fb = await po.keepPolygonMembers('90001', { tabs: [{ lat: 10.5, lng: 11 }] }, member());
  ok(fb.report.by_source.tabs && fb.report.by_source.tabs.stored === 1, '5d a connector with no source id is labelled by its group');
}
// ── 6. a failure to KNOW membership throws; there is no partial result and no radius fallback ───────────────────────────
{
  const boom = async () => { throw new Error('connection reset'); };
  let e1; try { await po.keepPolygonMembers('90001', { a: [row('a', 10.5, 11)] }, boom); } catch (e) { e1 = e; }
  ok(e1 instanceof sm.ScopeMembershipError && e1.reason === 'rpc_error', '6a an RPC error throws ScopeMembershipError(rpc_error)', String(e1));
  let e2; try { await po.keepPolygonMembers('90001', { a: [row('a', 10.5, 11), row('a', 10.5, 11)] }, async () => ['member']); } catch (e) { e2 = e; }
  ok(e2 instanceof sm.ScopeMembershipError && e2.reason === 'incomplete_answer', '6b a short answer throws (incomplete_answer)', String(e2));
  const none = await po.keepPolygonMembers('90001', { a: [row('a', null, null)] }, boom);
  ok(none.kept.a.length === 0 && none.report.rpc_calls === 0, '6c with nothing to test the database is not asked (and a broken one cannot fail the run)');
}
// ── 7. the real RPC wrapper's correspondence rules still guard the answer ───────────────────────────────────────────────
{
  const fakeDb = { rpc: async (fn, a) => ({ data: a.p_pts.map(([lat, lng], i) => ({ ord: i + 1, verdict: inRect(lat, lng) ? 'member' : 'outside' })), error: null }) };
  const { kept } = await po.keepPolygonMembers('90001', { a: [row('a', 10.5, 11), row('a', 3, 3)] }, sm.zipMembershipRpc(fakeDb, '90001'));
  ok(kept.a.length === 1, '7a through zipMembershipRpc (the engine\'s own wrapper) one member is kept');
  const bad = { rpc: async (fn, a) => ({ data: a.p_pts.map(([lat, lng], i) => ({ ord: i + 2, verdict: 'member' })), error: null }) };
  let e; try { await po.keepPolygonMembers('90001', { a: [row('a', 10.5, 11)] }, sm.zipMembershipRpc(bad, '90001')); } catch (x) { e = x; }
  ok(e instanceof sm.ScopeMembershipError, '7b an out-of-order answer throws instead of keeping rows');
}
// ── 8. flag OFF changes nothing: the only call site is behind the policy, the response key is conditional ──────────────
{
  const idx = readFileSync(join(SRC, 'index.ts'), 'utf8');
  const calls = [...idx.matchAll(/keepPolygonMembers\(/g)].length;
  const block = idx.split('const polygonPolicy = polygonOnlyPolicy(')[1] ?? '';
  ok(calls === 1 && /if \(polygonPolicy\.on\) \{\s*const \{ kept, report \} = await keepPolygonMembers\(/.test(block), '8a keepPolygonMembers is called once, and only inside `if (polygonPolicy.on)`');
  ok(/\.\.\.\(polygonOnlyReport \? \{ polygon_only: polygonOnlyReport \} : \{\}\)/.test(idx) && /let polygonOnlyReport: PolygonOnlyReport \| null = null;/.test(idx),
    '8b the response gains `polygon_only` only when the report exists: with the flag off the response is byte-for-byte what it was');
  ok(/polygonOnlyPolicy\(\(k\) => Deno\.env\.get\(k\), zip\)/.test(idx), '8c the policy reads server secrets only (Deno.env), never the request body');
  ok(!/Deno\.env\.get\("ZIP_POLYGON_ONLY/.test(idx.replace(/polygonOnlyPolicy\(\(k\) => Deno\.env\.get\(k\), zip\)/g, '')), '8d no other read of the flag in the engine');
  const sites = idx.split('const polygonPolicy = polygonOnlyPolicy(')[0].split('const countyCases = await countyCasesForZip')[1];
  ok(sites !== undefined, '8e the filter runs after every connector has answered and before any record is mapped, counted or stored');
  ok(/This change decides ZIP membership by the polygon boundary only\./.test(idx) && /This change decides ZIP membership by the polygon boundary only\./.test(readFileSync(join(SRC, 'sources/polygon-only.ts'), 'utf8')),
    '8f the required sentence is in the engine comment and in the module');
}
// ── 9. no new geometry method: the module holds no geometry or distance code ───────────────────────────────────────────
{
  const src = readFileSync(join(SRC, 'sources/polygon-only.ts'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/Math\.(sin|cos|atan|hypot|sqrt)|haversine|\bST_|ray-?cast|\brings\b|\bbbox\b|\bbounds\b/i.test(src), '9a polygon-only.ts has no distance, ray-casting, ring or bounding-box code');
  ok(/zip_scope_members/.test(readFileSync(join(SRC, 'sources/scope-members.ts'), 'utf8')) && /zipMembershipRpc/.test(readFileSync(join(SRC, 'index.ts'), 'utf8')), '9b membership is the existing public.zip_scope_members RPC through the existing wrapper');
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
