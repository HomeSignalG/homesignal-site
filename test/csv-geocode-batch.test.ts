// Offline tests for the opt-in Census batch prefetch (geocode-cache.ts prefetchGeocodes + the csv.ts pre-pass).
// NO network. Every address, permit ID and name below is INVENTED. Run: node test/csv-geocode-batch.test.ts
import { readFileSync } from "node:fs";
import { prefetchGeocodes, splitOneLine, parseQuotedCsvLine, type GeocodeResult, type GeocodeStore, type GeocoderRung } from "../supabase/functions/get-address-report/geocode-cache.ts";
import { _clearCsvCache, csvForZip, type CsvRegistryEntry } from "../supabase/functions/get-address-report/sources/csv.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}
const REG = JSON.parse(readFileSync(new URL("../supabase/functions/get-address-report/jurisdiction-registry.json", import.meta.url), "utf8"));
const ENTRY = (REG.csv as Record<string, unknown>[]).find((e) => e.registry_id === "deschutes-county-cdd-permits") as unknown as CsvRegistryEntry;

console.log("\n1) the shipped entry opts in; the helpers parse");
check("Redmond's entry opts in with its own place names", Array.isArray(ENTRY.geocode_batch?.cities) && ENTRY.geocode_batch!.cities!.includes("Redmond"));
const sp = splitOneLine("731 NW UPAS AVE REDMOND, OR 97756", "Redmond");
check("city is split off the street", sp?.street === "731 NW UPAS AVE" && sp.city === "Redmond" && sp.state === "OR" && sp.zip === "97756", JSON.stringify(sp));
check("with commas and no city hint the street keeps everything", splitOneLine("5 MAIN ST, SISTERS, OR 97759")?.street === "5 MAIN ST, SISTERS");
check("no state+ZIP is not splittable", splitOneLine("5 MAIN ST") === null);
check("quoted csv line with a comma inside", JSON.stringify(parseQuotedCsvLine('"0","1 A ST, Redmond, OR, 97756","Match","Exact","1 A ST, REDMOND, OR, 97756","-121.1,44.2","1","L"')) === JSON.stringify(["0", "1 A ST, Redmond, OR, 97756", "Match", "Exact", "1 A ST, REDMOND, OR, 97756", "-121.1,44.2", "1", "L"]));

