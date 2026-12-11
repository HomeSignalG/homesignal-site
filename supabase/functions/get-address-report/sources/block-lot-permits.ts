// Block/lot PERMIT connector — a state permit ledger that carries NO address and NO coordinates, only a
// municipality code + block + lot, placed through the state's own public parcel layer (first consumer:
// New Jersey DCA Construction Permit Data, data.nj.gov w9se-dmra, joined to NJOGIS Parcels_Composite_NJ_WM).
// ADDITIVE: a new source class beside socrata/arcgis/ckan/csv/carto/county_cases; changes no existing source.
//
// Non-negotiables (same as the siblings):
//   • COVERAGE GATE: runs only when a resolved community matches the entry's coverage.
//   • LOCATION IS VERIFIED OR THERE IS NO PIN. A permit is pinned only when its municipality code + block + lot
//     resolve to exactly one parcel (or several that lie together) in the state's own parcel layer. Never from
//     an address, never from a municipality centre, never inferred. An unmatched or ambiguous permit is
//     quarantined with the reason and NOT emitted.
//   • MEMBERSHIP IS THE POLYGON'S VERDICT: a permit belongs to the ZIP when ANY part of its parcel intersects the
//     ZIP polygon (zip_scope_members). Without a polygon membership function the connector emits nothing.
//   • STATUS AND DATE ARE THE PUBLISHER'S OWN: exact (case-folded) status lookup; unmapped → excluded and reported.
//     The date is the permit's own issue date; a date after today + 1 or before the recency cutoff is dropped.
//   • SIGNIFICANT WORK ONLY, decided by the publisher's own permit type list (`include_permit_types`).
//   • record_url is the dataset's own page (dataset precision): the ledger has no per-record URL.
//   • No owner / applicant column exists in the ledger and none is read.
import {
  coverageMatches, buildBucketLookup, resolveNormalized,
  type NormalizedRecord, type StatusToBucket, type FileDateKind,
} from "./socrata.ts";
import { decisionFor, decisionEvidenceLevel } from "./decision.ts";
import type { MembershipFn } from "./scope-members.ts";
import type { ZipBounds } from "./scope-box.ts";
import { parcelSamplePoints } from "./county-cases.ts";

export interface BlockLotPermitsRegistryEntry {
  registry_id: string;
  platform: "block_lot_permits";
  /** Socrata domain + dataset id of the permit ledger. */
  domain: string;
  dataset_id: string;
  dataset_url: string;
  jurisdiction: string;
  coverage: { state: string; county?: string }[];
  /** Ledger columns. */
  columns: {
    muni: string; block: string; lot: string; date: string; type: string; status: string; permit_no: string;
    use_group: string; use_group_desc: string; sq_ft?: string; cost?: string; cert_date?: string;
  };
  /** ArcGIS layer holding the state's parcels, and its three join fields. */
  parcel_url: string;
  parcel_fields: { muni: string; block: string; lot: string };
  /** Pin sanity box. */
  bbox: { min_lat: number; max_lat: number; min_lng: number; max_lng: number };
  /** Publisher permit-type values kept (exact, case-folded). Everything else is excluded and counted. */
  include_permit_types: string[];
  status_to_bucket: StatusToBucket;
  /** First character(s) of the publisher's use-group code → Map type. Longest prefix wins. */
  use_group_to_type: Record<string, string>;
  file_date_kind?: FileDateKind;
  file_date_label?: string;
  record_url_precision?: "record" | "dataset";
  recency_days: number;
  /** Cap on ledger rows read per run (newest first). */
  max_rows?: number;
  /** Parcel key lookups per request. */
  lookup_chunk?: number;
  /** Several parcels sharing one municipality+block+lot (qualifier lots) must lie within this many metres. */
  max_spread_m?: number;
  zip_mode?: boolean;
}

export interface BlockLotPermitsRunReport {
  registry_id: string;
  municipalities: string[];
  ledger_rows: number;
    excluded_by_status: { status: string; count: number }[];
  unmapped_statuses: { status: string; count: number }[];
  /** Rows outside the date window after status mapping (counted, never silent). */
  outside_date_window: number;
  parcel_unmatched: number;
  /** Several parcels for one block/lot more than max_spread_m apart. */
  ambiguous_parcel: number;
  pin_outside_state_box: number;
  not_in_zip: number;
  /** Same permit number and date seen twice in the ledger answer. */
  duplicate_permit: number;
  emitted: number;
  quarantined: { reason: string; sample: string }[];
}

