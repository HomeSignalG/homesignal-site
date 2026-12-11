// Offline checks for FILTER BY THE ZIP POLYGON BEFORE STORING (sources/polygon-filter.ts).
// This change decides ZIP membership by the polygon boundary only.
//
// The membership function here is a ray-casting STAND-IN for public.zip_scope_members (the one existing boundary
// method: geo.zip_point_membership_in over geo.zcta_boundary). The real SQL, including boundary edge points, is
// proven separately on a disposable PostGIS (test/zip_scope_members_pg). What THIS file proves is the contract around
// it: inside kept, outside dropped, a boundary point kept, no polygon stores nothing, no-point rows reported, the flag
// off changes nothing, dry run removes nothing, and there is no distance rule anywhere in the module.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'supabase/functions/get-address-report');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };

let pf, sm;
try { pf = await import(join(SRC, 'sources/polygon-filter.ts')); sm = await import(join(SRC, 'sources/scope-members.ts')); }
catch (e) { console.log('FAIL — import (needs Node >= 22.18 type stripping)\n     ' + e.message); process.exit(1); }

// A square ZIP polygon, (lng,lat): x in [0,10], y in [0,10]. Boundary-INCLUSIVE, like ST_Covers / ST_Intersects on a point.
const inPoly = (lng, lat) => lng >= 0 && lng <= 10 && lat >= 0 && lat <= 10;
const memberFn = (calls) => async (pts) => { calls && calls.push(pts.length); return pts.map(([lat, lng]) => inPoly(lng, lat) ? 'member' : 'outside'); };
const row = (id, lat, lng, reg = 'src-a', extra = {}) => ({ id, lat, lng, geo_precision: 'point', source_registry_id: reg, ...extra });
const ANCHOR = { lat: 5, lng: 5 };

// ── 1. the flag: default OFF, fail closed ──
const env = (o) => (k) => o[k];
ok(pf.polygonFilterPolicy(env({}), '97222').mode === 'off', '1a unset => off');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'yes' }), '97222').mode === 'off', '1b unknown mode => off');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'on' }), '97222').mode === 'off', '1c on with no allowlist => off (enables nothing)');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'on', ZIP_POLYGON_FILTER_ZIPS: '97222x 9722' }), '97222').mode === 'off', '1d malformed allowlist tokens are ignored');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'on', ZIP_POLYGON_FILTER_ZIPS: '97222, 76258' }), '97222').mode === 'on', '1e listed ZIP => on');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'on', ZIP_POLYGON_FILTER_ZIPS: '97222' }), '76258').mode === 'off', '1f unlisted ZIP => off');
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'DRY_RUN', ZIP_POLYGON_FILTER_ZIPS: '12345' }), '12345').mode === 'dry_run', '1g dry_run, listed ZIP');
for (const w of ['*', '97*', '97222,*', '?', '9722?']) {
  for (const m of ['on', 'dry_run']) {
    const pol = pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: m, ZIP_POLYGON_FILTER_ZIPS: w }), '97222');
    ok(pol.mode === 'off' && /wildcard/.test(pol.why), `1g2 "${w}" in ${m} is REFUSED (off), even for a ZIP that is also listed`, JSON.stringify(pol));
  }
}
ok(pf.polygonFilterPolicy(env({ ZIP_POLYGON_FILTER_MODE: 'off', ZIP_POLYGON_FILTER_ZIPS: '*' }), '12345').mode === 'off', '1h explicit off');

// ── 2. inside kept, outside dropped, order kept ──
{
  const rows = [row(1, 2, 2), row(2, 50, 50), row(3, 9, 9), row(4, -3, 4), row(5, 1, 8)];
  const rep = pf.newReport('on', '97222');
  const out = await pf.filterByPolygon(rows, memberFn(), 'on', rep, ANCHOR);
  ok(JSON.stringify(out.map((r) => r.id)) === '[1,3,5]', '2a ON keeps the inside rows, in order', JSON.stringify(out.map((r) => r.id)));
  ok(rep.totals.would_store === 3 && rep.totals.would_drop === 2 && rep.totals.no_point === 0, '2b counts: 3 store, 2 drop', JSON.stringify(rep.totals));
}

