// CSV-file connector — the generic per-record reader for first-party portals whose
// interface is a published CSV file (first consumer: San Diego's seshat.datasd.org
// development-permit approvals ledger). ADDITIVE: a new source class beside
// socrata.ts/arcgis.ts/ckan.ts; it changes no existing source behavior. All logic is
// entry-driven from jurisdiction-registry.json — no host, no field name, no status
// string is hardcoded here.
//
// Same non-negotiables as the sibling connectors:
//   • COVERAGE GATE: an entry runs for a ZIP only if some resolved community matches its
//     coverage (state + optional county). No match → skipped. (Shared coverageMatches.)
//   • ZIP SCOPING: rows filtered to {zip_col} == zip when a ZIP column exists; a no-ZIP
//     file may instead declare spatial_zip_radius_mi and scope by each row's OWN
//     coordinates against the ZIP centroid (the engine's standard centroid+radius ZIP
//     approximation — records keep their own per-parcel points, nothing is guessed).
//     Neither → the entry is skipped for ZIP reports (quarantined), never pulled whole.
//   • NEVER GUESS THE BUCKET: status → bucket is an exact (trimmed) lookup; unmapped →
//     excluded + surfaced; blank → excluded + counted. (Fail-closed.)
//   • record_url (anti-fabrication): column → template → dataset landing page; a row that
//     can produce no URL is quarantined, never emitted.
//   • Absent fields stay absent. Rows place by their OWN coordinates; in spatial mode a
//     coordinate-less row cannot be scoped to the ZIP and is skipped (counted), never
//     centre-pinned.
//
// FETCH-ONCE-PER-REFRESH: a published CSV has no server-side query, so the noise/type
// filter (include_types), the recency window, and the column projection are applied ONCE
// at parse time and the compact result is memoized module-level per registry entry
// (CACHE_MINUTES). A warm isolate serves every ZIP in a batch from that one fetch — the
// design pinned in docs/source-registry.md for the 14.9 MB San Diego file. Batches
// should fire such ZIPs in modest waves so cold isolates don't multiply the download.

// Types and values are imported separately: Node's type stripping (used by the offline
// fixture scripts) does no type analysis, so a TYPE listed in a value import becomes a real
// runtime import and fails to resolve. Deno erases it either way.
import { pointInBox, validBounds, widensLegacy, scopeBox, type ZipBounds } from "./scope-box.ts";
import { dropNullIsland } from "./null-island.ts";
import { scopeField } from "./scope-text.ts";
import { buildScopeReceipt, receiptVersion, type ScopeReceipt } from "./scope-receipt.ts";
import { keepMembers, newScopeMetrics, widenedBounds, ScopeMembershipError, SCOPE_ORIGIN_KEY, SCOPE_ORIGIN_MEMBER, type MembershipFn, type ScopeMetrics } from "./scope-members.ts";
import type {
  Bucket, ColumnMap, ColumnRef, FileDateKind, ExcludedStatus, NormalizedRecord, StatusToBucket,
  UnmappedStatus, CaseFoldMatch, NormalizedLookup,
} from "./socrata.ts";
import { fenceGeocode, filedZipOf, noteFenceOutcome } from "./geo-fence.ts";
import { buildGeocodeInput } from "./geo-input.ts";
import type { BatchStats } from "../geocode-cache.ts";
import {
  coverageMatches,
  statusLookupFor, stageModelEnabled, stageFieldsFor, buildTypeLookup, resolveNormalized, noteCaseFold, caseFoldList,
} from "./socrata.ts";
import { browsingBucketFor, decisionFor, decisionEvidenceLevel } from "./decision.ts";
import { loadParcelPins, validLotKey, type TaxlotFallback, type TaxlotPin } from "./csv-taxlot.ts";
import { applyCommercialWorkEvidence, type CommercialWorkEvidence } from "./commercial-eligibility.ts";
import { expandUrlDateTokens, reassembleRecords, situsZip, dedupeByKey } from "./csv-reassemble.ts";

/** Virtual column filled from the situs address when an entry sets zip_from_address. */
const SITUS_ZIP_COL = "__situs_zip";
/** require_point_in_zip entries log at most this many rejected-record samples per ZIP report (the COUNTS are exact). */
const REJECT_SAMPLE_CAP = 25;
const RUN_STARTED = new WeakMap<object, number>();
const RUN_LOTS = new WeakMap<object, { keys: string[]; pins: Map<string, TaxlotPin> | null }>();

// ───────────────────────────── registry entry + types ─────────────────────────────

