// geocode-cache.ts — the write-once, quality-aware geocode cache for the dev tracker.
//
// Root problem it fixes: point records (TABS today) were geocoded blind with Census
// range-interpolation and stored as lat/lng only — no quality signal, no automatic
// flagging, no way to tell a good point from a bad one. This module resolves each real
// address ONCE, classifies the match quality, flags anything that isn't precise, and
// persists the lot (docs/geocodes-setup.sql).
//
// Design goals (confirmed with the owner before build):
//  • Write-once, quality-aware: a read-through cache keyed by canonicalAddr(); a miss
//    runs the LADDER and stores the classified result — never "cache whatever
//    interpolation returned" with no label.
//  • Source-agnostic scaffolding: the ladder is an injected, ordered array of rungs
//    (highest precision first). Adding a parcel/rooftop rung later = prepend one rung.
//    resolveGeocode(), the needs_review rule, the table, and the frontend gate are all
//    untouched — no schema or client rework.
//  • Portable to the Python ingest repo later WITHOUT a rewrite: the only runtime
//    couplings are (a) the geocoder transport (a rung) and (b) the DB surface
//    (GeocodeStore = two ops). Re-implement those two in Python against the same table
//    and enum; the classify + flag logic is language-neutral and lives here.

export type MatchType =
  | "rooftop"
  | "parcel_centroid"
  | "range_interpolated"
  | "zip_centroid"
  | "county_centroid"
  | "failed";

// DISTINCT, ORDERED quality tiers. Higher = more precise. parcel_centroid is its OWN tier
// between rooftop and range_interpolated — never folded into rooftop. This ordering is the
// single source of truth the never-downgrade guard uses (mirrored in SQL as
// geocode_quality_rank(); see docs/txgio-geocode-tables.sql). Keep the two in lockstep.
export const QUALITY_RANK: Record<MatchType, number> = {
  rooftop: 3,
  parcel_centroid: 2,
  range_interpolated: 1,
  zip_centroid: 0,
  county_centroid: 0,
  failed: -1,
};

// Only a ROOFTOP point is precise enough to clear the review queue. A parcel centroid is a
// real, rendered point (better than interpolation) but STAYS flagged (needs_review=true):
// on a large/industrial lot a centroid can sit well off the building, so we surface it for an
// optional rooftop upgrade rather than trusting it silently (owner decision, #2). match_type
// still carries the exact tier (rooftop | parcel | range_interpolated) so the frontend can
// style all three distinctly.
export const CLEARS_REVIEW: ReadonlySet<MatchType> = new Set<MatchType>(["rooftop"]);

export interface GeocodeResult {
  canonical_addr: string;
  input_address: string;
  lat: number | null;
  lng: number | null;
  match_type: MatchType;
  matched_address: string | null;
  geocode_source: string;
  needs_review: boolean;
  review_reason: string | null;
  // Last write / last TTL retry. Used to decide whether a cached 'failed' row is
  // still fresh. Absent on older callers and on in-memory results that never read
  // the table.
  geocoded_at?: string;
  updated_at?: string;
  geofence_status?: string | null;
  // Provider diagnostics for callers that must record provenance (the data-centre derived-
  // location batch). NEVER persisted by supabaseStore -- public.geocodes' contract is unchanged
  // -- and absent on a cache hit, because the cache stores no provider response.
  diag?: GeocodeDiag;
}

export interface GeocodeDiag {
  provider_candidates: number;       // how many matches the provider returned (1 = unambiguous)
  provider_matched_addresses: string[];
}

// One rung of the ladder. resolve() returns a classified point, or null on a miss so
// the next (lower-precision) rung is tried. A rung classifies its OWN match_type —
// only the rung knows whether it produced a rooftop, a parcel centroid, or an
// interpolation.
export interface GeocoderRung {
  source: string;
  // input = the raw filed address (what an HTTP geocoder wants); canonical = canonicalAddr(input)
  // (the exact key a loaded-dataset rung, e.g. TxGIO, looks up). A rung uses whichever it needs.
  resolve: (
    input: string,
    canonical: string,
  ) => Promise<{ lat: number; lng: number; match_type: MatchType; matched_address: string | null; diag?: GeocodeDiag } | null>;
}