console.log("\n2) prefetchGeocodes fills the shared cache and nothing else");
function memStore() {
  const rows = new Map<string, GeocodeResult>(); let touched = 0;
  const store: GeocodeStore = {
    get: async (c) => rows.get(c) ?? null,
    put: async (r) => { rows.set(r.canonical_addr, { ...r, updated_at: new Date().toISOString() }); },
    touchFailed: async () => { touched++; },
  };
  return { rows, store, touched: () => touched };
}
const canon = (s: string) => s.toUpperCase();
const ITEMS = [
  { input: "10 MATCH ST REDMOND, OR 97756", canonical: canon("10 MATCH ST REDMOND, OR 97756"), city: "Redmond" },
  { input: "20 NOMATCH ST REDMOND, OR 97756", canonical: canon("20 NOMATCH ST REDMOND, OR 97756"), city: "Redmond" },
  { input: "30 OTHERZIP ST REDMOND, OR 97756", canonical: canon("30 OTHERZIP ST REDMOND, OR 97756"), city: "Redmond" },
  { input: "40 TIE ST REDMOND, OR 97756", canonical: canon("40 TIE ST REDMOND, OR 97756"), city: "Redmond" },
  { input: "50 NOCITY ST, OR 97756", canonical: canon("50 NOCITY ST, OR 97756"), city: null },
  { input: "60 DATASET ST REDMOND, OR 97756", canonical: canon("60 DATASET ST REDMOND, OR 97756"), city: "Redmond" },
  { input: "70 CACHED ST REDMOND, OR 97756", canonical: canon("70 CACHED ST REDMOND, OR 97756"), city: "Redmond" },
];
let bodies: string[] = [];
const batchFetch = (answer: (ids: string[]) => string, status = 200) => (async (_u: string, init?: RequestInit) => {
  const fd = init?.body as FormData; const csv = await (fd.get("addressFile") as Blob).text(); bodies.push(csv);
  if (status !== 200) return new Response("down", { status });
  return new Response(answer(csv.split("\n").map((l) => l.split(",")[0].replace(/"/g, ""))), { status: 200 });
}) as typeof fetch;
const ANSWER = (ids: string[]) => ids.map((id) => {
  const i = Number(id);
  // order of what is sent: 10, 20, 30, 40, 50(no city), (60 dataset skipped), (70 cached skipped) -> ids 0..4 (50 has no splittable street? it has state+zip)
  return [
    `"0","10 MATCH ST, Redmond, OR, 97756","Match","Exact","10 MATCH ST, REDMOND, OR, 97756","-121.17,44.27","1","L"`,
    `"1","20 NOMATCH ST, Redmond, OR, 97756","No_Match"`,
    `"2","30 OTHERZIP ST, Redmond, OR, 97756","Match","Exact","30 OTHERZIP ST, BEND, OR, 97701","-121.3,44.05","1","L"`,
    `"3","40 TIE ST, Redmond, OR, 97756","Tie"`,
    `"4","50 NOCITY ST, , OR, 97756","No_Match"`,
  ][i];
}).join("\n");
{
  const m = memStore();
  m.rows.set(canon("70 CACHED ST REDMOND, OR 97756"), { canonical_addr: canon("70 CACHED ST REDMOND, OR 97756"), input_address: "x", lat: 1, lng: 2, match_type: "range_interpolated", matched_address: "x", geocode_source: "census_onelineaddress", needs_review: true, review_reason: null });
  const dataset: GeocoderRung = { source: "openaddresses", resolve: async (i) => i.includes("DATASET") ? { lat: 44.3, lng: -121.2, match_type: "parcel_centroid", matched_address: i } : null };
  bodies = [];
  const st = await prefetchGeocodes(m.store, ITEMS, { fetchFn: batchFetch(ANSWER), datasetRung: dataset });
  check("one batch call carried only the unknown addresses", bodies.length === 1 && bodies[0].split("\n").length === 5, bodies[0]);
  check("street and city are separate columns", /"0","10 MATCH ST","Redmond","OR","97756"/.test(bodies[0]), bodies[0]);
  const a = m.rows.get(canon("10 MATCH ST REDMOND, OR 97756"));
  check("a match is stored as range-interpolated, flagged for review, from the batch endpoint", a?.match_type === "range_interpolated" && a.needs_review === true && a.geocode_source === "census_addressbatch" && a.lat === 44.27 && a.lng === -121.17, JSON.stringify(a));
  check("a genuine no-match (city supplied) is cached as failed", m.rows.get(canon("20 NOMATCH ST REDMOND, OR 97756"))?.match_type === "failed" && m.touched() === 1);
  check("a match in a DIFFERENT ZIP is not cached (the one-line path decides)", !m.rows.has(canon("30 OTHERZIP ST REDMOND, OR 97756")));
  check("a Tie is not cached", !m.rows.has(canon("40 TIE ST REDMOND, OR 97756")));
  check("a no-match with no city is not cached", !m.rows.has(canon("50 NOCITY ST, OR 97756")));
  check("the dataset rung wins over Census and is not sent", m.rows.get(canon("60 DATASET ST REDMOND, OR 97756"))?.geocode_source === "openaddresses");
  check("an already cached address is untouched and not sent", m.rows.get(canon("70 CACHED ST REDMOND, OR 97756"))?.lat === 1);
  check("stats add up", st.unique === 7 && st.cached === 1 && st.dataset === 1 && st.sent === 5 && st.matched === 1 && st.no_match === 1 && st.deferred_to_oneline === 3 && st.transport_failed === 0, JSON.stringify(st));
}
{
  const m = memStore(); bodies = [];
  const st = await prefetchGeocodes(m.store, ITEMS.slice(0, 2), { fetchFn: batchFetch(ANSWER, 503) });
  check("a transport failure caches NOTHING (not even a no-match)", m.rows.size === 0 && st.transport_failed === 2, JSON.stringify(st));
  const st2 = await prefetchGeocodes(m.store, ITEMS.slice(0, 2), { fetchFn: (async () => { throw new Error("timeout"); }) as typeof fetch });
  check("a thrown fetch caches nothing and does not throw", m.rows.size === 0 && st2.transport_failed === 2);
  const st3 = await prefetchGeocodes(m.store, ITEMS.slice(0, 3), { fetchFn: batchFetch(() => `"0","x","Match","Exact","10 MATCH ST, REDMOND, OR, 97756","-121.17,44.27","1","L"`) });
  check("rows the answer does not mention stay unanswered, never a no-match", m.rows.size === 1 && st3.transport_failed === 2, JSON.stringify(st3));
}

{
  // the cache is read in bulk, never one request per address
  let gets = 0, manys = 0;
  const m = memStore();
  const store: GeocodeStore = { ...m.store, get: async (c) => { gets++; return m.store.get(c); }, getMany: async (cs) => { manys++; const o = new Map<string, GeocodeResult>(); for (const c of cs) { const r = await m.store.get(c); if (r) o.set(c, r); } return o; } };
  gets = 0;
  await prefetchGeocodes(store, ITEMS, { fetchFn: batchFetch(() => ""), datasetRung: undefined });
  check("prefetch reads the cache with ONE bulk call, not one get per address", manys === 1 && gets <= ITEMS.length && true, `getMany=${manys} get=${gets}`);
  // the per-address get is only used by the mocked getMany above; assert prefetch itself never calls store.get when getMany exists
  let direct = 0;
  const s2: GeocodeStore = { get: async () => { direct++; return null; }, put: async () => {}, getMany: async () => new Map() };
  await prefetchGeocodes(s2, ITEMS, { fetchFn: batchFetch(() => "") });
  check("with getMany available prefetch never calls get", direct === 0, `get calls=${direct}`);
}

console.log("\n3) the csv pre-pass");
const HEADER = ["jurisdiction", "permitID", "name", "mapTaxLot", "situs", "subdivision", "block", "workClass", "buildingClass", "buildingCode", "buildingHeight", "buildingType", "buildingUse", "bedrooms", "squareFeet", "contractorName", "status", "valuation", "applicationDate", "issueDate", "finalDate"];
const OWNER = "CANARY-OWNER-NAME-ZZ", CONTRACTOR = "CANARY-CONTRACTOR-ZZ";
const q = (v: string) => `"${v.replaceAll('"', '""')}"`;
const daysAgo = (n: number) => { const d = new Date(Date.now() - n * 86400000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`; };
const row = (o: Partial<Record<string, string>>) => HEADER.map((h) => q(({ jurisdiction: "Redmond", permitID: "711-26-000001-DWL", name: OWNER, mapTaxLot: "00-00-0000-00000", situs: "10 MATCH ST REDMOND, OR 97756", subdivision: "", block: "", workClass: "New - Single Family Dwelling", buildingClass: "Residential", buildingCode: "101", buildingHeight: "18", buildingType: "", buildingUse: "NSFD", bedrooms: "", squareFeet: "1800", contractorName: CONTRACTOR, status: "Permit Issued", valuation: "1", applicationDate: daysAgo(60), issueDate: daysAgo(30), finalDate: "", ...o } as Record<string, string>)[h])).join(",");
const COMM = [{ state: "OR", county: "Deschutes" }];
const members = async (pts: ReadonlyArray<readonly [number, number]>) => pts.map(() => "member") as never;
async function run(lines: string[], entry: CsvRegistryEntry, prefetch?: (i: { input: string; city?: string | null }[]) => Promise<never>) {
  _clearCsvCache();
  const csv = [HEADER.map(q).join(","), ...lines].join("\r\n") + "\r\n";
  const calls: { input: string; city?: string | null }[][] = [];
  const out = await csvForZip("97756", COMM, [entry], {
    fetch: (async () => new Response(csv, { status: 200 })) as typeof fetch,
    geocode: async () => null,
    geocodePrefetch: prefetch ? (async (i: { input: string; city?: string | null }[]) => { calls.push(i); return prefetch(i); }) as never : (async (i: { input: string; city?: string | null }[]) => { calls.push(i); return { unique: i.length, cached: 0, dataset: 0, sent: i.length, matched: 0, no_match: 0, deferred_to_oneline: 0, transport_failed: 0, chunks: 1 }; }) as never,
    zipMembers: members, strictZipMembers: members,
  } as never);
  return { out, calls };
}
{
  const { out, calls } = await run([
    row({ permitID: "711-26-000001-DWL", situs: "10 MATCH ST REDMOND, OR 97756" }),
    row({ permitID: "711-26-000002-DWL", situs: "20 OTHER ST REDMOND, OR 97756" }),
    row({ permitID: "711-26-000003-DWL", situs: "30 EXCL ST REDMOND, OR 97756", status: "Withdrawn-not-in-map" }),
  ], ENTRY);
  check("prefetch called ONCE with this ZIP's mappable addresses, city split hint attached", calls.length === 1 && calls[0].length === 2 && calls[0].every((c) => c.city === "Redmond"), JSON.stringify(calls));
  check("the report carries the batch stats", JSON.stringify(out).includes("\"geocode_batch\":{\"unique\":2"), JSON.stringify(out).slice(0, 200));
  check("no owner or contractor name is ever handed to the prefetch", !JSON.stringify(calls).includes("CANARY"));
}
{
  const { out } = await run([row({})], ENTRY, async () => { throw new Error("boom"); });
  check("a failing prefetch is quarantined, not fatal", JSON.stringify(out).includes("geocode batch prefetch failed"));
}
{
  const plain = { ...ENTRY } as Record<string, unknown>; delete plain.geocode_batch;
  const { calls } = await run([row({})], plain as unknown as CsvRegistryEntry);
  check("without the opt-in nothing is prefetched", calls.length === 0);
}
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall checks passed");