export interface CsvRegistryEntry {
  /** Pin a permit the address geocoder could not match from its own tax lot's parcel (sources/csv-taxlot.ts). Needs require_point_in_zip. */
  taxlot_fallback?: TaxlotFallback;
  /** Wall-clock budget (ms) for geocoding within ONE run of this entry. Rows reached after it are DEFERRED
   *  (counted, not rejected, not evidence): the geocode cache is write-once, so each refresh resolves more. */
  geocode_budget_ms?: number;
  /** OPT-IN: before the row loop, geocode this ZIP's unknown addresses in ONE Census batch call and store them in
   *  the shared geocode cache (deps.geocodePrefetch). The per-row path is unchanged and reads that cache, so every
   *  fence still runs per row. `cities` = this feed's place names, so a trailing one is split off the street. */
  geocode_batch?: { cities?: string[] };
  /** Founder Commercial work-evidence rule (same semantics as arcgis). */
  commercial_work_evidence?: CommercialWorkEvidence;
  registry_id: string;
  platform: "csv";
  /** The published CSV file URL (https). */
  url: string;
  /** Human landing page; the record_url fallback when no per-row URL is derivable. */
  dataset_url: string;
  jurisdiction: string;
  /** OPT-IN: assemble a COMPLETE one-line address before geocoding instead of sending the
   *  bare address column. Absent/false ⇒ prior behavior. */
  geocode_assemble?: boolean;
  coverage: { state: string; county?: string }[];
  column_map: ColumnMap;
  type_map?: Record<string, string>;
  status_to_bucket: StatusToBucket;
  record_url_template?: string;
  record_url_precision?: "record" | "dataset";
  /** false → not run in ZIP-aggregate mode. Default true. */
  zip_mode?: boolean;
  /** drop rows whose file_date is older than N days (applied in-memory on the parsed
   *  date at cache-build time). Absent ⇒ no filter. */
  /** Optional: what `column_map.file_date` MEANS on this dataset —
   *  "filed" | "issued" | "scheduled" | "estimated" | "decided". Absent ⇒ "filed".
   *  Declared, never inferred; it is what the page labels the date with. */
  file_date_kind?: FileDateKind;
  recency_days?: number;
  /** VERBATIM whitelist on column_map.type_source values — the CSV twin of the SQL
   *  connectors' extra_where noise drop. Rows whose type is not listed are dropped at
   *  parse time (counted in the run report), before anything is cached or emitted.
   *  Absent ⇒ no type filter. */
  include_types?: string[];
  /** SPATIAL ZIP-scoping for files with NO ZIP column: keep rows whose OWN lat/lng sits
   *  within ±this many miles of the ZIP centroid. Requires deps.zipCentroid. */
  spatial_zip_radius_mi?: number;
  /** hard cap on rows emitted per ZIP (safety net). Default 20000. */
  max_rows?: number;
  /** memoize the parsed file this long. Default 360 (the daily refresh re-fetches). */
  cache_minutes?: number;
  /** OPT-IN (Deschutes County): a regex source. A physical line matching it STARTS a record; any other
   *  line continues the previous one (free-text fields in the export hold raw newlines). When set, a
   *  record that does not parse to exactly one row of header width is REJECTED (counted and logged by
   *  permit ID, never repaired). Absent ⇒ the file is parsed exactly as before. */
  record_start_pattern?: string;
  /** OPT-IN: the ZIP is the trailing 5 digits of column_map.address (the filed ZIP). Rows with none
   *  cannot be assigned to any ZIP and are counted as rejected_no_zip. Replaces column_map.zip. */
  zip_from_address?: boolean;
  /** OPT-IN: a geocoded record is kept ONLY if its point is a polygon member of the report ZIP
   *  (deps.zipMembers) AND the geocoder's matched ZIP equals the filed ZIP. Anything else is REJECTED
   *  and counted, never demoted to an area item and never guessed into a ZIP. */
  require_point_in_zip?: boolean;
  /** OPT-IN: column whose value, with the registry id, is the record key. First row wins; later rows
   *  with the same key are flagged in file_stats.duplicate_ids and dropped. */
  dedupe_column?: string;
  /** OPT-IN rollout gate: when set, the entry runs ONLY for these ZIPs (registry data, removable). */
  zip_allowlist?: string[];
}

export interface CsvRunReport {
  registry_id: string;
  url: string;
  /** rows in the parsed file after the include_types + recency projection. */
  file_rows: number;
  /** rows scoped to this ZIP (before status bucketing). */
  fetched: number;
  emitted: number;
  excluded_by_status: ExcludedStatus[];
  /** matched a DECISION bucket → EMITTED with a sourced decision notation. Reported
   *  apart from excluded_by_status so "surfaced 12 denials" and "dropped 12 records"
   *  can never read the same in a run report. */
  decided_by_status: ExcludedStatus[];
  unmapped_statuses: UnmappedStatus[];
  /** matched a registry key only after case-folding — NON-failing drift note */
  case_insensitive_matches: CaseFoldMatch[];
  blank_status: number;
  /** spatial mode only: ZIP-scoped candidates dropped for having no coordinates. */
  skipped_no_coords: number;
  geocode_failures: number;
  no_record_url: number;
  quarantined: { reason: string; sample: string }[];
  /** non-null ⇒ the max_rows cap bound the emit and this report is INCOMPLETE. */
  truncated_at_max_rows: number | null;
  /** true ⇒ at least one row was kept only because of the polygon-bbox scope. */
  scope_widened?: boolean;
  /** > 0 ⇒ the cap dropped this many polygon-bbox-only rows; legacy rows were all retained.
   *  Those ZIP-polygon records are NOT recovered in this report. */
  scope_widened_rows_dropped?: number;
  /** set ⇒ polygon membership could not be KNOWN, so only the legacy-radius rows were used. */
  scope_fallback?: "legacy_after_membership_error";
  /** Widened-scope accounting (sources/scope-members.ts); present only when box candidates existed.
   *  Polygon exclusions are `outside_excluded` there — correct, never a drop and never a quarantine. */
  scope_membership?: ScopeMetrics;
  /** The completion receipt for this ZIP x source (sources/scope-receipt.ts). Spatial-mode files only; absent when the fetch failed. */
  scope_receipt?: ScopeReceipt;
  /** require_point_in_zip entries only: what was NOT accepted for this ZIP, and why. */
  commercial_downgraded?: number;
  deferred_geocode?: number;
  /** geocode_batch entries: what the one batch prefetch did (cached / dataset / sent / matched / no_match / deferred_to_oneline / transport_failed). */
  geocode_batch?: BatchStats;
  /** Tax-lot fallback outcome counts (entries with taxlot_fallback). Unresolved is never evidence against a permit. */
  taxlot?: { resolved: number; invalid_key: number; no_parcel: number; not_unique: number; no_interior_point: number; layer_unavailable: number; zip_disagreement: number; zip_not_measured: number };
  rejected?: { geocode_failed: number; zip_disagreement: number; zip_not_measured: number };
  /** File-level counts (identical on every ZIP's report): see CachedFile.stats. */
  file_stats?: FileStats;
}

export interface FileStats {
  /** logical records found in the export */
  records: number;
  /** records that did not parse to exactly one row of header width (rejected, permit IDs logged) */
  malformed: number;
  malformed_ids: string[];
  /** duplicate keys (first kept) */
  duplicate_ids: string[];
  /** rows with no ZIP in the situs address (zip_from_address entries) */
  rejected_no_zip: number;
}