export interface BlockLotPermitsDeps {
  fetch: typeof fetch;
  zipBounds?: ZipBounds | null;
  zipMembers?: MembershipFn | null;
  today?: Date;
}
export interface BlockLotCommunityRow { state?: string | null; county?: string | null; }

type Ring = number[][];
/** Points per membership call; the RPC's own ceiling is 1,000. */
const MEMBERSHIP_BATCH = 900;
interface ParcelHit { muni: string; block: string; lot: string; lat: number; lng: number; rings?: Ring[] }

function haversineM(a: [number, number], b: [number, number]): number {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const sqlStr = (s: string) => `'${s.replace(/'/g, "''")}'`;
const isoDay = (v: unknown): string | null => {
  const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
const num = (v: unknown): number | null => {
  const n = Number(String(v ?? "").replace(/[$,]/g, ""));
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
};

/** Longest-prefix lookup of the publisher's use-group code. Unknown codes fall to the generic "Development". */
export function typeForUseGroup(code: string, map: Record<string, string>): string {
  const c = (code || "").trim().toUpperCase();
  let best = "";
  for (const k of Object.keys(map)) if (c.startsWith(k.toUpperCase()) && k.length > best.length) best = k;
  return best ? map[best] : "Development";
}

/** The parcel key a ledger row names. Both sides are compared as trimmed text, exactly as published. */
export function ledgerKey(muni: string, block: string, lot: string): string {
  return `${muni.trim()}|${block.trim()}|${lot.trim()}`;
}

async function postForm(deps: BlockLotPermitsDeps, url: string, params: Record<string, string>): Promise<any> {
  const r = await deps.fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "HomeSignal/1.0 (+https://jodytracks.com)" },
    body: new URLSearchParams(params).toString(),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  const j = await r.json();
  if (j?.error) throw new Error(`layer error ${j.error.code ?? ""} ${url}`);
  return j;
}

export async function blockLotPermitsForZip(
  zip: string, communities: BlockLotCommunityRow[], entries: BlockLotPermitsRegistryEntry[], deps: BlockLotPermitsDeps,
): Promise<{ sites: NormalizedRecord[]; reports: BlockLotPermitsRunReport[] }> {
  const sites: NormalizedRecord[] = [];
  const reports: BlockLotPermitsRunReport[] = [];
  for (const entry of entries) {
    if (entry.platform !== "block_lot_permits") continue;
    if (entry.zip_mode === false) continue;
    if (!coverageMatches(entry.coverage, communities)) continue;
    const { records, report } = await runEntry(entry, zip, deps);
    sites.push(...records);
    reports.push(report);
  }
  return { sites, reports };
}

async function runEntry(entry: BlockLotPermitsRegistryEntry, zip: string, deps: BlockLotPermitsDeps):
  Promise<{ records: NormalizedRecord[]; report: BlockLotPermitsRunReport }> {
  const report: BlockLotPermitsRunReport = {
    registry_id: entry.registry_id, municipalities: [], ledger_rows: 0,     excluded_by_status: [], unmapped_statuses: [], outside_date_window: 0, parcel_unmatched: 0, ambiguous_parcel: 0, pin_outside_state_box: 0, not_in_zip: 0, duplicate_permit: 0, emitted: 0, quarantined: [],
  };
  const records: NormalizedRecord[] = [];
  const quarantine = (reason: string, sample: string) => { report.quarantined.push({ reason, sample }); };
  // Fail closed: the ZIP polygon decides membership, and its box scopes the parcel read. Neither → nothing.
  if (!deps.zipMembers) { quarantine("no_zip_membership_available", zip); return { records, report }; }
  const b = deps.zipBounds;
  if (!b || ![b.xmin, b.ymin, b.xmax, b.ymax].every(Number.isFinite)) { quarantine("no_zip_boundary", zip); return { records, report }; }
  const pf = entry.parcel_fields;
  const col = entry.columns;

  // 1. Which municipalities have parcels inside this ZIP's box (a ZIP can span several). Distinct codes only.
  let munis: string[];
  try {
    const j = await postForm(deps, `${entry.parcel_url}/query`, {
      geometry: JSON.stringify({ xmin: b.xmin, ymin: b.ymin, xmax: b.xmax, ymax: b.ymax, spatialReference: { wkid: 4326 } }),
      geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", where: "1=1",
      outFields: pf.muni, returnDistinctValues: "true", returnGeometry: "false", resultRecordCount: "200", f: "json",
    });
    munis = [...new Set((j.features ?? []).map((f: any) => String(f.attributes?.[pf.muni] ?? "").trim()).filter(Boolean))] as string[];
  } catch (e) { quarantine("parcel_municipality_lookup_failed", String((e as Error).message)); return { records, report }; }
  report.municipalities = munis;
  if (!munis.length) return { records, report };

  // 2. The newest in-window, publisher-significant ledger rows for those municipalities.
  const today = deps.today ?? new Date();
  const cutoff = new Date(today.getTime() - entry.recency_days * 86400000).toISOString().slice(0, 10);
  const latest = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  const types = entry.include_permit_types.map(sqlStr).join(",");
  const where = `${col.muni} in (${munis.map(sqlStr).join(",")}) and ${col.date} >= '${cutoff}' and ${col.date} <= '${latest}' and ${col.type} in (${types})`;
  let rows: Record<string, unknown>[];
  try {
    const u = `https://${entry.domain}/resource/${entry.dataset_id}.json?` + new URLSearchParams({
      $where: where, $order: `${col.date} DESC`, $limit: String(entry.max_rows ?? 1500),
    }).toString();
    const r = await deps.fetch(u, { headers: { "user-agent": "HomeSignal/1.0 (+https://jodytracks.com)" } });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${entry.domain}`);
    rows = await r.json();
    if (!Array.isArray(rows)) throw new Error("ledger answer is not a list");
  } catch (e) { quarantine("ledger_fetch_failed", String((e as Error).message)); return { records, report }; }
  report.ledger_rows = rows.length;

  const lookup = buildBucketLookup(entry.status_to_bucket, entry.registry_id);
  const excluded = new Map<string, number>();
  const unmapped = new Map<string, number>();
  const keep: { row: Record<string, unknown>; bucket: string; key: string }[] = [];
  for (const row of rows) {
    const st = String(row[col.status] ?? "").trim();
    const res = resolveNormalized(lookup, st);
    if (res.value === undefined) { unmapped.set(st, (unmapped.get(st) ?? 0) + 1); continue; }
    if (res.value === "exclude") { excluded.set(st, (excluded.get(st) ?? 0) + 1); continue; }
    const d = isoDay(row[col.date]);
    if (!d || d < cutoff || d > latest) { report.outside_date_window++; continue; }
    keep.push({ row, bucket: res.value, key: ledgerKey(String(row[col.muni] ?? ""), String(row[col.block] ?? ""), String(row[col.lot] ?? "")) });
  }
  report.excluded_by_status = [...excluded].map(([status, count]) => ({ status, count }));
  report.unmapped_statuses = [...unmapped].map(([status, count]) => ({ status, count }));
  if (!keep.length) return { records, report };

  // 3. Parcel lookup by municipality + block + lot, chunked. A key with no parcel is quarantined, never placed.
  const byMuni = new Map<string, Set<string>>();
  for (const k of keep) {
    const [m, blk, lot] = k.key.split("|");
    if (!m || !blk || !lot) continue;
    (byMuni.get(m) ?? byMuni.set(m, new Set()).get(m)!).add(`${blk}|${lot}`);
  }
  const found = new Map<string, ParcelHit[]>();
  try {
    const chunk = entry.lookup_chunk ?? 40;
    for (const [m, pairs] of byMuni) {
      const list = [...pairs];
      for (let i = 0; i < list.length; i += chunk) {
        const clause = list.slice(i, i + chunk).map((p) => {
          const [blk, lot] = p.split("|");
          return `(${pf.block}=${sqlStr(blk)} and ${pf.lot}=${sqlStr(lot)})`;
        }).join(" or ");
        const j = await postForm(deps, `${entry.parcel_url}/query`, {
          where: `${pf.muni}=${sqlStr(m)} and (${clause})`, outFields: `${pf.muni},${pf.block},${pf.lot}`,
          returnGeometry: "true", returnCentroid: "true", outSR: "4326", resultRecordCount: "2000", f: "json",
        });
        for (const f of j.features ?? []) {
          const c = f.centroid;
          if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
          const a = f.attributes ?? {};
          const key = ledgerKey(String(a[pf.muni] ?? ""), String(a[pf.block] ?? ""), String(a[pf.lot] ?? ""));
          (found.get(key) ?? found.set(key, []).get(key)!).push({
            muni: String(a[pf.muni] ?? ""), block: String(a[pf.block] ?? ""), lot: String(a[pf.lot] ?? ""),
            lat: c.y, lng: c.x, rings: f.geometry?.rings,
          });
        }
      }
    }
  } catch (e) { quarantine("parcel_lookup_failed", String((e as Error).message)); return { records, report }; }

  // 4. One pin per permit: the parcel centroid (qualifier lots must lie together); candidate points for the ZIP test.
  const maxSpread = entry.max_spread_m ?? 150;
  const pins: { k: typeof keep[number]; lat: number; lng: number; cands: { lat: number; lng: number; kind: "centroid" | "interior" | "vertex" }[]; overlap?: boolean }[] = [];
  for (const k of keep) {
    const hits = found.get(k.key);
    const no = String(k.row[col.permit_no] ?? "");
    if (!hits || !hits.length) { report.parcel_unmatched++; if (report.quarantined.length < 20) quarantine("no_parcel_for_block_lot", no); continue; }
    const first = hits[0];
    if (hits.some((h) => haversineM([first.lat, first.lng], [h.lat, h.lng]) > maxSpread)) { report.ambiguous_parcel++; quarantine("ambiguous_parcel", no); continue; }
    const lat = hits.reduce((s, h) => s + h.lat, 0) / hits.length, lng = hits.reduce((s, h) => s + h.lng, 0) / hits.length;
    if (lat < entry.bbox.min_lat || lat > entry.bbox.max_lat || lng < entry.bbox.min_lng || lng > entry.bbox.max_lng) { report.pin_outside_state_box++; quarantine("pin_outside_state_box", no); continue; }
    const cands: { lat: number; lng: number; kind: "centroid" | "interior" | "vertex" }[] = [{ lat, lng, kind: "centroid" }];
    for (const h of hits) cands.push(...parcelSamplePoints(h.rings, 8));
    pins.push({ k, lat, lng, cands });
  }
  if (!pins.length) return { records, report };

  // 5. ZIP membership from the canonical polygon. The centroid when it is a member; otherwise a point ON the parcel.
  // The membership RPC refuses more than 1,000 points per call (live 2026-12-10: 701 ledger rows sent several thousand
  // candidate points and the whole run failed closed). So: ask in batches, centroids first, and sample points ON a
  // parcel only for the permits whose centroid is not a member.
  const verdictsFor = async (pts: (readonly [number, number])[]): Promise<boolean[]> => {
    const out: boolean[] = [];
    for (let i = 0; i < pts.length; i += MEMBERSHIP_BATCH) {
      const part = pts.slice(i, i + MEMBERSHIP_BATCH);
      const v = (await deps.zipMembers!(part)) as unknown as string[];
      if (!Array.isArray(v) || v.length !== part.length) throw new Error("membership answer does not match the request");
      out.push(...v.map((x) => x === "member"));
    }
    return out;
  };
  let kept: boolean[];
  try {
    const centroidMember = await verdictsFor(pins.map((p) => [p.lat, p.lng] as const));
    kept = centroidMember.slice();
    const need = pins.map((_, i) => i).filter((i) => !centroidMember[i] && pins[i].cands.length > 1);
    const flat = need.flatMap((i) => pins[i].cands.slice(1).map((c) => [c.lat, c.lng] as const));
    const sampled = flat.length ? await verdictsFor(flat) : [];
    let at = 0;
    for (const i of need) {
      const p = pins[i];
      const cs = p.cands.slice(1);
      const v = sampled.slice(at, at + cs.length); at += cs.length;
      if (!v.some(Boolean)) continue;
      const members = cs.filter((_, n) => v[n]);
      const pool = members.some((m) => m.kind === "interior") ? members.filter((m) => m.kind === "interior") : members;
      const best = pool.reduce((a, c) => (haversineM([p.lat, p.lng], [a.lat, a.lng]) <= haversineM([p.lat, p.lng], [c.lat, c.lng]) ? a : c));
      p.lat = best.lat; p.lng = best.lng; p.overlap = true;
      kept[i] = true;
    }
  } catch (e) { quarantine("zip_membership_failed", String((e as Error).message)); return { records, report }; }

  // 6. Emit.
  const seen = new Set<string>();
  for (let i = 0; i < pins.length; i++) {
    if (!kept[i]) { report.not_in_zip++; continue; }
    const { k, lat, lng, overlap } = pins[i];
    const row = k.row;
    const permitNo = String(row[col.permit_no] ?? "").trim();
    const sid = `block_lot_permits:${entry.registry_id}:${permitNo || k.key}:${isoDay(row[col.date])}`;
    if (seen.has(sid)) { report.duplicate_permit++; continue; }
    seen.add(sid);
    const ptype = String(row[col.type] ?? "").trim();
    const ugCode = String(row[col.use_group] ?? "").trim();
    const ugDesc = String(row[col.use_group_desc] ?? "").trim();
    const useType = typeForUseGroup(ugCode, entry.use_group_to_type);
    const bucket = k.bucket as "proposed" | "approved" | "operating";
    const sq = col.sq_ft ? num(row[col.sq_ft]) : null;
    const cost = col.cost ? num(row[col.cost]) : null;
    const certDate = col.cert_date ? isoDay(row[col.cert_date]) : null;
    const parts = [ugDesc, sq && sq > 0 ? `${Math.round(sq).toLocaleString("en-US")} sq ft` : "", cost && cost > 0 ? `stated cost $${Math.round(cost).toLocaleString("en-US")}` : ""].filter(Boolean);
    const title = `${ptype} permit${ugDesc ? ` — ${ugDesc}` : ""}${permitNo ? ` (${permitNo})` : ""}`;
    const statusRaw = String(row[col.status] ?? "").trim();
    const decision = decisionFor({ bucket, statusRaw, decisionDate: null, recordUrl: entry.dataset_url, urlPrecision: entry.record_url_precision ?? "dataset" });
    records.push({
      source_id: sid,
      source_class: "block_lot_permits",
      source_registry_id: entry.registry_id,
      jurisdiction: entry.jurisdiction,
      label: title.slice(0, 120),
      title,
      use_type: useType,
      type_raw: ptype || null,
      bucket,
      type: bucket === "operating" ? "built" : bucket,
      decision,
      decided: decision !== null,
      decision_evidence: decisionEvidenceLevel(entry),
      relevance: "development",
      rel_rule: `source:block_lot_permits:${entry.registry_id}`,
      layer: useType === "Residential" ? "residential" : "development",
      status_raw: statusRaw,
      file_date: isoDay(row[col.date]),
      file_date_kind: entry.file_date_kind ?? "issued",
      decision_date: null,
      address: null,
      lat, lng, scope: "point", geo_precision: "point",
      zip: null,
      case_number: permitNo || null,
      record_url: entry.dataset_url,
      record_url_precision: entry.record_url_precision ?? "dataset",
      scope_text: parts.join(" · ").slice(0, 300) || null,
      // Honesty about the pin: a parcel CENTROID located by the state's block/lot, not a construction site.
      location_basis: overlap ? "parcel_portion_in_zip" : "parcel_centroid",
      zip_overlap: overlap ? "parcel_reaches_this_zip_centroid_is_in_another" : null,
      location_approx: true,
      parcel_block: String(row[col.block] ?? "").trim(),
      parcel_lot: String(row[col.lot] ?? "").trim(),
      certificate_date: certDate,
    } as unknown as NormalizedRecord);
    report.emitted++;
  }
  return { records, report };
}
