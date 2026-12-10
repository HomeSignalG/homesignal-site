// sources/polygon-only.ts — POLYGON-ONLY ZIP MEMBERSHIP for the spatial permit/case connectors.
//
// This change decides ZIP membership by the polygon boundary only.
//
// WHY (docs/zip-polygon-only-2026-12-10.md, PR #3306's rule): a ZIP's development records belong to the ZIP
// because their point is inside the ZIP's polygon, never because they sit within some miles of a centre point.
// The radius-scoped connectors (172 ArcGIS, 7 Socrata, 1 CSV entries use `spatial_zip_radius_mi`) return every
// record within a circle, so a ZIP stores its neighbours' records: measured 2026-12-10 on 97222, 218 stored rows,
// 5 inside the polygon. The existing scope widening (sources/scope-members.ts, ZIP_SCOPE_BOUNDS_MODE) only ADDS
// polygon members the circle missed; it leaves every record the circle returned untouched. This module is the
// other half: it removes what the polygon does not contain, BEFORE anything is stored.
//
// ONE AUTHORITY, NO NEW GEOMETRY. The test is public.zip_scope_members (docs/zip-scope-members.sql), the batch
// wrapper over geo.zip_membership_boundary (geo.zcta_boundary) and geo.zip_point_membership_in, whose predicate
// is boundary-inclusive (ST_Intersects of a point with a polygon is the same answer as ST_Covers). This file holds
// no geometry, no distance and no membership rule: it classifies a record's point, batches, validates and counts.
//
// FLAG: OFF by default, PER-ZIP ALLOWLIST ONLY. Server secrets decide; nothing in a request body is read (the
// endpoint is reachable with the public anon key).
//   ZIP_POLYGON_ONLY_MODE   "off" (default) | "allowlist"
//   ZIP_POLYGON_ONLY_ZIPS   comma/space separated 5-digit ZIPs, read ONLY when the mode is "allowlist"
// There is deliberately NO "all" mode: any other value (including "all") is OFF, so a national switch can only be
// added by a later, separately approved change. With the flag off nothing here runs and the response carries no
// `polygon_only` key, so the output is byte-for-byte what it was.
//
// WHEN ON, FOR A ZIP:
//   point inside the polygon (boundary included) ........ stored
//   point outside the polygon ............................. NOT stored
//   no polygon for the ZIP (every verdict not_measured) ... NOTHING stored from these sources
//   no usable point (null / non-finite / out of range /
//   (0,0)) ................................................ NOT stored (membership cannot be shown); reported
//                                                           with its reason
//   membership cannot be KNOWN (RPC error, short answer) .. the report FAILS (throws). The refresh layer then keeps
//                                                           the previous cached row, exactly as for a core failure.
//                                                           It never falls back to the radius result.
// Records that come from the ZIP's community chain (government notices, meetings: scope "area", not spatial source
// records) are not touched: they are not a spatial question.

import { MEMBERSHIP_BATCH, ScopeMembershipError, type MembershipFn, type Verdict } from "./scope-members.ts";

export type PolygonOnlyMode = "off" | "allowlist";
export interface PolygonOnlyPolicy { on: boolean; mode: PolygonOnlyMode; why: string }

/** Server-controlled. Fail closed: unset / misspelt / "all" ⇒ off; an allowlist token that is not exactly five digits is ignored. */
export function polygonOnlyPolicy(get: (name: string) => string | undefined, zip: string): PolygonOnlyPolicy {
  const raw = (get("ZIP_POLYGON_ONLY_MODE") ?? "").trim().toLowerCase();
  if (raw !== "allowlist") {
    return { on: false, mode: "off", why: raw && raw !== "off" ? `unknown ZIP_POLYGON_ONLY_MODE "${raw}" — treated as off (only "allowlist" exists)` : "polygon-only membership off" };
  }
  const allowed = new Set((get("ZIP_POLYGON_ONLY_ZIPS") ?? "").split(/[\s,]+/).filter((z) => /^\d{5}$/.test(z)));
  return allowed.has(zip)
    ? { on: true, mode: "allowlist", why: "ZIP on the polygon-only allowlist" }
    : { on: false, mode: "allowlist", why: "ZIP not on the polygon-only allowlist" };
}

/** Why a record has no usable point. `jurisdiction` records are those a connector emits when the source states no
 *  coordinates and no geocodable address (geo_precision "jurisdiction"). */
export type NoPointReason = "no_point_in_source" | "null_coordinates" | "non_finite_coordinates" | "out_of_range_coordinates" | "null_island";

export interface SpatialRow { lat?: unknown; lng?: unknown; geo_precision?: unknown; source_registry_id?: unknown; registry_id?: unknown }

/** Classify one record's own point. Pure; no geometry. A point is usable when both coordinates are finite numbers in
 *  range and not the (0,0) "null island" pair (the same rule as sources/null-island.ts). */
export function pointOf(r: SpatialRow): { ok: true; lat: number; lng: number } | { ok: false; reason: NoPointReason } {
  const { lat, lng } = r;
  if (lat == null || lng == null || lat === "" || lng === "") {
    return { ok: false, reason: r.geo_precision === "jurisdiction" ? "no_point_in_source" : "null_coordinates" };
  }
  const la = Number(lat), lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return { ok: false, reason: "non_finite_coordinates" };
  if (la < -90 || la > 90 || lo < -180 || lo > 180) return { ok: false, reason: "out_of_range_coordinates" };
  if (la === 0 && lo === 0) return { ok: false, reason: "null_island" };
  return { ok: true, lat: la, lng: lo };
}