export interface CsvDeps {
  fetch: typeof fetch;
  /** Fill the shared geocode cache for many addresses at once (index.ts supplies it; see prefetchGeocodes). */
  geocodePrefetch?: (items: { input: string; city?: string | null }[]) => Promise<BatchStats>;
  geocode?: (address: string) => Promise<
    { lat: number; lng: number; match_type?: string; matched_address?: string | null; geocode_source?: string; needs_review?: boolean } | null
  >;
  /** ZIP centroid for entries using spatial_zip_radius_mi. */
  zipCentroid?: { lat: number; lng: number };
  /** Bounding box of the ZIP's canonical polygon (sources/scope-box.ts). A row is kept when it is
   *  within the legacy radius of the centroid OR inside this box — a strict superset of before.
   *  Absent/invalid ⇒ the radius test alone. A prefilter; membership stays polygon-based. */
  zipBounds?: ZipBounds | null;
  /** Tests box-only rows against the canonical polygon; the box is used only together with it. */
  zipMembers?: MembershipFn | null;
  /** Polygon membership for strict (require_point_in_zip) entries only; never widens scope. */
  strictZipMembers?: MembershipFn | null;
  /** Stamp geofence_status on the cache row (inside_zip / zip_mismatch / too_far). */
  noteFence?: (input: string, status: "inside_zip" | "zip_mismatch" | "too_far") => void | Promise<void>;
}

export interface CsvCommunityRow { state?: string | null; county?: string | null; }

// ───────────────────────────── module-level file cache ─────────────────────────────

interface CachedFile { at: number; rows: Record<string, unknown>[]; stats?: FileStats; }
const FILE_CACHE = new Map<string, CachedFile>();

/** test hook — clears the memo so unit tests can exercise fresh fetches. */
export function _clearCsvCache(): void { FILE_CACHE.clear(); }

// ───────────────────────────── engine entry point ─────────────────────────────

/** ZIP-mode entry point — the ONLY function index.ts calls (twin of ckanForZip). */
export async function csvForZip(
  zip: string,
  communities: CsvCommunityRow[],
  entries: CsvRegistryEntry[],
  deps: CsvDeps,
): Promise<{ sites: NormalizedRecord[]; reports: CsvRunReport[] }> {
  const sites: NormalizedRecord[] = [];
  const reports: CsvRunReport[] = [];
  for (const entry of entries) {
    if (entry.platform !== "csv") continue;
    if (entry.zip_mode === false) continue;
    if (!coverageMatches(entry.coverage, communities)) continue;   // coverage gate
    if (entry.zip_allowlist && !entry.zip_allowlist.includes(zip)) continue;   // staged rollout gate
    const { records, report } = await runEntry(entry, zip, deps);
    sites.push(...records);
    reports.push(report);
  }
  return { sites, reports };
}

// ───────────────────────────── per-entry run ─────────────────────────────

