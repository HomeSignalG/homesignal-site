// Offline test of portland-commercial-demolition-permits against 53 REAL features captured 2026-12-04 from the City of Portland's
// BDS_Permit_Commercial_Demo/MapServer/15 (fixtures/portland-commercial/demo-sample.json). Mock fetch, NO network.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arcgisForZip, type ArcgisRegistryEntry } from "../supabase/functions/get-address-report/sources/arcgis.ts";
const root = process.cwd();
let failures = 0;
function check(name: string, cond: boolean, detail?: string) { if (cond) console.log(`  ✓ ${name}`); else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); } }
const registry = JSON.parse(readFileSync(join(root, "supabase/functions/get-address-report/jurisdiction-registry.json"), "utf8"));
const ENTRY = (registry.arcgis as ArcgisRegistryEntry[]).find((e) => e.registry_id === "portland-commercial-demolition-permits")!;
check("registry carries the entry", !!ENTRY);
const FIX = JSON.parse(readFileSync(join(root, "fixtures/portland-commercial/demo-sample.json"), "utf8"));
const MULT = [{ state: "OR", county: "Multnomah" }];
const calls: string[] = [];
const f = (async (input: RequestInfo | URL) => { calls.push(String(input)); return new Response(JSON.stringify(FIX), { status: 200 }); }) as typeof fetch;
const { sites, reports } = await arcgisForZip("97205", MULT, [ENTRY], { fetch: f, zipCentroid: { lat: 45.5185, lng: -122.6936 } });
const r = reports[0];
const row = (k: number) => sites.find((s) => String(s.record_url).includes(`/${k}_did/`));
const attrs = FIX.features.map((x: any) => x.attributes);

// STATUS MAP (exact)
const sb = ENTRY.status_to_bucket as Record<string, string[]>;
check("status map is exactly the approved one", JSON.stringify(sb) === JSON.stringify({ approved: ["Issued", "Approved to Issue", "Under Inspection"], operating: ["Final"], proposed: ["Application", "Under Review"], exclude: ["Expired"] }));
check("Expired is the only exclusion: emitted = fetched minus Expired", sites.length === attrs.filter((a: any) => a.STATUS !== "Expired").length, `emitted=${sites.length}`);
check("nothing unmapped, nothing blank", r.unmapped_statuses.length === 0 && r.blank_status === 0, JSON.stringify(r.unmapped_statuses));
check("Final -> operating", sites.filter((s) => s.status_raw === "Final").length > 0 && sites.filter((s) => s.status_raw === "Final").every((s) => s.type === "operating" || s.bucket === "operating"));
check("Issued / Under Inspection -> approved", sites.filter((s) => ["Issued", "Under Inspection"].includes(String(s.status_raw))).every((s) => s.type === "approved" || s.bucket === "approved"));
// TYPE MAP (exact)
check("type map is exactly the approved one", JSON.stringify(ENTRY.type_map) === JSON.stringify({ "Apartments/Condos (3 or more units)": "Residential", "Rowhouse (3 or more units)": "Residential", "Special Residential": "Residential", Business: "Commercial", Mercantile: "Commercial", "Hotel/Motel": "Commercial", "Factory/Industrial": "Industrial", Storage: "Industrial", Hazardous: "Industrial", Institutional: "Civic/Public", Educational: "Civic/Public", Assembly: "Development" }));
// UTILITY excluded at source
const w = new URL(calls[0]).searchParams.get("where") ?? "";
check("WHERE excludes Utility", /TYPE <> 'Utility'/.test(w), w);
// TITLE starts with Demolition on every emitted row
check("every title begins with 'Demolition'", sites.length > 0 && sites.every((s) => /^Demolition /.test(String((s as any).title))), String((sites[0] as any)?.title));
// FALLBACK WINDOW
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const undated = attrs.find((a: any) => a.ISSUED == null && a.STATUS !== "Expired");
const sU = undated && row(undated.FOLDERKEY);
check("undated row takes INTAKECOMPLETEDATE with kind 'filed'", !!sU && sU.file_date === day(undated.INTAKECOMPLETEDATE) && sU.file_date_kind === "filed");
const dated = attrs.find((a: any) => a.ISSUED && a.INTAKECOMPLETEDATE && day(a.ISSUED) !== day(a.INTAKECOMPLETEDATE) && a.STATUS !== "Expired");
const sD = dated && row(dated.FOLDERKEY);
check("dated row keeps ISSUED, kind 'issued'", !!sD && sD.file_date === day(dated.ISSUED) && sD.file_date_kind === "issued");
check("window is one 730-day clause admitting dated and undated rows", ENTRY.recency_days === 730 && /ISSUED >= DATE '\d{4}-\d{2}-\d{2}' OR \(ISSUED IS NULL AND INTAKECOMPLETEDATE >= DATE/.test(w));
check("every record carries its Portland Maps link", sites.every((s) => /^https:\/\/www\.portlandmaps\.com\/detail\/permit\/\d+_did\/$/.test(String(s.record_url))));
if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
console.log("all passed");