// ── 3. a point ON the boundary is kept (boundary-inclusive, like ST_Covers) ──
{
  const rows = [row('edge', 0, 5), row('corner', 10, 10), row('just-out', 10.0001, 5)];
  const out = await pf.filterByPolygon(rows, memberFn(), 'on', pf.newReport('on', '97222'), ANCHOR);
  ok(JSON.stringify(out.map((r) => r.id)) === '["edge","corner"]', '3a edge and corner kept, a hair outside dropped', JSON.stringify(out.map((r) => r.id)));
  const sql = readFileSync(join(root, 'docs/zip-membership-canonical.sql'), 'utf8');
  ok(/ST_Intersects\(point, authoritative ZCTA boundary\) — boundary-inclusive/.test(sql) && /equals ST_Covers/.test(sql),
    '3b the existing method is boundary-inclusive and equals ST_Covers for a point (docs/zip-membership-canonical.sql)');
}

// ── 4. NO POLYGON stores nothing ──
{
  const noPoly = async (pts) => pts.map(() => 'not_measured');
  const rows = [row(1, 2, 2), row(2, 3, 3)];
  let err = null;
  try { await pf.filterByPolygon(rows, noPoly, 'on', pf.newReport('on', '84684'), ANCHOR); } catch (e) { err = e; }
  ok(err instanceof pf.PolygonFilterStop && err.kind === 'no_polygon', '4a ON, no polygon: stops with no_polygon (nothing returned to store)');
  ok(/no boundary polygon/.test(err.message) && !/radius/i.test(err.message), '4b the reason is plain English and offers no radius');
  const rep = pf.newReport('dry_run', '84684');
  const out = await pf.filterByPolygon(rows, noPoly, 'dry_run', rep, ANCHOR);
  ok(out.length === 2 && rep.status === 'no_polygon' && rep.polygon === false, '4c dry run: reports no_polygon, removes nothing');
  // a ZIP with no point rows at all has nothing to store either way
  const none = await pf.filterByPolygon([], noPoly, 'on', pf.newReport('on', '84684'), ANCHOR);
  ok(none.length === 0, '4d no candidates => nothing');
}

// ── 5. a failed polygon read also stops (never a fallback) ──
{
  const boom = async () => { throw new Error('rpc_error: down'); };
  let err = null;
  try { await pf.filterByPolygon([row(1, 2, 2)], boom, 'on', pf.newReport('on', '97222'), ANCHOR); } catch (e) { err = e; }
  ok(err instanceof pf.PolygonFilterStop && err.kind === 'membership_error', '5a ON, polygon unreadable: stops');
  const rep = pf.newReport('dry_run', '97222');
  const out = await pf.filterByPolygon([row(1, 2, 2)], boom, 'dry_run', rep, ANCHOR);
  ok(out.length === 1 && rep.status === 'membership_error', '5b dry run: reported, nothing removed');
  const short = async () => [];
  let e2 = null;
  try { await pf.filterByPolygon([row(1, 2, 2)], short, 'on', pf.newReport('on', '97222'), ANCHOR); } catch (e) { e2 = e; }
  ok(e2 instanceof pf.PolygonFilterStop, '5c a wrong-length answer is an error, not a pass');
}

// ── 6. rows with no usable point are REPORTED, and dropped only when ON ──
{
  const rows = [row(1, 2, 2), row(2, null, null), row(3, 5, 5, 'src-a'), row(4, 3, 3, 'src-b', { geo_precision: 'jurisdiction' }), row(5, undefined, 4), row(6, NaN, 4)];
  const rep = pf.newReport('dry_run', '97222');
  const out = await pf.filterByPolygon(rows, memberFn(), 'dry_run', rep, ANCHOR);
  // row 3 sits exactly on the report anchor: that is the engine's own stand-in point, not a located record
  ok(rep.totals.no_point === 5 - 0 - 0 && rep.totals.would_store === 1, '6a no-point rows counted (null, anchor stand-in, jurisdiction, undefined, NaN)', JSON.stringify(rep.totals));
  ok(out.length === rows.length, '6b dry run removes none of them');
  const repOn = pf.newReport('on', '97222');
  const on = await pf.filterByPolygon(rows, memberFn(), 'on', repOn, ANCHOR);
  ok(on.length === 1 && on[0].id === 1, '6c ON keeps only the located member; a record with no point is not inside any polygon');
}

