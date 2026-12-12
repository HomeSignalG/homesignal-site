// scripts/lib/zip-polygon-membership.mjs — the ONE offline decision for "is this stored point inside its ZIP?".
//
// CLAUDE.md, "ZIP SCOPE: BOUNDARY ONLY" (hard rule, founder, 2026-12-09): a record belongs to a ZIP only if its
// point falls inside that ZIP's polygon. This module holds no radius, no centroid and no distance. It takes the
// polygon the database already serves (public.app_zcta_boundary, GeoJSON, WGS84) and a list of stored rows, and
// says how many are inside and how many are outside. A point exactly on the boundary counts as inside, the same
// as PostGIS ST_Covers, which is what Map 1 and geo.zip_point_membership_in use.
//
// Pure functions only (no network), so the verifier script and its self-test share them.

const EDGE_EPS = 1e-9; // degrees; only decides "exactly on the line", never "near"

function onSegment(px, py, ax, ay, bx, by) {
  const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  if (Math.abs(cross) > EDGE_EPS) return false;
  return px >= Math.min(ax, bx) - EDGE_EPS && px <= Math.max(ax, bx) + EDGE_EPS &&
         py >= Math.min(ay, by) - EDGE_EPS && py <= Math.max(ay, by) + EDGE_EPS;
}

// 'in' | 'out' | 'edge' for one linear ring ([[lng,lat],...]).
function ringSide(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (onSegment(x, y, xj, yj, xi, yi)) return 'edge';
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside ? 'in' : 'out';
}

function inPolygon(x, y, rings) {
  const outer = ringSide(x, y, rings[0]);
  if (outer === 'out') return false;
  if (outer === 'edge') return true;
  for (let k = 1; k < rings.length; k++) {
    const h = ringSide(x, y, rings[k]);
    if (h === 'in') return false;   // inside a hole = outside the ZIP
    if (h === 'edge') return true;  // on a hole's edge = on the boundary = covered
  }
  return true;
}

// geometry: GeoJSON Polygon or MultiPolygon. Anything else is not a boundary.
export function pointInZipPolygon(lng, lat, geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) throw new Error('no polygon');
  if (geometry.type === 'Polygon') return inPolygon(lng, lat, geometry.coordinates);
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.some((p) => inPolygon(lng, lat, p));
  throw new Error('boundary is not a Polygon or MultiPolygon: ' + geometry.type);
}

// rows: [{ lat, lng, registry_id? }]. boundary: the app_zcta_boundary answer ({status, geometry}).
// Returns counts, plus a plain-English verdict. A ZIP with rows and no usable polygon FAILS: the rule says
// to store nothing for a ZIP whose polygon is missing, never to fall back to a radius.
export function evaluateZip(zip, rows, boundary) {
  const out = { zip, stored: rows.length, inside: 0, outside: 0, no_point: 0, by_registry: {}, ok: true, why: '' };
  if (!boundary || boundary.status !== 'boundary_complete' || !boundary.geometry) {
    out.ok = rows.length === 0;
    out.why = rows.length === 0
      ? `ZIP ${zip} has no polygon and stores no rows.`
      : `ZIP ${zip} has no usable polygon but ${rows.length} rows are stored under it. Nothing may be stored for a ZIP without a polygon.`;
    return out;
  }
  for (const r of rows) {
    const reg = r.registry_id || '(none)';
    const slot = (out.by_registry[reg] ||= { stored: 0, outside: 0 });
    slot.stored++;
    const lat = Number(r.lat), lng = Number(r.lng);
    if (r.lat == null || r.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) { out.no_point++; continue; }
    if (pointInZipPolygon(lng, lat, boundary.geometry)) out.inside++;
    else { out.outside++; slot.outside++; }
  }
  out.ok = out.outside === 0;
  out.why = out.ok
    ? `ZIP ${zip}: all ${out.inside} stored points with a location are inside its polygon (${out.no_point} have no point).`
    : `ZIP ${zip}: ${out.outside} of ${out.stored} stored rows are OUTSIDE its polygon (${out.inside} inside, ${out.no_point} with no point).`;
  return out;
}

// Self-test: a known square with a hole, plus the positive and negative controls the verifier relies on.
export function selfTest() {
  const results = [];
  const check = (name, cond) => results.push({ name, ok: !!cond });
  const sq = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] };
  const multi = { type: 'MultiPolygon', coordinates: [sq.coordinates, [[[20, 20], [30, 20], [30, 30], [20, 30], [20, 20]]]] };
  check('point inside the polygon is inside', pointInZipPolygon(2, 2, sq) === true);
  check('point far outside is outside', pointInZipPolygon(50, 50, sq) === false);
  check('point on the boundary counts as inside (ST_Covers)', pointInZipPolygon(0, 5, sq) === true);
  check('point inside a hole is outside', pointInZipPolygon(5, 5, sq) === false);
  check('point on a hole edge is covered', pointInZipPolygon(4, 5, sq) === true);
  check('second part of a MultiPolygon is inside', pointInZipPolygon(25, 25, multi) === true);
  check('between the parts is outside', pointInZipPolygon(15, 15, multi) === false);
  // A point 0.1 degree from the edge is OUTSIDE: nearness never makes a record a member.
  check('a point near the edge but outside is outside', pointInZipPolygon(10.1, 5, sq) === false);
  const rows = [{ lat: 2, lng: 2, registry_id: 'a' }, { lat: 50, lng: 50, registry_id: 'a' }, { lat: null, lng: null, registry_id: 'b' }];
  const b = { status: 'boundary_complete', geometry: sq };
  const ev = evaluateZip('00000', rows, b);
  check('positive control: counts 1 inside, 1 outside, 1 with no point, 3 stored', ev.stored === 3 && ev.inside === 1 && ev.outside === 1 && ev.no_point === 1);
  check('an outside row makes the ZIP fail', ev.ok === false);
  check('negative control: all-inside ZIP passes', evaluateZip('00000', [{ lat: 2, lng: 2 }], b).ok === true);
  check('rows with no polygon fail (no distance fallback)', evaluateZip('00000', rows, { status: 'not_measured', geometry: null }).ok === false);
  check('no rows and no polygon passes', evaluateZip('00000', [], { status: 'not_measured', geometry: null }).ok === true);
  return results;
}