async function runEntry(
  entry: CsvRegistryEntry,
  zip: string,
  deps: CsvDeps,
): Promise<{ records: NormalizedRecord[]; report: CsvRunReport }> {
  const report: CsvRunReport = {
    registry_id: entry.registry_id, url: entry.url,
    file_rows: 0, fetched: 0, emitted: 0, excluded_by_status: [], decided_by_status: [], unmapped_statuses: [],
    case_insensitive_matches: [],
    blank_status: 0, skipped_no_coords: 0, geocode_failures: 0, no_record_url: 0, quarantined: [], truncated_at_max_rows: null,
  };
  const records: NormalizedRecord[] = [];

  const zipCol = entry.zip_from_address ? SITUS_ZIP_COL : firstCol(entry.column_map.zip);
  const spatial = (entry.spatial_zip_radius_mi ?? 0) > 0;
  if (spatial && !deps.zipCentroid) {
    report.quarantined.push({ reason: "spatial_zip_radius_mi set but no zipCentroid provided — skipped", sample: entry.url });
    return { records, report };
  }
  if (!zipCol && !spatial) {
    report.quarantined.push({ reason: "no zip column mapped and no spatial_zip_radius_mi — file skipped for ZIP report", sample: entry.url });
    return { records, report };
  }

  let fileRows: Record<string, unknown>[];
  try {
    const loaded = await loadFile(entry, deps);
    fileRows = loaded.rows;
    report.file_stats = loaded.stats;
  } catch (e) {
    report.quarantined.push({ reason: `fetch/parse failed: ${(e as Error).message}`, sample: entry.url });
    return { records, report };
  }
  report.file_rows = fileRows.length;
  RUN_STARTED.set(report, Date.now());
  if (entry.require_point_in_zip) report.rejected = { geocode_failed: 0, zip_disagreement: 0, zip_not_measured: 0 };

  // ZIP scoping — native column, else each row's OWN point vs the ZIP centroid.
  let zipRows: Record<string, unknown>[];
  let legacyCount = Number.POSITIVE_INFINITY;   // rows before this index are the legacy scope's
  if (zipCol) {
    zipRows = fileRows.filter((r) => String(r[zipCol] ?? "").trim().slice(0, 5) === zip);
  } else {
    const radius = entry.spatial_zip_radius_mi as number;
    const { lat: cLat, lng: cLng } = deps.zipCentroid as { lat: number; lng: number };
    // LEGACY ROWS FIRST, then rows kept only because of the polygon box (each group in file order).
    // The max_rows cap below counts EMITTED records, so a file where widened rows precede legacy
    // rows would otherwise let them displace the very records this ZIP already had. With this
    // order: legacy fits the cap ⇒ every legacy row is emitted and widened rows only use the spare
    // room; legacy alone overflows ⇒ the first max_rows legacy rows in file order, i.e. exactly what
    // the connector emitted before this change.
    const legacyRows: Record<string, unknown>[] = [];
    const boxOnly: { r: Record<string, unknown>; lat: number; lng: number }[] = [];
    const bounds = widenedBounds(deps.zipBounds, deps.zipMembers);
    for (const r of fileRows) {
      const lat = numOrNull(readCol(r, entry.column_map.lat));
      const lng = numOrNull(readCol(r, entry.column_map.lng));
      if (lat == null || lng == null) { report.skipped_no_coords++; continue; }
      if (milesBetween(cLat, cLng, lat, lng) <= radius) { legacyRows.push(r); continue; }
      if (validBounds(bounds) && pointInBox(lat, lng, bounds)) boxOnly.push({ r, lat, lng });
    }
    // Rows kept ONLY because of the box are tested against the canonical polygon; members are kept,
    // the rest are excluded (counted as `outside_excluded`, not as dropped). If membership cannot be
    // KNOWN, the legacy rows alone are used — never an unfiltered box.
    let widenedRows: Record<string, unknown>[] = [];
    if (boxOnly.length && deps.zipMembers) {
      const m = newScopeMetrics();
      try {
        widenedRows = (await keepMembers(boxOnly, (x) => ({ cls: "widened", lat: x.lat, lng: x.lng }), deps.zipMembers, m,
          (x) => { x.r[SCOPE_ORIGIN_KEY] = SCOPE_ORIGIN_MEMBER; })).map((x) => x.r);
        if (widenedRows.length) report.scope_widened = true;
      } catch (e) {
        if (!(e instanceof ScopeMembershipError)) throw e;
        m.legacy_fallback = e.reason === "candidate_limit" ? "candidate_limit" : "membership_error";
        report.scope_fallback = "legacy_after_membership_error";
        report.quarantined.push({
          reason: `polygon membership unavailable (${e.message}); used the legacy radius rows only for this ZIP`,
          sample: entry.registry_id,
        });
      }
      report.scope_membership = m;
    }
    legacyCount = legacyRows.length;
    zipRows = [...legacyRows, ...widenedRows];
    // THE COMPLETION RECEIPT. `scope_widened` above is only set when a widened-only row was KEPT, so a successful expanded read that
    // found no ring records looked like a legacy read; the receipt states the scope that RAN, not what it found.
    const widens = validBounds(bounds) && widensLegacy(scopeBox({ lat: cLat, lng: cLng }, radius, bounds), { lat: cLat, lng: cLng }, radius);
    report.scope_receipt = buildScopeReceipt({
      requested: !!deps.zipMembers && validBounds(bounds), widens, widenedRan: widens && !report.scope_fallback,
      fallback: report.scope_fallback, truncatedAt: report.truncated_at_max_rows,
      metrics: report.scope_membership ?? { unresolved_excluded: 0, rpc_failures: 0, capacity_truncated: false },
      version: receiptVersion({ lat: cLat, lng: cLng }, radius, bounds, entry as unknown as Record<string, unknown>),
    });
  }
  report.fetched = zipRows.length;
  if (entry.taxlot_fallback && entry.require_point_in_zip) {
    report.taxlot = { resolved: 0, invalid_key: 0, no_parcel: 0, not_unique: 0, no_interior_point: 0, layer_unavailable: 0, zip_disagreement: 0, zip_not_measured: 0 };
    const tf = entry.taxlot_fallback;
    RUN_LOTS.set(report, { keys: zipRows.map((r) => validLotKey(readCol(r, tf.column as ColumnRef), tf)).filter((k): k is string => !!k), pins: null });
  }

  // Registry maps are normalized (trim + case-fold) with a collision guard — see the shared
  // helpers in sources/socrata.ts. An unresolvable collision quarantines THIS entry only.
  let lookup: NormalizedLookup<Bucket>;
  let typeLookup: NormalizedLookup<string> | null;
  try {
    lookup = statusLookupFor(entry);
    typeLookup = buildTypeLookup(entry.type_map, entry.registry_id);
  } catch (e) {
    report.quarantined.push({ reason: `registry map collision: ${(e as Error).message}`, sample: entry.url });
    return { records, report };
  }
  const excludeCount = new Map<string, number>();
  const decidedCount = new Map<string, number>();
  const unmappedCount = new Map<string, number>();
  const caseFold = new Map<string, CaseFoldMatch>();
  const maxRows = entry.max_rows ?? 20000;

  // One Census batch call for every address this ZIP's emit loop could geocode (same row filters as the loop,
  // no source coordinates). It only fills the shared cache; a failure leaves every row to the per-row path.
  if (entry.geocode_batch && deps.geocodePrefetch && deps.geocode) {
    const wanted: { input: string; city?: string | null }[] = [];
    const cities = [...(entry.geocode_batch.cities ?? [])].sort((a, b) => b.length - a.length);
    for (const r of zipRows) {
      const st = String(readCol(r, entry.column_map.status_raw) ?? "").trim();
      if (!st) continue;
      const b = resolveNormalized(lookup, st).value;
      if (b === undefined || b === "exclude") continue;
      let la = numOrNull(readCol(r, entry.column_map.lat)); let ln = numOrNull(readCol(r, entry.column_map.lng));
      [la, ln] = dropNullIsland(la, ln);
      const addr = valOrNull(readCol(r, entry.column_map.address));
      if ((la != null && ln != null) || !addr) continue;
      const gi = entry.geocode_assemble
        ? buildGeocodeInput({ rawAddress: addr, jurisdiction: entry.jurisdiction, state: entry.coverage[0]?.state, zipColValue: valOrNull(readCol(r, entry.column_map.zip)), reportZip: zip })
        : { input: addr, filedZip: filedZipOf(readCol(r, entry.column_map.zip), zip) };
      const up = gi.input.toUpperCase();
      const city = cities.find((c) => up.replace(/,?\s*[A-Z]{2}\s+\d{5}(-\d{4})?$/, "").endsWith(c.toUpperCase())) ?? null;
      wanted.push({ input: gi.input, city });
    }
    if (wanted.length) {
      try { report.geocode_batch = await deps.geocodePrefetch(wanted); }
      catch (e) { report.quarantined.push({ reason: `geocode batch prefetch failed (${(e as Error).message}); rows use the per-row geocoder`, sample: entry.registry_id }); }
    }
  }

  for (let rowIdx = 0; rowIdx < zipRows.length; rowIdx++) {
    const row = zipRows[rowIdx];
    // A capped emit is INCOMPLETE and must say so — the same silent-truncation hazard the paged
    // connectors carry, in the one connector that caps while EMITTING rather than while fetching.
    if (records.length >= maxRows) {
      report.truncated_at_max_rows = maxRows;
      if (rowIdx >= legacyCount) {
        // Only polygon-box rows are being dropped: every legacy-scope row was already emitted.
        report.scope_widened_rows_dropped = zipRows.length - rowIdx;
        if (report.scope_membership) report.scope_membership.capacity_truncated = true;
        report.quarantined.push({
          reason: `max_rows cap of ${maxRows} bound the emit — ${zipRows.length - rowIdx} polygon-bbox row(s) were NOT included; every legacy-scope row was kept`,
          sample: entry.registry_id,
        });
      } else {
        report.quarantined.push({
          reason: `max_rows cap of ${maxRows} bound the emit — the file has MORE matching rows than this report contains`,
          sample: entry.registry_id,
        });
      }
      break;
    }
    const statusRaw = String(readCol(row, entry.column_map.status_raw) ?? "").trim();
    if (!statusRaw) { report.blank_status++; continue; }
    const hit = resolveNormalized(lookup, statusRaw);
    const bucket = hit.value;
    if (bucket === undefined) { unmappedCount.set(statusRaw, (unmappedCount.get(statusRaw) ?? 0) + 1); continue; }
    if (hit.caseInsensitive) noteCaseFold(caseFold, "status", statusRaw, hit.matchedKey);
    if (bucket === "exclude") { excludeCount.set(statusRaw, (excludeCount.get(statusRaw) ?? 0) + 1); continue; }
    // A DECISION bucket does NOT continue — the row is emitted with its decision
    // attached. Counted here so the run report can distinguish surfaced from dropped.
    if (bucket === "denied" || bucket === "withdrawn") { decidedCount.set(statusRaw, (decidedCount.get(statusRaw) ?? 0) + 1); }
    const rec = await normalizeRow(row, entry, statusRaw, bucket, deps, report, typeLookup, caseFold, zip);
    // Stage model (lifecycle plan §6 step 3): only for an entry with stage_model:true, none today.
    if (rec && stageModelEnabled(entry)) {
      const sf = stageFieldsFor(entry as never, statusRaw, (c) => readCol(row, c as ColumnRef),
        new Date().toISOString().slice(0, 10), rec.file_date ?? null);
      if (sf) Object.assign(rec, sf);
    }
    if (rec) records.push(rec);
  }

  report.emitted = records.length;
  report.excluded_by_status = [...excludeCount].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count);
  report.decided_by_status = [...decidedCount].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count);
  report.unmapped_statuses = [...unmappedCount].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count);
  report.case_insensitive_matches = caseFoldList(caseFold);
  // The emit cap is decided in the loop above, after the receipt was first built: a capped emit is never a complete read.
  if (report.scope_receipt && report.truncated_at_max_rows != null) report.scope_receipt = { ...report.scope_receipt, complete: false };
  return { records, report };
}

