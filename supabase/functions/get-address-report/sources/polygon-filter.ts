// sources/polygon-filter.ts — FILTER BY THE ZIP POLYGON BEFORE ANYTHING IS STORED.
//
// This change decides ZIP membership by the polygon boundary only.
//
// WHY (CLAUDE.md "ZIP SCOPE: BOUNDARY ONLY", founder 2026-12-09)
// The radius-scoped permit connectors fetch a CANDIDATE net (spatial_zip_radius_mi, a circle or box)
// and the refresh then stores every candidate under the ZIP. A candidate is not a member. Measured
// 2026-12-09: ZIP 97222 stored 218 development rows, 5 inside its polygon, 213 outside.
//
// WHAT THIS DOES
// Every point-claiming record a connector returns is tested against the ZIP's own polygon through
// the ONE existing boundary method: public.zip_scope_members (sources/scope-members.ts), a batch
// wrapper over geo.zip_point_membership_in, i.e. ST_Covers on geo.zcta_boundary (boundary-inclusive).
// This module holds NO geometry, NO distance and NO membership rule of its own; it batches, counts
// and classifies. A record is exactly one of:
//   member    inside the polygon                       -> would be / is STORED
//   outside   point present, outside the polygon       -> would be / is DROPPED
//   no_point  no usable point (no coordinates, a jurisdiction-level record, or a point that is
//             only the report's own anchor)             -> REPORTED; dropped when ON, because a
//             record with no point is not inside any polygon
//
// MODES — server secrets only, never the request body (the endpoint is reachable with the public key)
//   ZIP_POLYGON_FILTER_MODE   "off" (default) | "dry_run" | "on"
//   ZIP_POLYGON_FILTER_ZIPS   comma/space separated 5-digit ZIPs ONLY (a per-ZIP allowlist; "*" is refused); read for dry_run and on
//   off      nothing is called, nothing changes, no key is added to the response.
//   dry_run  classifies and REPORTS; the rows returned are exactly what they would be with the flag off.
//            Nothing is written, nothing is removed.
//   on       returns only the members.
// FAIL CLOSED: an unset, misspelt or unknown mode is "off"; an absent or empty allowlist enables nothing.
//
// NO POLYGON, NO ROWS: if the ZIP has no polygon (every verdict not_measured), or membership cannot be
// KNOWN (RPC error, wrong-length answer), ON stops with a plain-English reason and stores nothing for the
// ZIP. It never falls back to a radius. In dry_run the same condition is only reported.
//
// Deleting rows already stored outside their polygon is NOT done here (separate step, separate approval).

import { MEMBERSHIP_BATCH, type MembershipFn, type Verdict } from "./scope-members.ts";

export type FilterMode = "off" | "dry_run" | "on";
export interface FilterPolicy { mode: FilterMode; why: string }

export function polygonFilterPolicy(get: (name: string) => string | undefined, zip: string): FilterPolicy {
  const raw = (get("ZIP_POLYGON_FILTER_MODE") ?? "").trim().toLowerCase();
  const mode: FilterMode = raw === "on" ? "on" : raw === "dry_run" ? "dry_run" : "off";
  if (mode === "off") {
    return { mode, why: raw && raw !== "off" ? `unknown ZIP_POLYGON_FILTER_MODE "${raw}" - treated as off` : "polygon filter off" };
  }
  const list = (get("ZIP_POLYGON_FILTER_ZIPS") ?? "").trim();
  // PER-ZIP ALLOWLIST ONLY. "*" (or any wildcard) is REFUSED: it is treated as no allowlist, so it enables nothing. A national switch can only be
  // added by a later, separately approved change. Only tokens that are exactly five digits count.
  if (/[*?]/.test(list)) return { mode: "off", why: `ZIP_POLYGON_FILTER_ZIPS "${list}" contains a wildcard - refused; list ZIPs one by one` };
  const allowed = new Set(list.split(/[\s,]+/).filter((z) => /^\d{5}$/.test(z)));
  return allowed.has(zip)
    ? { mode, why: `mode=${mode}, ZIP on the allowlist` }
    : { mode: "off", why: "ZIP not on the polygon-filter allowlist" };
}

/** The slice of a connector record this module reads. Nothing else is touched, nothing is invented. */
export interface PfRow {
  lat?: number | null;
  lng?: number | null;
  geo_precision?: string | null;
  source_registry_id?: string | null;
  registry_id?: string | null;
}

export interface Counts { would_store: number; would_drop: number; no_point: number }
/** Why a record has no usable point. Reported per source in `no_point_reasons`; the record is dropped when ON. */
export type NoPointReason = "no_point_in_source" | "null_coordinates" | "non_numeric_or_non_finite_coordinates" | "null_island" | "anchor_stand_in";
const zero = (): Counts => ({ would_store: 0, would_drop: 0, no_point: 0 });