export interface PolygonOnlySourceReport {
  /** rows the connector handed in */
  candidates: number;
  /** point inside the polygon (boundary included): stored */
  inside: number;
  /** point outside the polygon: not stored */
  outside: number;
  /** no usable point: not stored. Per-reason counts below. */
  no_point: number;
  no_point_reasons: Partial<Record<NoPointReason, number>>;
  /** the ZIP has no polygon: not stored */
  no_polygon: number;
  /** the database answered no_coordinates for a point this module judged usable (should be 0): not stored */
  invalid_coordinates: number;
  /** rows stored (= inside) */
  stored: number;
}
export interface PolygonOnlyReport {
  mode: "allowlist";
  zip: string;
  /** true when the ZIP has a polygon (at least one tested point answered other than not_measured, or there was nothing to test and the probe says so) */
  has_polygon: boolean | null;
  rpc_calls: number;
  by_source: Record<string, PolygonOnlySourceReport>;
  total: PolygonOnlySourceReport;
}

const blank = (): PolygonOnlySourceReport => ({ candidates: 0, inside: 0, outside: 0, no_point: 0, no_point_reasons: {}, no_polygon: 0, invalid_coordinates: 0, stored: 0 });
const sourceOf = (r: SpatialRow, fallback = "unknown"): string => String(r.source_registry_id ?? r.registry_id ?? fallback);

/** The verdict for every row, in input order, plus the report. Does not drop anything itself. */
export async function classifyRows<T extends SpatialRow>(
  zip: string, rows: readonly T[], member: MembershipFn, fallbackLabel: (i: number) => string = () => "unknown",
): Promise<{ verdicts: Array<Verdict | "no_point">; report: PolygonOnlyReport }> {
  const report: PolygonOnlyReport = { mode: "allowlist", zip, has_polygon: null, rpc_calls: 0, by_source: {}, total: blank() };
  const verdicts: Array<Verdict | "no_point"> = new Array(rows.length);
  const idx: number[] = []; const pts: Array<readonly [number, number]> = [];
  rows.forEach((r, i) => {
    const p = pointOf(r);
    const s = (report.by_source[sourceOf(r, fallbackLabel(i))] ??= blank());
    s.candidates++;
    if (!p.ok) { verdicts[i] = "no_point"; s.no_point++; s.no_point_reasons[p.reason] = (s.no_point_reasons[p.reason] ?? 0) + 1; return; }
    idx.push(i); pts.push([p.lat, p.lng] as const);
  });
  for (let s = 0; s < pts.length; s += MEMBERSHIP_BATCH) {
    const chunk = pts.slice(s, s + MEMBERSHIP_BATCH);
    report.rpc_calls++;
    let out: Verdict[];
    try { out = await member(chunk); }
    catch (e) { throw e instanceof ScopeMembershipError ? e : new ScopeMembershipError("rpc_error", (e as Error).message); }
    if (!Array.isArray(out) || out.length !== chunk.length) throw new ScopeMembershipError("incomplete_answer", `expected ${chunk.length} verdicts`);
    out.forEach((v, k) => { verdicts[idx[s + k]] = v; });
  }
  const tested = idx.map((i) => verdicts[i] as Verdict);
  if (tested.length) report.has_polygon = !tested.every((v) => v === "not_measured");
  for (let i = 0; i < rows.length; i++) {
    const s = report.by_source[sourceOf(rows[i], fallbackLabel(i))]; const v = verdicts[i];
    if (v === "member") s.inside++;
    else if (v === "outside") s.outside++;
    else if (v === "not_measured") s.no_polygon++;
    else if (v === "no_coordinates") s.invalid_coordinates++;
  }
  for (const s of Object.values(report.by_source)) {
    s.stored = s.inside;
    const t = report.total;
    t.candidates += s.candidates; t.inside += s.inside; t.outside += s.outside; t.no_point += s.no_point;
    t.no_polygon += s.no_polygon; t.invalid_coordinates += s.invalid_coordinates; t.stored += s.stored;
    for (const [k, n] of Object.entries(s.no_point_reasons)) t.no_point_reasons[k as NoPointReason] = (t.no_point_reasons[k as NoPointReason] ?? 0) + (n as number);
  }
  return { verdicts, report };
}

/** Keep only the polygon members, per connector group, order preserved. Throws ScopeMembershipError when membership
 *  cannot be known (never a partial or radius result). `groups` keeps each connector's rows apart so the caller maps
 *  them back to their own site arrays. */
export async function keepPolygonMembers<T extends SpatialRow>(
  zip: string, groups: Record<string, readonly T[]>, member: MembershipFn,
): Promise<{ kept: Record<string, T[]>; report: PolygonOnlyReport }> {
  const names = Object.keys(groups);
  const flat: T[] = []; const owner: string[] = [];
  for (const g of names) for (const r of groups[g]) { flat.push(r); owner.push(g); }
  const { verdicts, report } = await classifyRows(zip, flat, member, (i) => owner[i]);
  const kept: Record<string, T[]> = Object.fromEntries(names.map((g) => [g, [] as T[]]));
  flat.forEach((r, i) => { if (verdicts[i] === "member") kept[owner[i]].push(r); });
  return { kept, report };
}