// A decision bucket maps to the BROWSING category, never to a lifecycle it never reached:
// a denied application is a HISTORICAL PROPOSAL, so it stays where a resident looks for
// it and carries its decision beside it. See sources/decision.ts.
const BUCKET_TO_TYPE: Record<string, NormalizedRecord["type"]> = {
  proposed: "proposed", approved: "approved", operating: "built",
  denied: browsingBucketFor("denied"), withdrawn: browsingBucketFor("withdrawn"),
};

/** The ONE polygon-membership verdict for strict entries (geocoded points and tax-lot parcel points alike). */
async function polygonVerdict(deps: CsvDeps, lat: number, lng: number): Promise<string> {
  const fn = deps.strictZipMembers ?? deps.zipMembers;
  if (!fn) return "not_measured";
  try { return (await fn([[lat, lng]]))[0] ?? "not_measured"; } catch { return "not_measured"; }
}

/** One parcel lookup per run (every lot of the ZIP in one pass), counted by outcome. */
async function taxlotPin(row: Record<string, unknown>, entry: CsvRegistryEntry, deps: CsvDeps, report: CsvRunReport): Promise<TaxlotPin | null> {
  const tf = entry.taxlot_fallback!;
  const key = validLotKey(readCol(row, tf.column as ColumnRef), tf);
  if (!key) { report.taxlot!.invalid_key++; return null; }
  const st = RUN_LOTS.get(report);
  if (!st) return null;
  if (!st.pins) {
    // The parcel lookup is not geocoding: its time must not shrink the geocode budget (it deferred ~76 Redmond rows
    // and dropped 65 permits off the page the first time it ran mid-loop).
    const t0 = Date.now();
    st.pins = await loadParcelPins(deps.fetch as never, tf, st.keys);
    const started = RUN_STARTED.get(report);
    if (started !== undefined) RUN_STARTED.set(report, started + (Date.now() - t0));
  }
  const pin = st.pins.get(key) ?? { reason: "no_parcel" as const };
  if (!("lat" in pin)) report.taxlot![pin.reason]++;
  return pin;
}

