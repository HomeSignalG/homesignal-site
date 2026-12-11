// Tax-lot fallback for csv permit ledgers whose street address the geocoder could not match.
//
// A permit that names a tax lot is pinned ONLY from that lot's own parcel polygon in the county's published
// Taxlots layer, and only when ALL of these hold (each failure is UNRESOLVED, a reason is counted, and nothing is guessed):
//   1. the lot key has the county's own shape (a placeholder such as 00-00-0000-00000 is not a lot);
//   2. the layer returns EXACTLY ONE parcel for it;
//   3. the point is an interior point of THAT parcel's own polygon (shared helper, county-cases.parcelSamplePoints):
//      a same-ZIP test alone passes bad points, so the point is verified against its own parcel first;
//   4. the caller then requires the point to be a member of the report ZIP's polygon.
// Nothing here writes to the shared address-text geocode cache: a parcel point is never stored as a geocode.
import { parcelSamplePoints } from "./county-cases.ts";

export interface TaxlotFallback {
  /** ArcGIS FeatureServer layer URL of the county's own parcels. */
  url: string;
  /** Field in the parcel layer holding the lot key. */
  key_field: string;
  /** Permit column holding the lot key. */
  column: string;
  /** The county's lot-key shape. Anything else is not a lot. */
  key_pattern: string;
}

export type TaxlotPin = { lat: number; lng: number } | { reason: "invalid_key" | "no_parcel" | "not_unique" | "no_interior_point" | "layer_unavailable" };

const BATCH = 60;

export function validLotKey(raw: unknown, cfg: TaxlotFallback): string | null {
  const k = String(raw ?? "").trim().toUpperCase();
  if (!k || !new RegExp(cfg.key_pattern).test(k)) return null;
  if (/^0{6}/.test(k)) return null;   // township 00 / all-zero placeholders are not lots
  return k;
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Resolve every key once. A batch that cannot be read marks its keys layer_unavailable (retried next run, never cached). */
export async function loadParcelPins(fetchFn: FetchFn, cfg: TaxlotFallback, keys: string[]): Promise<Map<string, TaxlotPin>> {
  const out = new Map<string, TaxlotPin>();
  const uniq = [...new Set(keys)];
  for (let i = 0; i < uniq.length; i += BATCH) {
    const batch = uniq.slice(i, i + BATCH);
    const found = new Map<string, number[][][][]>();
    try {
      const body = new URLSearchParams({
        where: `${cfg.key_field} IN (${batch.map((k) => `'${k.replace(/'/g, "''")}'`).join(",")})`,
        outFields: cfg.key_field, returnGeometry: "true", outSR: "4326", f: "json",
      });
      const r = await fetchFn(`${cfg.url}/query`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json() as { error?: unknown; features?: { attributes?: Record<string, unknown>; geometry?: { rings?: number[][][] } }[] };
      if (j.error) throw new Error("layer error");
      for (const f of j.features ?? []) {
        const k = String(f.attributes?.[cfg.key_field] ?? "").trim().toUpperCase();
        if (!k) continue;
        const list = found.get(k) ?? [];
        list.push((f.geometry?.rings ?? []) as unknown as number[][][]);
        found.set(k, list as never);
      }
    } catch {
      for (const k of batch) out.set(k, { reason: "layer_unavailable" });
      continue;
    }
    for (const k of batch) {
      const feats = found.get(k) ?? [];
      if (feats.length === 0) { out.set(k, { reason: "no_parcel" }); continue; }
      if (feats.length > 1) { out.set(k, { reason: "not_unique" }); continue; }
      const pts = parcelSamplePoints(feats[0] as unknown as number[][][], 49).filter((p) => p.kind === "interior");
      if (!pts.length) { out.set(k, { reason: "no_interior_point" }); continue; }
      // the interior point nearest the mean of the interior points: deterministic, and inside the parcel's own polygon
      const mLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length, mLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
      pts.sort((a, b) => ((a.lat - mLat) ** 2 + (a.lng - mLng) ** 2) - ((b.lat - mLat) ** 2 + (b.lng - mLng) ** 2));
      out.set(k, { lat: pts[0].lat, lng: pts[0].lng });
    }
  }
  return out;
}