// Minimal DB surface so this module ports cleanly (same two ops in Python later).
export interface GeocodeStore {
  get: (canonical_addr: string) => Promise<GeocodeResult | null>;
  put: (row: GeocodeResult & { provider_vintage?: string }) => Promise<void>;
  /** Bump updated_at on a failed row. Needed because upsert_geocode_if_better will
   *  not overwrite failed→failed (equal rank), so a TTL retry that still misses
   *  (or hits transport) would otherwise re-query Census on every refresh. */
  touchFailed?: (canonical_addr: string) => Promise<void>;
  /** Many rows in ONE request (batch prefetch only). Missing addresses are simply absent from the map. */
  getMany?: (canonical_addrs: string[]) => Promise<Map<string, GeocodeResult>>;
}

/** Cached failures older than this are retried. Fresh failures stay cached so a
 *  genuine no-match is not re-sent to Census on every report refresh. */
export const FAILED_RETRY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function failedRowIsFresh(row: GeocodeResult, nowMs = Date.now()): boolean {
  if (row.match_type !== "failed") return true;
  const raw = row.updated_at || row.geocoded_at;
  if (!raw) return false;
  const t = Date.parse(raw);
  if (!Number.isFinite(t)) return false;
  return nowMs - t < FAILED_RETRY_TTL_MS;
}

/** A geocoder transport failure (timeout, HTTP 5xx/4xx, non-JSON body). Distinct from a
 *  completed lookup that found no match. Transport must NOT be persisted as match_type=
 *  'failed' — that row would stick forever and never be retried. */
export class GeocodeTransportError extends Error {
  readonly kind = "transport" as const;
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "GeocodeTransportError";
    this.status = status;
  }
}

export function isGeocodeTransportError(e: unknown): e is GeocodeTransportError {
  if (e instanceof GeocodeTransportError) return true;
  if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return true;
  return false;
}

export const REVIEW_REASON_NO_MATCH = "census_no_match";
export const REVIEW_REASON_TRANSPORT = "census_transport (not cached)";

/** Classify one rung hit into the stored result. The ONE place a hit becomes a row, used by the
 *  per-address ladder (resolveGeocode) and by the batch prefetch alike. */
function resultFromHit(
  source: string,
  hit: NonNullable<Awaited<ReturnType<GeocoderRung["resolve"]>>>,
  input_address: string,
  canonical_addr: string,
): GeocodeResult {
  const clears = CLEARS_REVIEW.has(hit.match_type);
  const nCand = hit.diag?.provider_candidates;
  const candNote = nCand && nCand > 1 ? `candidates=${nCand}` : null;
  const review = clears
    ? candNote
    : `match_type=${hit.match_type} (not rooftop) — flagged for optional precise upgrade${candNote ? `; ${candNote}` : ""}`;
  return {
    canonical_addr,
    input_address,
    lat: hit.lat,
    lng: hit.lng,
    match_type: hit.match_type,
    matched_address: hit.matched_address,
    geocode_source: source,
    needs_review: !clears,
    review_reason: review,
    diag: hit.diag,
  };
}

/** The write-once read-through cache. Hit → stored row; miss → run ladder in order,
 *  classify, set needs_review, persist, return. Never throws for a geocode miss — a
 *  failed resolve is a first-class result (match_type='failed', needs_review=true), so
 *  the caller quarantines the record instead of the page breaking. */