async function normalizeRow(
  row: Record<string, unknown>,
  entry: CsvRegistryEntry,
  statusRaw: string,
  bucket: Exclude<Bucket, "exclude">,
  deps: CsvDeps,
  report: CsvRunReport,
  typeLookup: NormalizedLookup<string> | null,
  caseFold: Map<string, CaseFoldMatch>,
  reportZip: string | null,
): Promise<NormalizedRecord | null> {
  const cm = entry.column_map;
  const title = String(readCol(row, cm.title) ?? "").trim();
  const caseNo = valOrNull(readCol(row, cm.case_number));

  // record_url (anti-fabrication): column → template → dataset landing page.
  let recordUrl = extractUrl(readCol(row, cm.record_url));
  let precision: "record" | "dataset" = entry.record_url_precision ?? "record";
  if (!recordUrl && entry.record_url_template) recordUrl = fillTemplate(entry.record_url_template, row, caseNo);
  if (!recordUrl) { recordUrl = entry.dataset_url; precision = "dataset"; }
  if (!recordUrl) { report.no_record_url++; report.quarantined.push({ reason: "no record_url derivable", sample: title || caseNo || "??" }); return null; }

  // classification (never from the title)
  const typeSrcVal = String(readCol(row, cm.type_source) ?? "").trim();
  const typeHit = typeLookup && typeSrcVal ? resolveNormalized(typeLookup, typeSrcVal) : null;
  if (typeHit?.caseInsensitive) noteCaseFold(caseFold, "type", typeSrcVal, typeHit.matchedKey);
  const classifiedType = typeHit?.value || "unclassified";
  const commercialGate = applyCommercialWorkEvidence(
    classifiedType, entry.commercial_work_evidence, (col) => readCol(row, col),
    typeof cm.type_source === "string" ? cm.type_source : (Array.isArray(cm.type_source) && cm.type_source.length === 1 ? String(cm.type_source[0]) : null));
  if (commercialGate.downgraded) report.commercial_downgraded = (report.commercial_downgraded ?? 0) + 1;
  const useType = commercialGate.useType;

  // geography: source coords → point; else geocode a full address → address; else jurisdiction.
  let lat = numOrNull(readCol(row, cm.lat));
  let lng = numOrNull(readCol(row, cm.lng));
  [lat, lng] = dropNullIsland(lat, lng);   // (0,0) means "no coordinates" (sources/null-island.ts)
  const address = valOrNull(readCol(row, cm.address));
  let geoPrecision: NormalizedRecord["geo_precision"];
  let scope: "point" | "area";
  const geoQuality: Partial<NormalizedRecord> = {};
  if (lat != null && lng != null) {
    geoPrecision = "point"; scope = "point";
  } else if (address && deps.geocode) {
    const gi = entry.geocode_assemble
      ? buildGeocodeInput({ rawAddress: address, jurisdiction: entry.jurisdiction, state: entry.coverage[0]?.state, zipColValue: valOrNull(readCol(row, cm.zip)), reportZip })
      : { input: address, filedZip: filedZipOf(readCol(row, cm.zip), reportZip) };
    if (entry.geocode_budget_ms && Date.now() - (RUN_STARTED.get(report) ?? Date.now()) > entry.geocode_budget_ms) {
      report.deferred_geocode = (report.deferred_geocode ?? 0) + 1;
      if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: "geocode deferred - run time budget (unresolved, retried next refresh)", sample: caseNo ?? "??" });
      return null;
    }
    const g = await deps.geocode(gi.input);
    let pinnedByParcel = false;
    if (!g && entry.require_point_in_zip && entry.taxlot_fallback) {
      // The address did not geocode: pin from the permit's OWN tax-lot parcel, or leave it unresolved (never a guess).
      const tl = await taxlotPin(row, entry, deps, report);
      if (tl && "lat" in tl) {
        const v = await polygonVerdict(deps, tl.lat, tl.lng);
        if (v === "member") {
          report.taxlot!.resolved++;
          lat = tl.lat; lng = tl.lng; geoPrecision = "point"; scope = "point";
          geoQuality.location_basis = "parcel_interior_point"; geoQuality.location_approx = true;
          pinnedByParcel = true;
        }
        if (!pinnedByParcel) {
          if (v === "outside") report.taxlot!.zip_disagreement++; else report.taxlot!.zip_not_measured++;
          report.geocode_failures++;
          if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: `tax-lot parcel point is ${v} for ZIP ${reportZip} - unresolved`, sample: caseNo ?? "??" });
          return null;
        }
      } else {
        report.rejected!.geocode_failed++; report.geocode_failures++;
        if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: `geocode failed, tax lot unresolved (${tl ? tl.reason : "invalid_key"}) - unresolved`, sample: caseNo ?? "??" });
        return null;
      }
    }
    if (!g && entry.require_point_in_zip && !pinnedByParcel) { report.geocode_failures++; report.rejected!.geocode_failed++; if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: "geocode failed - rejected", sample: caseNo ?? "??" }); return null; }
    if (!g) { if (!pinnedByParcel) { report.geocode_failures++; report.quarantined.push({ reason: "geocode failed", sample: gi.input }); lat = null; lng = null; geoPrecision = "jurisdiction"; scope = "area"; } }
    else {
      // GEOFENCE (anti-fabrication) — the shared implementation, identical across all five
      // connectors. Census range-interpolation can match the same street name in another
      // city/state. A miss NULLS the coords — the record stays listed as an area item, the
      // untrusted marker is never rendered. Source-supplied coords are NEVER fenced.
      const verdict = fenceGeocode(g, gi.filedZip, deps.zipCentroid);
      await noteFenceOutcome(deps.noteFence, gi.input, verdict);
      if (!verdict.ok && entry.require_point_in_zip) { report.geocode_failures++; report.rejected!.zip_disagreement++; if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: `geocode fence rejected - (${verdict.reason})`, sample: caseNo ?? "??" }); return null; }
      if (!verdict.ok) {
        report.geocode_failures++;
        report.quarantined.push({ reason: verdict.reason, sample: address });
        lat = null; lng = null; geoPrecision = "jurisdiction"; scope = "area";
      } else {
        if (entry.require_point_in_zip) {
          // THE POLYGON RULE (PR #3306): the point must be a member of THIS ZIP's boundary. Membership
          // that cannot be known fails closed: the record is rejected, never assumed to belong.
          const v = await polygonVerdict(deps, g.lat, g.lng);
          if (v !== "member") {
            if (v === "outside") report.rejected!.zip_disagreement++; else report.rejected!.zip_not_measured++;
            if (report.quarantined.length < REJECT_SAMPLE_CAP) report.quarantined.push({ reason: `geocoded point is ${v} for ZIP ${reportZip} - rejected`, sample: caseNo ?? "??" });
            return null;
          }
        }
        lat = g.lat; lng = g.lng; geoPrecision = "address"; scope = "point";
        if (g.match_type) geoQuality.match_type = g.match_type;
        if (g.matched_address) geoQuality.matched_address = g.matched_address;
        if (g.geocode_source) geoQuality.geocode_source = g.geocode_source;
        if (g.needs_review !== undefined) geoQuality.needs_review = g.needs_review;
      }
    }
  } else {
    geoPrecision = "jurisdiction"; scope = "area"; lat = null; lng = null;
  }
  // DECISION HISTORY, built from values this row already proves: the publisher's own
  // status word, its own decision_date column, and the official URL the
  // anti-fabrication gate already required. `decided_on` stays null when the source
  // states no decision date — never filled from file_date or the refresh clock.
  const decisionRec = decisionFor({
    bucket, statusRaw,
    decisionDate: isoDay(readCol(row, cm.decision_date)),
    recordUrl, urlPrecision: precision,
  });

  const rec: NormalizedRecord = {
    source_id: `csv:${hostOf(entry.url)}:${entry.registry_id}:${caseNo ?? title}`,
    source_class: "csv",
    source_registry_id: entry.registry_id,
    jurisdiction: entry.jurisdiction,
    label: (title || caseNo || "Development record").slice(0, 120),
    title,
    use_type: useType,
    type_raw: typeSrcVal || null,   // verbatim publisher value, pre-map (see NormalizedRecord)
    bucket,
    type: BUCKET_TO_TYPE[bucket],
    decision: decisionRec,
    decided: decisionRec !== null,
    decision_evidence: decisionEvidenceLevel(entry),
    relevance: "development",
    rel_rule: `source:csv:${entry.registry_id}`,
    layer: layerFor(useType),
    status_raw: statusRaw,
    file_date: isoDay(readCol(row, cm.file_date)),
    file_date_kind: entry.file_date_kind ?? "filed",
    decision_date: isoDay(readCol(row, cm.decision_date)),
    address,
    lat, lng, scope, geo_precision: geoPrecision,
    zip: valOrNull(readCol(row, cm.zip)),
    case_number: caseNo,
    record_url: recordUrl,
    record_url_precision: precision,
    ...scopeField(readCol(row, cm.scope_text), title),
    ...geoQuality,
  };
  if (row[SCOPE_ORIGIN_KEY] === SCOPE_ORIGIN_MEMBER) rec.scope_origin = SCOPE_ORIGIN_MEMBER;
  return rec;
}