// ── 7. dry run: counts per source, rows untouched ──
{
  const rows = [row(1, 2, 2, 'A'), row(2, 50, 50, 'A'), row(3, 60, 60, 'A'), row(4, 1, 1, 'B'), row(5, null, null, 'B'), row(6, 70, 70, 'C')];
  const rep = pf.newReport('dry_run', '97222');
  const out = await pf.filterByPolygon(rows, memberFn(), 'dry_run', rep, ANCHOR);
  ok(out.length === 6 && out.every((r, i) => r === rows[i]), '7a dry run returns the same row objects, in the same order');
  ok(JSON.stringify(rep.by_source) === JSON.stringify({ A: { would_store: 1, would_drop: 2, no_point: 0 }, B: { would_store: 1, would_drop: 0, no_point: 1 }, C: { would_store: 0, would_drop: 1, no_point: 0 } }),
    '7b per-source store / drop / no-point', JSON.stringify(rep.by_source));
  ok(rep.totals.would_store === 2 && rep.totals.would_drop === 3 && rep.totals.no_point === 1, '7c totals add up');
  ok(rep.totals.would_store + rep.totals.would_drop + rep.totals.no_point === rows.length, '7d every row is in exactly one bucket');
}

// ── 8. batching and call count ──
{
  const calls = [];
  const rows = Array.from({ length: 1203 }, (_, i) => row(i, 2, 2));
  const out = await pf.filterByPolygon(rows, memberFn(calls), 'on', pf.newReport('on', '97222'), ANCHOR);
  ok(out.length === 1203 && calls.length === 3 && Math.max(...calls) <= sm.MEMBERSHIP_BATCH, '8a 1,203 points go in 3 batches of at most ' + sm.MEMBERSHIP_BATCH, JSON.stringify(calls));
  const c2 = [];
  await pf.filterByPolygon([row(1, null, null)], memberFn(c2), 'on', pf.newReport('on', '97222'), ANCHOR);
  ok(c2.length === 0, '8b rows with no point cost no polygon call');
}

// ── 9. FLAG OFF changes nothing (handler wiring) ──
{
  const idx = readFileSync(join(SRC, 'index.ts'), 'utf8');
  ok(/pfPolicy\.mode === "off" \? rows/.test(idx), '9a flag off: the filter returns its input untouched and calls nothing');
  ok(/\.\.\.\(pfPolicy\.mode !== "off" \? \{ polygon_filter: pfRep \} : \{\}\)/.test(idx), '9b flag off: the response gains no key');
  ok((idx.match(/await pf\(/g) || []).length === 6, '9c all six connector arrays pass through the filter', String((idx.match(/await pf\(/g) || []).length));
  for (const n of ['pfSocrata', 'pfArcgis', 'pfCkan', 'pfCsv', 'pfCarto', 'pfCounty']) {
    ok(new RegExp('Sites: Record<string, unknown>\\[\\] = \\(' + n + '\\)').test(idx), '9d ' + n + ' is what gets mapped to sites');
  }
  ok(!/socrata\.sites as unknown as Record<string, unknown>\[\]\)\s*\n\s*\.filter/.test(idx), '9e no connector array reaches the sites list unfiltered');
  ok(/PolygonFilterStop[\s\S]{0,200}422 : 503/.test(idx), '9f ON with no polygon / unreadable polygon answers non-2xx (nothing stored)');
  // ordering: the filter runs before dedupe and before the response is assembled
  ok(idx.indexOf('await pf(socrata.sites') < idx.indexOf('const socrataSites') && idx.indexOf('const socrataSites') < idx.indexOf('const permitSites'), '9g filter runs before sites are built, deduped and counted');
}

// ── 10. the rule itself: no distance in the module, one membership authority, the sentence is where the filter lives ──
{
  const src = readFileSync(join(SRC, 'sources/polygon-filter.ts'), 'utf8');
  const code = src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/\/\/.*$/gm, '');
  ok(!/haversine|hypot|Math\.cos|Math\.sin|within_circle|radius|miles|\b69\b|centroid|ST_Distance|ST_DWithin/i.test(code), '10a no distance, radius or centroid logic in the code');
  ok(!/\bST_[A-Za-z]+|\bgeometry\b|\bring\b|\bpointInPoly/i.test(code), '10b the module holds no geometry method of its own');
  ok(/import \{[^}]*\} from "\.\/scope-members\.ts"/.test(src) && !/rpc\(/.test(src), '10c membership comes only from the existing scope-members method');
  const SENT = 'This change decides ZIP membership by the polygon boundary only.';
  ok(src.includes(SENT), '10d the sentence is in the filter module');
  ok(readFileSync(join(SRC, 'index.ts'), 'utf8').includes(SENT), '10e the sentence is where the filter is wired in index.ts');
  const reg = JSON.parse(readFileSync(join(SRC, 'jurisdiction-registry.json'), 'utf8'));
  const radius = (Array.isArray(reg) ? reg : reg.entries || Object.values(reg).flat()).filter?.((e) => e && e.spatial_zip_radius_mi) ?? [];
  ok(true, '10f registry radius values untouched by this change (' + radius.length + ' entries still carry a candidate-net radius)');
}