export async function resolveGeocode(
  store: GeocodeStore,
  input_address: string,
  canonical_addr: string,
  ladder: GeocoderRung[],
  opts?: { providerVintage?: string; forceRefresh?: boolean },
): Promise<GeocodeResult> {
  // Normal (write-once) path: return the cached row untouched. forceRefresh (the re-geocode
  // batch) SKIPS the cache read so the ladder runs fresh — but the write still goes through the
  // SQL improvement guard (upsert_geocode_if_better), so a re-run can only upgrade, never
  // downgrade, and there is no delete/refresh gap where the row goes missing.
  if (!opts?.forceRefresh) {
    const cached = await store.get(canonical_addr).catch(() => null);
    if (cached && failedRowIsFresh(cached)) return cached;
  }

  let resolved: GeocodeResult = {
    canonical_addr,
    input_address,
    lat: null,
    lng: null,
    match_type: "failed",
    matched_address: null,
    geocode_source: "none",
    needs_review: true,
    review_reason: REVIEW_REASON_NO_MATCH,
  };

  // A rung returns null on a COMPLETED miss (HTTP 200, no match / dataset miss) → try the
  // next rung. A transport error is not a miss: swallow it so the page does not break, but
  // remember it so we do not persist a sticky 'failed' when Census never answered.
  let sawTransport = false;
  for (const rung of ladder) {
    let hit: Awaited<ReturnType<GeocoderRung["resolve"]>> = null;
    try {
      hit = await rung.resolve(input_address, canonical_addr);
    } catch (e) {
      if (isGeocodeTransportError(e) || e instanceof Error) {
        sawTransport = true;
        continue;
      }
      sawTransport = true;
      continue;
    }
    if (!hit) continue;
    resolved = resultFromHit(rung.source, hit, input_address, canonical_addr);
    break;
  }

  // Persist a genuine no-match so we don't re-hit a dead address every refresh. Do NOT
  // persist a transport failure as a new 'failed' — that would look like a no-match.
  // If this call skipped a stale cached failure, touch it so a down Census is not
  // re-queried on the next refresh.
  if (resolved.match_type === "failed" && sawTransport) {
    await store.touchFailed?.(canonical_addr).catch(() => {});
    return { ...resolved, review_reason: REVIEW_REASON_TRANSPORT };
  }
  await store.put({ ...resolved, provider_vintage: opts?.providerVintage }).catch(() => {});
  if (resolved.match_type === "failed") {
    await store.touchFailed?.(canonical_addr).catch(() => {});
  }
  return resolved;
}

// ─────────────────────────── rungs ───────────────────────────

/** Today's only rung: US Census onelineaddress, Public_AR_Current benchmark.
 *  This benchmark is address-range interpolation along TIGER/Line segments — it has NO
 *  rooftop tier — so every successful match is classified 'range_interpolated' and is
 *  therefore always flagged for review. That is the correct, honest signal until a
 *  parcel/rooftop rung is added ahead of this one. Returns null on no match → the caller
 *  falls to the next rung, or (today, with only this rung) to a 'failed' result. */
/** Trailing 5-digit ZIP on a one-line address or a Census matchedAddress. */
export function trailingZip5(s: string): string | null {
  return (s || "").match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1] ?? null;
}

export function censusMatchZip(m: { matchedAddress?: string; addressComponents?: { zip?: string } }): string | null {
  const fromComp = String(m.addressComponents?.zip ?? "").match(/^(\d{5})/)?.[1];
  return fromComp || trailingZip5(String(m.matchedAddress ?? ""));
}

/** Prefer the candidate whose matched ZIP equals the ZIP on the input. Fall back
 *  to Census's first match when the input has no ZIP or no candidate agrees. */
export function pickCensusMatch<T extends { matchedAddress?: string; addressComponents?: { zip?: string } }>(
  matches: T[],
  input: string,
): T | undefined {
  if (!matches.length) return undefined;
  const filed = trailingZip5(input);
  if (filed && matches.length > 1) {
    const preferred = matches.find((m) => censusMatchZip(m) === filed);
    if (preferred) return preferred;
  }
  return matches[0];
}

