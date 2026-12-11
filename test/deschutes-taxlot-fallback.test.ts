// Offline tests for the tax-lot fallback (csv-taxlot.ts + the csv.ts branch) on the shipped Deschutes entry.
// NO network. Every parcel, lot key, address and permit ID below is INVENTED; the canary strings prove no
// owner or contractor name is stored. Run: node test/deschutes-taxlot-fallback.test.ts
import { readFileSync } from "node:fs";
import { _clearCsvCache, csvForZip, type CsvRegistryEntry } from "../supabase/functions/get-address-report/sources/csv.ts";
import { validLotKey, loadParcelPins } from "../supabase/functions/get-address-report/sources/csv-taxlot.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}
const REG = JSON.parse(readFileSync(new URL("../supabase/functions/get-address-report/jurisdiction-registry.json", import.meta.url), "utf8"));
const ENTRY = (REG.csv as Record<string, unknown>[]).find((e) => e.registry_id === "deschutes-county-cdd-permits") as unknown as CsvRegistryEntry;
const CFG = ENTRY.taxlot_fallback!;

console.log("\n1) the shipped entry");
check("entry carries the fallback against the county's own Taxlots layer", !!CFG && /^https:\/\/services1\.arcgis\.com\/znO8Hz1SuVVohYhZ\//.test(CFG.url) && CFG.key_field === "TAXLOT" && CFG.column === "mapTaxLot");
check("a real lot key is valid", validLotKey("141223C001400", CFG) === "141223C001400" && validLotKey("1409000002100", CFG) === "1409000002100");
check("placeholders are not lots", validLotKey("00-00-0000-00000", CFG) === null && validLotKey("0000000000001", CFG) === null && validLotKey("", CFG) === null && validLotKey("14122", CFG) === null);

// ── invented export ──
const HEADER = ["jurisdiction", "permitID", "name", "mapTaxLot", "situs", "subdivision", "block", "workClass", "buildingClass", "buildingCode", "buildingHeight", "buildingType", "buildingUse", "bedrooms", "squareFeet", "contractorName", "status", "valuation", "applicationDate", "issueDate", "finalDate"];
const OWNER = "CANARY-OWNER-NAME-ZZ", CONTRACTOR = "CANARY-CONTRACTOR-ZZ";
const q = (v: string) => `"${v.replaceAll('"', '""')}"`;
const daysAgo = (n: number) => { const d = new Date(Date.now() - n * 86400000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`; };
function row(o: Partial<Record<string, string>>): string {
  const base: Record<string, string> = {
    jurisdiction: "Deschutes County", permitID: "247-26-000001-DWL", name: OWNER, mapTaxLot: "141223C001400",
    situs: "100 NOMATCH WAY SISTERS, OR 97759", subdivision: "", block: "", workClass: "New - Single Family Dwelling",
    buildingClass: "Residential", buildingCode: "101", buildingHeight: "18", buildingType: "", buildingUse: "NSFD",
    bedrooms: "", squareFeet: "1800", contractorName: CONTRACTOR, status: "Permit Issued", valuation: "100000.00",
    applicationDate: daysAgo(60), issueDate: daysAgo(30), finalDate: "",
  };
  return HEADER.map((h) => q({ ...base, ...o }[h] as string)).join(",");
}
// invented parcels, [lng, lat] rings. A is a square; C is a "C" shape whose centroid lies OUTSIDE its own polygon.
const SQUARE = [[-121.55, 44.29], [-121.55, 44.2905], [-121.5495, 44.2905], [-121.5495, 44.29], [-121.55, 44.29]];
const C_SHAPE = [[-121.56, 44.30], [-121.56, 44.302], [-121.5575, 44.302], [-121.5575, 44.3015], [-121.5595, 44.3015], [-121.5595, 44.3005], [-121.5575, 44.3005], [-121.5575, 44.30], [-121.56, 44.30]];
const FAR = [[-121.50, 44.95], [-121.50, 44.9505], [-121.4995, 44.9505], [-121.4995, 44.95], [-121.50, 44.95]]; // lat > 44.8: the membership stub says outside
const PARCELS: Record<string, number[][][][]> = {
  "141223C001400": [[SQUARE]], "141223C001500": [[C_SHAPE]], "141223C001600": [[SQUARE], [SQUARE]], "141223C001700": [[FAR]],
};
const members = async (pts: ReadonlyArray<readonly [number, number]>) => pts.map(([lat]) => (lat > 44.8 ? "outside" : "member")) as never;
const COMM = [{ state: "OR", county: "Deschutes" }];
let parcelPosts = 0, lastWhere = "", geocodeInputs: string[] = [];
const mkFetch = (csv: string, layer: "ok" | "down") => (async (url: string, init?: RequestInit) => {
  if (String(url).includes("/Taxlots/")) {
    parcelPosts++;
    if (layer === "down") return new Response("unavailable", { status: 503 });
    const where = new URLSearchParams(String(init?.body ?? "")).get("where") ?? ""; lastWhere = where;
    const keys = [...where.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const features = keys.flatMap((k) => (PARCELS[k] ?? []).map((rings) => ({ attributes: { TAXLOT: k }, geometry: { rings } })));
    return new Response(JSON.stringify({ features }), { status: 200 });
  }
  return new Response(csv, { status: 200 });
}) as typeof fetch;
const run = async (lines: string[], layer: "ok" | "down" = "ok", over: Record<string, unknown> = {}) => {
  _clearCsvCache(); parcelPosts = 0; geocodeInputs = [];
  const csv = [HEADER.map(q).join(","), ...lines].join("\r\n") + "\r\n";
  return csvForZip("97759", COMM, [ENTRY], {
    fetch: mkFetch(csv, layer),
    geocode: async (input: string) => { geocodeInputs.push(input); return input.startsWith("200 MATCHED") ? { lat: 44.2902, lng: -121.5498, matched_address: "200 MATCHED RD, SISTERS, OR, 97759", match_type: "range_interpolated" } : null; },
    zipMembers: members, ...over,
  } as never);
};
function inRings(lat: number, lng: number, rings: number[][][]) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

console.log("\n2) an unmatched address is pinned from its OWN parcel");
{
  const out = await run([
    row({ permitID: "247-26-000101-DWL", mapTaxLot: "141223C001400" }),
    row({ permitID: "247-26-000102-DWL", mapTaxLot: "141223C001500", situs: "101 NOMATCH WAY SISTERS, OR 97759" }),
  ]);
  const r = out.reports[0] as any;
  check("both permits emitted", out.sites.length === 2, JSON.stringify([out.sites.length, r.taxlot, r.quarantined]));
  const a = out.sites.find((s: any) => String(s.source_id).endsWith("247-26-000101-DWL")) as any;
  const c = out.sites.find((s: any) => String(s.source_id).endsWith("247-26-000102-DWL")) as any;
  check("the point is labelled a parcel interior point, approximate", a?.location_basis === "parcel_interior_point" && a?.location_approx === true && a?.scope === "point");
  check("the point lies INSIDE its own parcel (square)", inRings(a.lat, a.lng, [SQUARE]));
  check("the point lies INSIDE its own parcel even when the parcel's centroid is outside it (C shape)", inRings(c.lat, c.lng, [C_SHAPE]));
  check("one parcel request served every lot of the run", parcelPosts === 1 && lastWhere.includes("141223C001400") && lastWhere.includes("141223C001500"), lastWhere);
  check("resolved count recorded", r.taxlot?.resolved === 2);
  check("the lot key is never sent to the address geocoder", geocodeInputs.every((i) => !/141223C/.test(i)));
}

console.log("\n3) a matched address never touches the parcel layer");
{
  const out = await run([row({ permitID: "247-26-000103-DWL", situs: "200 MATCHED RD SISTERS, OR 97759" })]);
  check("emitted from the address geocode, no parcel request", out.sites.length === 1 && parcelPosts === 0 && (out.sites[0] as any).location_basis === undefined);
}

console.log("\n4) everything else is UNRESOLVED, never a guess");
{
  const out = await run([
    row({ permitID: "247-26-000111-DWL", mapTaxLot: "00-00-0000-00000" }),     // placeholder
    row({ permitID: "247-26-000112-DWL", mapTaxLot: "0000000000001" }),        // placeholder
    row({ permitID: "247-26-000113-DWL", mapTaxLot: "141223C009999" }),        // no such parcel
    row({ permitID: "247-26-000114-DWL", mapTaxLot: "141223C001600" }),        // two parcels for one key
    row({ permitID: "247-26-000115-DWL", mapTaxLot: "141223C001700" }),        // parcel outside this ZIP's polygon
  ]);
  const t = (out.reports[0] as any).taxlot;
  check("none of the five is emitted", out.sites.length === 0, JSON.stringify(out.sites.length));
  check("each reason is counted on its own", t.invalid_key === 2 && t.no_parcel === 1 && t.not_unique === 1 && t.zip_disagreement === 1, JSON.stringify(t));
  check("an unresolved lot is not recorded as a rejection of the permit by the polygon rule", (out.reports[0] as any).rejected.zip_disagreement === 0);
}

console.log("\n5) the parcel layer failing never breaks the run or stores anything");
{
  const out = await run([row({ permitID: "247-26-000121-DWL" })], "down");
  const t = (out.reports[0] as any).taxlot;
  check("layer 503 => unresolved, run completes", out.sites.length === 0 && t.layer_unavailable === 1, JSON.stringify(t));
}
{
  const out = await run([row({ permitID: "247-26-000122-DWL" })], "ok", { zipMembers: null, strictZipMembers: null });
  check("membership that cannot be known fails closed", out.sites.length === 0 && (out.reports[0] as any).taxlot.zip_not_measured === 1);
}

console.log("\n5b) the parcel lookup does not eat the geocode budget");
{
  _clearCsvCache(); parcelPosts = 0;
  const lines = [1, 2, 3].map((n) => row({ permitID: `247-26-00020${n}-DWL`, situs: `${n}0${n} NOMATCH WAY SISTERS, OR 97759`, mapTaxLot: "141223C001400" }));
  const csv = [HEADER.map(q).join(","), ...lines].join("\r\n") + "\r\n";
  const slowLayer = (async (url: string, init?: RequestInit) => {
    if (String(url).includes("/Taxlots/")) { await new Promise((r) => setTimeout(r, 200)); return new Response(JSON.stringify({ features: [{ attributes: { TAXLOT: "141223C001400" }, geometry: { rings: [SQUARE] } }] }), { status: 200 }); }
    return new Response(csv, { status: 200 });
  }) as typeof fetch;
  const out = await csvForZip("97759", COMM, [{ ...(ENTRY as any), geocode_budget_ms: 100 }], { fetch: slowLayer, geocode: async () => null, zipMembers: members } as never);
  const r = out.reports[0] as any;
  check("a 200 ms parcel lookup under a 100 ms budget defers nothing", (r.deferred_geocode ?? 0) === 0 && out.sites.length === 3, JSON.stringify([r.deferred_geocode, out.sites.length]));
}

console.log("\n6) parcel loader on its own");
{
  const calls: string[] = [];
  const f = (async (_u: string, init?: RequestInit) => { calls.push(String(init?.body)); return new Response(JSON.stringify({ features: [] }), { status: 200 }); }) as typeof fetch;
  const keys = Array.from({ length: 130 }, (_, i) => `14122${String(i).padStart(1, "0")}C00${String(1000 + i).slice(-4)}`.slice(0, 13).padEnd(13, "0"));
  const m = await loadParcelPins(f as never, CFG, keys);
  check("keys are looked up in bounded batches", calls.length === Math.ceil(new Set(keys).size / 60), String(calls.length));
  check("an empty answer is no_parcel for every key", [...m.values()].every((v: any) => v.reason === "no_parcel"));
}

console.log("\n7) privacy");
{
  const out = await run([row({ permitID: "247-26-000131-DWL" })]);
  const dump = JSON.stringify(out);
  check("canary owner and contractor names absent from sites and reports", !dump.includes(OWNER) && !dump.includes(CONTRACTOR));
}

if (failures) { console.error(`\n${failures} check(s) FAILED`); process.exit(1); }
console.log("\nAll tax-lot fallback checks passed.");