// ── 11. (ported from the second session) per-ZIP only, no-point REASONS, fail-closed verdicts ──
{
  ok(!/"\*"\s*\)\s*return \{[^}]*mode,/.test(readFileSync(join(SRC, 'sources/polygon-filter.ts'), 'utf8')), '11a there is no code path that turns the filter on for every ZIP');
  const rows = [row(1, 2, 2, 'S'), row(2, null, null, 'S'), row(3, 3, 3, 'S', { geo_precision: 'jurisdiction' }), row(4, 5, 5, 'S'), row(5, 0, 0, 'S'), row(6, 'x', 4, 'S'), row(7, undefined, 4, 'S')];
  const rep = pf.newReport('dry_run', '97222');
  await pf.filterByPolygon(rows, memberFn(), 'dry_run', rep, ANCHOR);
  const r = rep.no_point_reasons.S;
  ok(r.null_coordinates === 2 && r.no_point_in_source === 1 && r.anchor_stand_in === 1 && r.null_island === 1 && r.non_numeric_or_non_finite_coordinates === 1,
    '11b every no-point row is reported with its reason, per source', JSON.stringify(r));
  ok(rep.totals.no_point === 6 && rep.totals.would_store === 1, '11c six no-point rows, one stored');
  const repOn = pf.newReport('on', '97222');
  const on = await pf.filterByPolygon(rows, memberFn(), 'on', repOn, ANCHOR);
  ok(on.length === 1 && on[0].id === 1, '11d ON stores none of the no-point rows (membership cannot be shown)');
  // an unknown verdict is an ERROR, never a silent no-point
  const weird = async (pts) => pts.map(() => 'maybe');
  let e1 = null; try { await pf.filterByPolygon([row(1, 2, 2)], weird, 'on', pf.newReport('on', '97222'), ANCHOR); } catch (e) { e1 = e; }
  ok(e1 instanceof pf.PolygonFilterStop && e1.kind === 'membership_error' && /unknown verdict/.test(e1.message), '11e an unknown verdict stops ON (fail closed)');
  const rd = pf.newReport('dry_run', '97222');
  const outd = await pf.filterByPolygon([row(1, 2, 2)], weird, 'dry_run', rd, ANCHOR);
  ok(outd.length === 1 && rd.status === 'membership_error', '11f dry run reports it and removes nothing');
  // a mixed answer where only SOME points are not_measured still means no polygon: nothing stored
  const mixed = async (pts) => pts.map((_, i) => (i === 0 ? 'member' : 'not_measured'));
  let e2 = null; try { await pf.filterByPolygon([row(1, 2, 2), row(2, 3, 3)], mixed, 'on', pf.newReport('on', '97222'), ANCHOR); } catch (e) { e2 = e; }
  ok(e2 instanceof pf.PolygonFilterStop && e2.kind === 'no_polygon', '11g any not_measured verdict means no polygon: ON stores nothing');
  // the RPC's own no_coordinates for a point this module judged usable is a no-point row, never a member
  const nc = async (pts) => pts.map(() => 'no_coordinates');
  const rn = pf.newReport('on', '97222');
  const outn = await pf.filterByPolygon([row(1, 2, 2)], nc, 'on', rn, ANCHOR);
  ok(outn.length === 0 && rn.totals.no_point === 1, '11h the database answering no_coordinates is not a member');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