export function censusRung(fetchFn: typeof fetch): GeocoderRung {
  return {
    source: "census_onelineaddress",
    resolve: async (input: string) => {
      const q = new URLSearchParams({ address: input, benchmark: "Public_AR_Current", format: "json" });
      let r: Response;
      try {
        r = await fetchFn(
          `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${q}`,
          { signal: AbortSignal.timeout(15000) },
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : "census fetch failed";
        throw new GeocodeTransportError(msg);
      }
      if (!r.ok) {
        throw new GeocodeTransportError(`census HTTP ${r.status}`, r.status);
      }
      let data: { result?: { addressMatches?: unknown[] } };
      try {
        data = await r.json();
      } catch {
        throw new GeocodeTransportError("census response was not JSON");
      }
      const matches = (data?.result?.addressMatches ?? []) as {
        coordinates?: { x?: unknown; y?: unknown };
        matchedAddress?: string;
        addressComponents?: { zip?: string };
      }[];
      if (!matches.length) return null;
      const m = pickCensusMatch(matches, input);
      if (!m) return null;
      const c = m.coordinates;
      return {
        lat: Number(c?.y),
        lng: Number(c?.x),
        match_type: "range_interpolated" as MatchType,
        matched_address: m.matchedAddress ?? input,
        // Behaviour unchanged (first match, as before); the count is RECORDED so a caller that
        // must not act on an ambiguous match can see that there was more than one.
        diag: {
          provider_candidates: matches.length,
          // deno-lint-ignore no-explicit-any
          provider_matched_addresses: matches.map((x: any) => String(x?.matchedAddress ?? "")),
        },
      };
    },
  };
}

/** Dataset rung — a LOCAL-DATASET lookup, no runtime egress, no per-call cost. Reads a table
 *  the CI loader populated (today: national_address_points from OpenAddresses), keyed by
 *  canonicalAddr(). Returns the point AT THE TIER THE LOADER STAMPED ON THE ROW (match_type):
 *  OpenAddresses defaults to 'parcel_centroid' and is only 'rooftop' where the source gave an
 *  explicit rooftop signal — so precision is never overstated. A miss returns null → next rung.
 *  (No commercial geocoder rung exists — the ladder is zero-fee: this dataset, then Census.) */
// deno-lint-ignore no-explicit-any
export function datasetRung(supabase: any, table: string, source = table): GeocoderRung {
  return {
    source,
    resolve: async (_input: string, canonical: string) => {
      const { data } = await supabase.from(table).select("lat,lng,match_type").eq("canonical_addr", canonical).maybeSingle();
      if (!data || typeof data.lat !== "number" || typeof data.lng !== "number") return null;
      // Honour the row's stamped tier; fall back to the conservative parcel_centroid, never rooftop.
      const mt = (data.match_type === "rooftop" || data.match_type === "parcel_centroid") ? data.match_type : "parcel_centroid";
      return { lat: data.lat, lng: data.lng, match_type: mt as MatchType, matched_address: canonical };
    },
  };
}

/** THE production ladder, in one place. index.ts (the report engine) and the data-centre
 *  derived-location batch both call this, so there is exactly one ladder: the zero-fee
 *  OpenAddresses dataset rung, then Census range interpolation. */
// deno-lint-ignore no-explicit-any
export function productionLadder(supabase: any, fetchFn: typeof fetch): GeocoderRung[] {
  return [datasetRung(supabase, "national_address_points", "openaddresses"), censusRung(fetchFn)];
}

// ─────────────────────────── store ───────────────────────────

// The only Supabase-coupled piece. A Python port reimplements just this against the
// same `geocodes` table. `supabase` is the createClient() instance; typed loosely to
// avoid dragging the supabase-js types across the module boundary.
// deno-lint-ignore no-explicit-any
export function supabaseStore(supabase: any): GeocodeStore {
  const COLS =
    "canonical_addr,input_address,lat,lng,match_type,matched_address,geocode_source,needs_review,review_reason,geofence_status,geocoded_at,updated_at";
  return {
    get: async (canonical_addr: string) => {
      const { data } = await supabase.from("geocodes").select(COLS).eq("canonical_addr", canonical_addr).maybeSingle();
      return (data as GeocodeResult) ?? null;
    },
    getMany: async (canon: string[]) => {
      const out = new Map<string, GeocodeResult>();
      for (let i = 0; i < canon.length; i += 100) {
        const { data } = await supabase.from("geocodes").select(COLS).in("canonical_addr", canon.slice(i, i + 100));
        for (const r of (data ?? []) as GeocodeResult[]) out.set(r.canonical_addr, r);
      }
      return out;
    },
    touchFailed: async (canonical_addr: string) => {
      await supabase.from("geocodes").update({ updated_at: new Date().toISOString() })
        .eq("canonical_addr", canonical_addr).eq("match_type", "failed");
    },
    put: async (row) => {
      // THE IMPROVEMENT GUARD lives in SQL: upsert_geocode_if_better() inserts a new address,
      // but on conflict only overwrites when the new tier STRICTLY OUTRANKS the stored one
      // (geocode_quality_rank(excluded) > geocode_quality_rank(existing)). So a re-geocode can
      // only ever upgrade a point — a lower/equal tier (incl. a transient 'failed') can never
      // clobber a better stored point. Routing every write through it makes the guarantee
      // universal (write-once path AND the re-geocode batch), not batch-only.
      await supabase.rpc("upsert_geocode_if_better", {
        p_canonical: row.canonical_addr,
        p_input: row.input_address,
        p_lat: row.lat,
        p_lng: row.lng,
        p_match_type: row.match_type,
        p_matched: row.matched_address,
        p_source: row.geocode_source,
        p_needs_review: row.needs_review,
        p_review_reason: row.review_reason,
        p_vintage: row.provider_vintage ?? null,
      });
    },
  };
}


// ─────────────────────────── batch prefetch ───────────────────────────
// OPT-IN, for a large csv feed whose per-address Census calls do not fit one run. It only FILLS THE SAME
// CACHE (public.geocodes) that resolveGeocode reads, through the same store, the same classification and the
// same improvement guard; the per-row path then reads the cache exactly as before, so every fence (matched
// ZIP, distance, polygon membership) still runs on each row afterwards. Nothing here decides a point is valid.
//   - Order is the ladder's: a cached row wins, then the dataset rung (OpenAddresses), then Census.
//   - Census batch (addressbatch, same Public_AR_Current benchmark) is used only for what is still unknown.
//   - A batch "Match" is cached only when its matched ZIP equals the filed ZIP; anything else (a different ZIP, a
//     Tie) is left UNCACHED so the one-line path, which prefers the candidate in the filed ZIP, decides.
//   - A batch "No_Match" is cached as a genuine no-match only when a city was supplied (a well-formed query).
//   - A transport failure caches nothing. An unanswered address stays unanswered, never a no-match.

export interface BatchItem { input: string; city?: string | null }
export interface BatchStats {
  unique: number; cached: number; dataset: number; sent: number;
  matched: number; no_match: number; deferred_to_oneline: number; transport_failed: number; chunks: number;
}
export const CENSUS_BATCH_MAX = 1000;

/** One line of a quoted CSV (the Census batch answer has no embedded newlines). */
export function parseQuotedCsvLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Split a one-line address ("123 MAIN ST REDMOND, OR 97756") into the batch columns. `city` is the entry's
 *  own list of place names; a trailing one is taken off the street. No usable state+ZIP -> null. */
export function splitOneLine(input: string, city?: string | null): { street: string; city: string; state: string; zip: string } | null {
  const m = String(input).trim().match(/^(.*?),?\s*([A-Za-z]{2})\s+(\d{5})(?:-\d{4})?$/);
  if (!m) return null;
  let street = m[1].trim().replace(/,\s*$/, "");
  let c = (city ?? "").trim();
  if (c) {
    const re = new RegExp(`[\\s,]+${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    street = street.replace(re, "").trim();
  }
  if (!street) return null;
  return { street, city: c, state: m[2].toUpperCase(), zip: m[3] };
}

/** Fill the geocode cache for many addresses at once. Never throws. */
export async function prefetchGeocodes(
  store: GeocodeStore,
  items: { input: string; canonical: string; city?: string | null }[],
  opts: { fetchFn: typeof fetch; datasetRung?: GeocoderRung; timeoutMs?: number; maxBatch?: number },
): Promise<BatchStats> {
  const st: BatchStats = { unique: 0, cached: 0, dataset: 0, sent: 0, matched: 0, no_match: 0, deferred_to_oneline: 0, transport_failed: 0, chunks: 0 };
  const seen = new Set<string>();
  const todo: { input: string; canonical: string; parts: NonNullable<ReturnType<typeof splitOneLine>>; city: string }[] = [];
  const uniq = [...new Set(items.map((i) => i.canonical))];
  const known = store.getMany ? await store.getMany(uniq).catch(() => null) : null;
  for (const it of items) {
    if (seen.has(it.canonical)) continue;
    seen.add(it.canonical); st.unique++;
    const cached = known ? (known.get(it.canonical) ?? null) : await store.get(it.canonical).catch(() => null);
    if (cached && failedRowIsFresh(cached)) { st.cached++; continue; }
    if (opts.datasetRung) {
      const hit = await opts.datasetRung.resolve(it.input, it.canonical).catch(() => null);
      if (hit) { await store.put(resultFromHit(opts.datasetRung.source, hit, it.input, it.canonical)).catch(() => {}); st.dataset++; continue; }
    }
    const parts = splitOneLine(it.input, it.city);
    if (!parts) { st.deferred_to_oneline++; continue; }
    todo.push({ input: it.input, canonical: it.canonical, parts, city: parts.city });
  }
  const max = Math.min(opts.maxBatch ?? CENSUS_BATCH_MAX, CENSUS_BATCH_MAX);
  for (let off = 0; off < todo.length; off += max) {
    const chunk = todo.slice(off, off + max);
    st.chunks++; st.sent += chunk.length;
    const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const body = new FormData();
    body.append("addressFile", new Blob([chunk.map((t, i) => [i, t.parts.street, t.parts.city, t.parts.state, t.parts.zip].map((v) => q(String(v))).join(",")).join("\n")], { type: "text/csv" }), "addresses.csv");
    body.append("benchmark", "Public_AR_Current");
    let text: string;
    try {
      const r = await opts.fetchFn("https://geocoding.geo.census.gov/geocoder/locations/addressbatch", { method: "POST", body, signal: AbortSignal.timeout(opts.timeoutMs ?? 25000) });
      if (!r.ok) { st.transport_failed += chunk.length; continue; }
      text = await r.text();
    } catch { st.transport_failed += chunk.length; continue; }
    const answered = new Set<number>();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const f = parseQuotedCsvLine(line);
      const idx = Number(f[0]);
      const t = Number.isInteger(idx) ? chunk[idx] : undefined;
      if (!t) continue;
      answered.add(idx);
      const status = (f[2] ?? "").trim();
      if (status === "Match") {
        const matched = f[4] ?? "";
        const [lng, lat] = String(f[5] ?? "").split(",").map(Number);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || trailingZip5(matched) !== t.parts.zip) { st.deferred_to_oneline++; continue; }
        await store.put(resultFromHit("census_addressbatch", { lat, lng, match_type: "range_interpolated", matched_address: matched || t.input }, t.input, t.canonical)).catch(() => {});
        st.matched++;
      } else if (status === "No_Match" && t.city) {
        await store.put({ canonical_addr: t.canonical, input_address: t.input, lat: null, lng: null, match_type: "failed", matched_address: null, geocode_source: "none", needs_review: true, review_reason: REVIEW_REASON_NO_MATCH }).catch(() => {});
        await store.touchFailed?.(t.canonical).catch(() => {});
        st.no_match++;
      } else st.deferred_to_oneline++;   // Tie, or a No_Match with no city: the one-line path decides
    }
    st.transport_failed += chunk.length - answered.size;   // rows the answer did not mention stay unanswered
  }
  return st;
}