export type FilterStatus = "ok" | "no_polygon" | "membership_error";
export interface PolygonFilterReport {
  mode: FilterMode;
  zip: string;
  status: FilterStatus;
  /** plain English; null when status is ok */
  reason: string | null;
  /** false only when the polygon was missing for this ZIP */
  polygon: boolean;
  totals: Counts;
  by_source: Record<string, Counts>;
  /** per source: how many no-point rows, by reason */
  no_point_reasons: Record<string, Partial<Record<NoPointReason, number>>>;
}

export function newReport(mode: FilterMode, zip: string): PolygonFilterReport {
  return { mode, zip, status: "ok", reason: null, polygon: true, totals: zero(), by_source: {}, no_point_reasons: {} };
}

/** Thrown only in ON mode. The caller answers with a non-2xx so the refresh stores nothing for the ZIP. */
export class PolygonFilterStop extends Error {
  kind: "no_polygon" | "membership_error";
  constructor(kind: "no_polygon" | "membership_error", message: string) { super(message); this.kind = kind; }
}

const regOf = (r: PfRow): string => String(r.source_registry_id ?? r.registry_id ?? "unknown");

/** Why this record has no usable point, or null when it has one. A jurisdiction-level record, a point equal to the report's own
 *  anchor (the engine writes the anchor onto a record that has none) and (0,0) are not points. The anchor is used ONLY to recognise that
 *  stand-in; it never decides membership. */
export function noPointReason(r: PfRow, anchor: { lat: number; lng: number } | null): NoPointReason | null {
  const lat = r.lat, lng = r.lng;
  if (r.geo_precision === "jurisdiction") return "no_point_in_source";
  if (lat == null || lng == null) return "null_coordinates";
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return "non_numeric_or_non_finite_coordinates";
  if (lat === 0 && lng === 0) return "null_island";
  if (anchor && Math.abs(lat - anchor.lat) < 1e-9 && Math.abs(lng - anchor.lng) < 1e-9) return "anchor_stand_in";
  return null;
}

const VERDICTS: ReadonlySet<string> = new Set(["member", "outside", "not_measured", "no_coordinates"]);

/**
 * Classify `rows` against this ZIP's polygon and update `rep`. Returns the rows to carry on with:
 *   off      -> never called
 *   dry_run  -> the SAME rows, untouched (nothing removed)
 *   on       -> members only (outside and no-point rows dropped)
 * Order is preserved. Throws PolygonFilterStop only in ON mode.
 */
export async function filterByPolygon<T extends PfRow>(
  rows: readonly T[], member: MembershipFn, mode: Exclude<FilterMode, "off">, rep: PolygonFilterReport,
  anchor: { lat: number; lng: number } | null,
): Promise<T[]> {
  const pts: Array<[number, number]> = [];
  const idx: number[] = [];
  const reasons: Array<NoPointReason | null> = rows.map((r) => noPointReason(r, anchor));
  const verdicts: Array<Verdict | "no_point"> = rows.map((r, i) => {
    if (reasons[i]) return "no_point";
    pts.push([r.lat as number, r.lng as number]); idx.push(i);
    return "outside" as Verdict;           // placeholder, overwritten below
  });
  try {
    for (let s = 0; s < pts.length; s += MEMBERSHIP_BATCH) {
      const chunk = pts.slice(s, s + MEMBERSHIP_BATCH);
      const out = await member(chunk);
      if (!Array.isArray(out) || out.length !== chunk.length) throw new Error("membership answer has the wrong length");
      // FAIL CLOSED: a verdict this module does not know is an error, never a silent "no point".
      if (!out.every((v) => VERDICTS.has(v))) throw new Error("membership answer carries an unknown verdict");
      out.forEach((v, j) => { verdicts[idx[s + j]] = v; });
    }
  } catch (e) {
    const msg = `The ZIP polygon could not be consulted (${(e as Error).message}); nothing is stored for ZIP ${rep.zip} by this filter.`;
    rep.status = "membership_error"; rep.reason = msg;
    if (mode === "on") throw new PolygonFilterStop("membership_error", msg);
    return rows.slice();
  }
  if (verdicts.some((v) => v === "not_measured")) {
    const msg = `ZIP ${rep.zip} has no boundary polygon, so no record can be assigned to it; nothing is stored for it.`;
    rep.status = "no_polygon"; rep.reason = msg; rep.polygon = false;
    if (mode === "on") throw new PolygonFilterStop("no_polygon", msg);
    return rows.slice();
  }
  const kept: T[] = [];
  rows.forEach((r, i) => {
    const v = verdicts[i];
    const c = (rep.by_source[regOf(r)] ??= zero());
    if (v === "member") { c.would_store++; rep.totals.would_store++; kept.push(r); }
    else if (v === "outside") { c.would_drop++; rep.totals.would_drop++; }
    else {
      c.no_point++; rep.totals.no_point++;                  // "no_point" and the RPC's own "no_coordinates"
      const why: NoPointReason = reasons[i] ?? "null_coordinates";
      const by = (rep.no_point_reasons[regOf(r)] ??= {});
      by[why] = (by[why] ?? 0) + 1;
    }
  });
  return mode === "on" ? kept : rows.slice();
}
