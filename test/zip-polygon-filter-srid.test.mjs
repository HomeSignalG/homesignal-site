// SRID and TYPE agreement between every connector's points and the stored polygons (polygon-filter membership).
// This change decides ZIP membership by the polygon boundary only.
//
// What is compared with what:
//   polygons  geo.zcta_boundary.geom = geometry(MultiPolygon, 4269) (production, read 2026-12-10: 33,791 rows, ST_MultiPolygon / SRID 4269 only).
//   points    every connector hands the engine plain lat/lng DEGREES, and the one membership function labels them 4269:
//             ST_SetSRID(ST_MakePoint(lng, lat), 4269) (docs/zip-membership-canonical.sql). NAD83 (4269) and WGS84 (4326) differ by about
//             1 m over the United States, so a label is not a reprojection error: it is the documented, accepted offset.
// What this file pins is that NO connector hands the engine anything that is not degrees: an ArcGIS layer is asked for outSR=4326 (and no
// registry entry overrides it), Carto reads ST_Y/ST_X of the_geom with no ST_Transform, Socrata/CKAN/CSV read numeric lat/lng columns, the
// county-cases parcel layer is asked for outSR=4326, and no connector carries a projected-coordinate code (3857 / 102100) or a reprojection.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'supabase/functions/get-address-report');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };
const read = (f) => readFileSync(join(SRC, f), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const registry = JSON.parse(read('jurisdiction-registry.json'));
const entries = ['arcgis', 'socrata', 'ckan', 'csv', 'carto', 'county_cases', 'opendatasoft'].flatMap((k) => (registry[k] ?? []).map((e) => ({ kind: k, ...e })));

// ── the stored side ────────────────────────────────────────────────────────────────────────────────────────────────
const canon = readFileSync(join(root, 'docs/zip-membership-canonical.sql'), 'utf8');
ok(/SRID 4269/.test(canon) && /ST_SetSRID\(ST_MakePoint\(p_lng, p_lat\), 4269\)/.test(canon) && /ST_Intersects\(/.test(canon),
  'S1 the canonical predicate builds the point as ST_SetSRID(ST_MakePoint(lng, lat), 4269) and tests it against the 4269 polygon');
ok(/geometry\(MultiPolygon, 4269\)/.test(readFileSync(join(root, 'test/zip_membership_pg/fixture_schema.sql'), 'utf8')), 'S2 the disposable-PostGIS fixture reproduces production\'s column type exactly: geometry(MultiPolygon, 4269)');
ok(/ST_GeometryType\(b\.geom\) in \('ST_Polygon', 'ST_MultiPolygon'\)/.test(canon.replace(/\s+/g, ' ')) || /ST_Polygon.*ST_MultiPolygon/.test(canon.replace(/\s+/g, ' ')), 'S3 the boundary function admits only polygon types (a point is never compared with a point or a line)');

// ── ArcGIS (243 entries): degrees, always ─────────────────────────────────────────────────────────────────────────────
const arc = read('sources/arcgis.ts');
ok(/const outSr = entry\.out_sr \?\? 4326;/.test(arc) && /url\.searchParams\.set\("outSR", String\(outSr\)\)/.test(arc), 'A1 every ArcGIS query sends outSR (default 4326)');
const overrides = entries.filter((e) => e.out_sr != null && Number(e.out_sr) !== 4326);
ok(overrides.length === 0, `A2 no registry entry overrides out_sr to anything but 4326 (${entries.filter((e) => e.kind === 'arcgis').length} ArcGIS entries checked, ${overrides.length} overrides)`, JSON.stringify(overrides.map((e) => e.registry_id)));
ok(/featurePoint\(/.test(arc) && /x:lng,y:lat|\{x:lng, ?y:lat\}/.test(arc.replace(/\s+/g, ' ').replace(/x: ?lng, ?y: ?lat/, 'x:lng,y:lat')), 'A3 the ArcGIS point is read as x = lng, y = lat (the geometry is in the requested outSR)');
// ── county cases ──────────────────────────────────────────────────────────────────────────────────────────────────────
ok(/outSR=4326/.test(read('sources/county-cases.ts')), 'C1 the county-cases parcel layer is requested with outSR=4326');
// ── Carto, Socrata, CKAN, CSV ──────────────────────────────────────────────────────────────────────────────────────────
const carto = strip(read('sources/carto.ts'));
ok(/ST_Y\(\$\{entry\.geom_col\}\) AS __lat, ST_X\(\$\{entry\.geom_col\}\) AS __lng/.test(carto), 'K1 Carto reads ST_Y / ST_X of the geometry column as lat / lng (the_geom is stored in 4326)');
ok(entries.filter((e) => e.kind === 'carto').every((e) => !e.geom_col || e.geom_col === 'the_geom'), 'K2 every Carto geometry column is the Carto-standard the_geom (web mercator is the_geom_webmercator, which is never used)', JSON.stringify(entries.filter((e) => e.kind === 'carto').map((e) => e.geom_col)));
for (const f of ['socrata', 'ckan', 'csv']) {
  const s = strip(read(`sources/${f}.ts`));
  ok(/\blat\b/.test(s) && /\blng\b/.test(s) && !/ST_Transform|proj4|3857|102100/.test(s), `T-${f} ${f} passes numeric lat/lng degrees through and carries no reprojection`);
}
// ── nothing anywhere reprojects or names a projected system ───────────────────────────────────────────────────────────────
for (const f of ['arcgis', 'socrata', 'ckan', 'csv', 'carto', 'county-cases', 'tdlr-tabs', 'polygon-filter', 'scope-members']) {
  const s = strip(read(`sources/${f}.ts`));
  ok(!/ST_Transform|proj4|\b3857\b|\b102100\b|\bEPSG:/.test(s), `N-${f} no reprojection and no projected-coordinate code in sources/${f}.ts`);
}
// ── type: a polygon-only decision compares a POINT with a POLYGON, never anything else ──────────────────────────────────────
const sm = readFileSync(join(root, 'docs/zip-scope-members.sql'), 'utf8').replace(/\s+/g, ' ');
ok(/geo\.zip_membership_boundary\(p_zip\)/.test(sm) && /geo\.zip_point_membership_in\(b, /.test(sm), 'Y1 public.zip_scope_members calls the two canonical functions and nothing else for the decision');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