// ───────────────────────────── fetch / parse / project ─────────────────────────────

/** Fetch + parse the CSV ONCE per cache window, applying the entry's include_types
 *  whitelist, recency window, and column projection at parse time so only the compact
 *  kept rows are held in memory / served to every ZIP in the batch. */
async function loadFile(entry: CsvRegistryEntry, deps: CsvDeps): Promise<{ rows: Record<string, unknown>[]; stats?: FileStats }> {
  const ttlMs = (entry.cache_minutes ?? 360) * 60000;
  const cached = FILE_CACHE.get(entry.registry_id);
  if (cached && Date.now() - cached.at < ttlMs) return { rows: cached.rows, stats: cached.stats };

  const url = expandUrlDateTokens(entry.url);   // {today-400d} style rolling window; a no-op for plain URLs
  const res = await deps.fetch(url, {
    headers: { "Accept": "text/csv", "User-Agent": "HomeSignal public-records refresh (contact: admin@homesignal.net)" },
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${entry.url}`);
  const text = await res.text();

  let stats: FileStats | undefined;
  let parsed: string[][];
  if (entry.record_start_pattern) {
    // Line-oriented export: reassemble records, then accept only rows that are exactly header width.
    const re = reassembleRecords(text, new RegExp(entry.record_start_pattern));
    const hdr = parseCsv(re.header)[0] ?? [];
    parsed = [hdr];
    stats = { records: re.records.length, malformed: 0, malformed_ids: [], duplicate_ids: [], rejected_no_zip: 0 };
    const idIdx = Math.max(0, hdr.indexOf((entry.dedupe_column ?? firstCol(entry.column_map.case_number)) as string));
    // FAIL CLOSED (governance: a fetch that fails must not collect as an empty success): an outage page,
    // a changed header or a mostly-unparseable export throws, so the collector keeps the old rows.
    for (const col of new Set(Object.values(entry.column_map).flatMap((r) => (r ? (Array.isArray(r) ? r : [r]) : [])))) {
      if (!hdr.includes(col)) throw new Error(`export header lacks mapped column "${col}"`);
    }
    if (!re.records.length) throw new Error("export has no records");
    for (const rec of re.records) {
      const rows = parseCsv(rec);
      if (rows.length === 1 && rows[0].length === hdr.length) parsed.push(rows[0]);
      else { stats.malformed++; stats.malformed_ids.push(String(rows[0]?.[idIdx] ?? "").slice(0, 40)); }   // ID only: never row text
    }
    if (stats.malformed > Math.max(20, stats.records * 0.25)) throw new Error(`${stats.malformed} of ${stats.records} records are malformed`);
  } else {
    parsed = parseCsv(text);
  }
  if (!parsed.length) throw new Error("empty CSV");
  const header = parsed.shift() as string[];
  const hIdx = new Map<string, number>();
  header.forEach((h, i) => hIdx.set(h.trim(), i));
  if (entry.dedupe_column && hIdx.has(entry.dedupe_column)) {
    const di = hIdx.get(entry.dedupe_column) as number;
    const d = dedupeByKey(parsed, (r) => `${entry.registry_id}|${String(r[di] ?? "").trim()}`);
    parsed = d.kept;
    if (stats) stats.duplicate_ids = d.duplicates.map((k) => k.slice(entry.registry_id.length + 1));
  }
  // zip_from_address: derive the virtual ZIP column; rows with no ZIP are counted and dropped here.
  const addrCol = entry.zip_from_address ? firstCol(entry.column_map.address) : null;
  const addrIdx = addrCol ? (hIdx.get(addrCol) ?? -1) : -1;
  const zipOf = new Map<string[], string>();
  if (entry.zip_from_address) {
    const keep: string[][] = [];
    for (const r of parsed) {
      const z = situsZip(addrIdx >= 0 ? r[addrIdx] : null);
      if (z) { zipOf.set(r, z); keep.push(r); } else if (stats) stats.rejected_no_zip++;
    }
    parsed = keep;
  }

  // Column projection: keep only the columns the entry maps.
  const wanted = new Set<string>();
  for (const ref of Object.values(entry.column_map)) {
    if (!ref) continue;
    for (const c of Array.isArray(ref) ? ref : [ref]) wanted.add(c);
  }
  if (entry.taxlot_fallback) wanted.add(entry.taxlot_fallback.column);   // the lot key the fallback joins on
  if (entry.record_url_template) {
    for (const m of entry.record_url_template.matchAll(/\{(\w+)\}/g)) if (m[1] !== "case_number") wanted.add(m[1]);
  }
  const wantedIdx: [string, number][] = [...wanted].map((c) => [c, hIdx.get(c) ?? -1]);

  const typeCol = firstCol(entry.column_map.type_source);
  const typeIdx = typeCol ? (hIdx.get(typeCol) ?? -1) : -1;
  const include = entry.include_types ? new Set(entry.include_types.map((t) => t.trim())) : null;
  const dateCol = firstCol(entry.column_map.file_date);
  const dateIdx = dateCol ? (hIdx.get(dateCol) ?? -1) : -1;
  const cutoff = entry.recency_days && entry.recency_days > 0
    ? Date.now() - entry.recency_days * 86400000 : null;

  const rows: Record<string, unknown>[] = [];
  for (const raw of parsed) {
    if (include && typeIdx >= 0) {
      const t = String(raw[typeIdx] ?? "").trim();
      if (!include.has(t)) continue;                     // noise dropped at parse (the CSV "at source")
    }
    if (cutoff != null && dateIdx >= 0) {
      const d = new Date(String(raw[dateIdx] ?? "").trim());
      if (isNaN(d.getTime()) || d.getTime() < cutoff) continue;
    }
    const obj: Record<string, unknown> = {};
    for (const [c, i] of wantedIdx) if (i >= 0) obj[c] = raw[i];
    if (entry.zip_from_address) obj[SITUS_ZIP_COL] = zipOf.get(raw);
    rows.push(obj);
  }
  FILE_CACHE.set(entry.registry_id, { at: Date.now(), rows, stats });
  return { rows, stats };
}

/** RFC-4180 CSV parser (quotes, escaped quotes, embedded commas/newlines) — SLICE-BASED.
 *  The naive per-char `field += ch` implementation blew the edge worker's CPU budget on the
 *  15 MB San Diego file (WORKER_RESOURCE_LIMIT, 2026-07-16 smoke test); this scanner slices
 *  fields out of the source string and uses native indexOf for quoted spans, parsing the
 *  same file in a few hundred ms. Behavior is byte-identical (unit-tested). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    let field: string;
    if (text.charCodeAt(i) === 34 /* '"' */) {
      // quoted field: jump between quote chars with indexOf; '""' is an escaped quote.
      let j = i + 1;
      let hasEsc = false;
      for (;;) {
        const idx = text.indexOf('"', j);
        if (idx === -1) { j = n; break; }
        if (text.charCodeAt(idx + 1) === 34) { hasEsc = true; j = idx + 2; continue; }
        j = idx; break;
      }
      field = text.slice(i + 1, j);
      if (hasEsc) field = field.replaceAll('""', '"');
      i = Math.min(j + 1, n);
    } else {
      let j = i;
      while (j < n) {
        const c = text.charCodeAt(j);
        if (c === 44 /* , */ || c === 10 /* \n */ || c === 13 /* \r */) break;
        j++;
      }
      field = text.slice(i, j);
      i = j;
    }
    row.push(field);
    const c = i < n ? text.charCodeAt(i) : -1;
    if (c === 44) { i++; continue; }        // comma → next field on the same row
    if (c === 13) i++;                       // consume \r
    if (i < n && text.charCodeAt(i) === 10) i++;   // consume \n
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  }
  // Text ended right after a comma: the dangling empty field closes the pending row.
  if (row.length) { row.push(""); rows.push(row); }
  return rows;
}

/** Planar miles between two points (same small-angle approximation the engine uses). */
function milesBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const MILES_PER_DEG_LAT = 69.0;
  const n = (lat2 - lat1) * MILES_PER_DEG_LAT;
  const e = (lng2 - lng1) * MILES_PER_DEG_LAT * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(e, n);
}

// ───────────────────────────── small helpers (ckan.ts siblings) ─────────────────────────────

function readCol(row: Record<string, unknown>, ref?: ColumnRef): unknown {
  if (!ref) return undefined;
  if (Array.isArray(ref)) {
    const parts = ref.map((c) => row[c]).filter((v) => v != null && String(v).trim() !== "").map((v) => String(v).trim());
    return parts.length ? parts.join(" ") : undefined;
  }
  return row[ref];
}

function firstCol(ref?: ColumnRef): string | null {
  if (!ref) return null;
  return Array.isArray(ref) ? (ref[0] ?? null) : ref;
}

function valOrNull(v: unknown): string | null {
  const s = v == null ? "" : String(v).trim();
  return s === "" ? null : s;
}

function numOrNull(v: unknown): number | null {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isoDay(v: unknown): string | null {
  if (v == null || String(v).trim() === "") return null;
  const s = String(v).trim();
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function extractUrl(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "object" && v !== null && "url" in (v as Record<string, unknown>)) {
    return valOrNull((v as Record<string, unknown>).url);
  }
  const s = String(v).trim();
  return /^https?:\/\//i.test(s) ? s : null;
}

function fillTemplate(tpl: string, row: Record<string, unknown>, caseNo: string | null): string | null {
  const out = tpl.replace(/\{(\w+)\}/g, (_, k) => {
    if (k === "case_number" && caseNo) return encodeURIComponent(caseNo);
    const v = row[k];
    return v == null ? "" : encodeURIComponent(String(v).trim());
  });
  return /^https?:\/\//i.test(out) && !/\{\w+\}/.test(out) && !/=($|&)/.test(out) && !/\/($|\?)/.test(out.replace(/^https?:\/\/[^/]+/, "")) ? out : null;
}

function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return url; }
}

/** Map layer from the (already source-derived) classification — byte-for-byte the
 *  socrata.ts mapping so the same use_type renders on the same layer everywhere. */
function layerFor(useType: string): string {
  switch (useType.toLowerCase()) {
    case "industrial": return "industrial";
    case "utility": return "energy";
    case "residential": return "residential";
    case "commercial": return "commercial";
    case "civic/public": return "civic";
    default: return "development";     // Development / unclassified → neutral
  }
}
