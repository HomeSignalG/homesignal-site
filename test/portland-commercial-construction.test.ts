// Offline test of the portland-commercial-construction-permits registry entry against 26 REAL features captured
// 2026-12-03 from the City of Portland's BDS_Permit_Commercial_Construction/MapServer/15 (fixtures/portland-commercial/sample.json).
// Drives the shipped arcgis connector; deps.fetch is a mock. NO network.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arcgisForZip, type ArcgisRegistryEntry } from "../supabase/functions/get-address-report/sources/arcgis.ts";
const root = process.cwd();
let failures = 0;
function check(name: string, cond: boolean, detail?: string) { if (cond) console.log(`  ✓ ${name}`); else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); } }
const registry = JSON.parse(readFileSync(join(root, "supabase/functions/get-address-report/jurisdiction-registry.json"), "utf8"));
const ENTRY = (registry.arcgis as ArcgisRegistryEntry[]).find((e) => e.registry_id === "portland-commercial-construction-permits")!;
check("registry carries the entry", !!ENTRY);
const FIX = JSON.parse(readFileSync(join(root, "fixtures/portland-commercial/sample.json"), "utf8"));
const MULT = [{ state: "OR", county: "Multnomah" }];
const calls: string[] = [];
const f = (async (input: RequestInfo | URL) => { calls.push(String(input)); return new Response(JSON.stringify(FIX), { status: 200 }); }) as typeof fetch;
// real centroid inside the downtown layer area (97205)
const { sites, reports } = await arcgisForZip("97205", MULT, [ENTRY], { fetch: f, zipCentroid: { lat: 45.5185, lng: -122.6936 } });
const r = reports[0];
const byKey = (k: number) => sites.find((s) => String(s.source_id).includes(String(k)) || String((s as { case_number?: string }).case_number) === String(k));

// 1. ADDRESS: array join, HOUSE trimmed (live HOUSE is space-padded: '    910')
const addrOf = (k: number) => sites.find((x) => String(x.record_url).includes(`/${k}_did/`))?.address;
check("padded HOUSE is trimmed in the joined address (FOLDERKEY 2008848: HOUSE '    910')", addrOf(2008848) === "910 N HARBOUR DR", String(addrOf(2008848)));
check("a row with no HOUSE joins the rest, no stray spaces (FOLDERKEY 2474675)", addrOf(2474675) === "NW FRONT AVE", String(addrOf(2474675)));
check("no emitted address has leading/double spaces", sites.every((s) => !s.address || (s.address === s.address.trim() && !/\s{2,}/.test(s.address))));
// 2. STATUSES
// (the mock ignores WHERE, so Utility rows reach the connector here; Utility is excluded at source, asserted in 3.)
const expected = FIX.features.filter((x: any) => !["Expired", "Abandoned", "Admin Hold"].includes(x.attributes.STATUS));
check("emitted = every fetched row minus Expired/Abandoned/Admin Hold", sites.length === expected.length, `emitted=${sites.length} expected=${expected.length}`);
check("nothing unmapped, nothing blank", r.unmapped_statuses.length === 0 && r.blank_status === 0, JSON.stringify(r.unmapped_statuses));
check("Final → operating", sites.filter((s) => s.status_raw === "Final").every((s) => s.type === "operating" || s.bucket === "operating"));
// 3. UTILITY excluded at source
const w = new URL(calls[0]).searchParams.get("where") ?? "";
check("WHERE excludes Utility", /TYPE <> 'Utility'/.test(w), w);
// 4. DATE: ISSUED where it exists; INTAKECOMPLETEDATE only where ISSUED is null; kind follows
const issuedRow = FIX.features.find((x: any) => x.attributes.ISSUED && x.attributes.TYPE === "Business" && x.attributes.STATUS === "Under Inspection");
const undated = FIX.features.find((x: any) => x.attributes.ISSUED == null && x.attributes.STATUS === "Application" && x.attributes.TYPE !== "Utility");
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sIssued = sites.find((s) => s.file_date === day(issuedRow.attributes.ISSUED));
check("dated row keeps ISSUED and kind 'issued'", !!sIssued && sIssued.file_date_kind === "issued");
const sUndated = sites.find((s) => s.file_date === day(undated.attributes.INTAKECOMPLETEDATE) && s.file_date_kind === "filed");
check("undated row takes INTAKECOMPLETEDATE with kind 'filed'", !!sUndated);
check("a dated row never takes the intake date", FIX.features.filter((x: any) => x.attributes.ISSUED && x.attributes.INTAKECOMPLETEDATE && day(x.attributes.ISSUED) !== day(x.attributes.INTAKECOMPLETEDATE)).every((x: any) => { const s = sites.find((q) => String(q.record_url).includes(`/${x.attributes.FOLDERKEY}_did/`)); return !s || s.file_date === day(x.attributes.ISSUED); }));
check("recency window is one clause that admits dated and undated rows, 730 days", /ISSUED >= DATE '\d{4}-\d{2}-\d{2}' OR \(ISSUED IS NULL AND INTAKECOMPLETEDATE >= DATE/.test(w) && ENTRY.recency_days === 730);
// 5. RECORD LINK + case number
check("every record carries PORTLAND_MAPS_URL as its link", sites.every((s) => /^https:\/\/www\.portlandmaps\.com\/detail\/permit\/\d+_did\/$/.test(String(s.record_url))));
check("link carries the FOLDERKEY (case number)", sites.every((s) => String(s.record_url).includes(`/${String((s as any).case_number ?? "")}_did/`) || (s as any).case_number == null));
// 6. KNOWN MISS (accepted by the founder 2026-12-03): a permit the city cancelled can still read STATUS 'Final'
const cancelled = FIX.features.find((x: any) => x.attributes.FOLDERKEY === 2454923);
const sCancelled = cancelled && sites.find((s) => String(s.record_url).includes("2454923_did"));
check("known miss: 'Cancelled by …' with STATUS Final is still emitted as operating", !!sCancelled && /Final/.test(String(sCancelled.status_raw)));
// 7. PAGING: the connector walks offset pages past the 4,000 cap
{
  const feat = FIX.features[0];
  const total = 5123; const seen: string[] = [];
  const pf = (async (input: RequestInfo | URL) => {
    const u = new URL(String(input)); const off = Number(u.searchParams.get("resultOffset") || 0); const n = Number(u.searchParams.get("resultRecordCount") || 1000);
    seen.push(`${off}/${n}`);
    const k = Math.max(0, Math.min(n, total - off));
    const features = Array.from({ length: k }, (_, i) => ({ ...feat, attributes: { ...feat.attributes, OBJECTID: off + i + 1, FOLDERKEY: 9000000 + off + i, PORTLAND_MAPS_URL: `https://www.portlandmaps.com/detail/permit/${9000000 + off + i}_did/` } }));
    return new Response(JSON.stringify({ features, exceededTransferLimit: off + k < total }), { status: 200 });
  }) as typeof fetch;
  const e2 = { ...ENTRY, max_rows: 20000 } as ArcgisRegistryEntry;
  const res = await arcgisForZip("97205", MULT, [e2], { fetch: pf, zipCentroid: { lat: 45.5185, lng: -122.6936 } });
  check("paging reads all 5,123 mocked rows in 6 pages", res.reports[0].fetched === 5123 && seen.length === 6, `fetched=${res.reports[0].fetched} pages=${seen.join(",")}`);
}
if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
console.log("all passed");
