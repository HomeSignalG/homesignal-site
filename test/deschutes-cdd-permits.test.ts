// Offline tests for the Deschutes County CDD permit export (registry entry
// `deschutes-county-cdd-permits`) and the opt-in csv.ts options it uses. NO network.
// Every row below is INVENTED: permit IDs, addresses and the two canary strings. No real owner or
// contractor name appears in this file, in the fixture, or in any log (the repo is public).
// Run: node scripts/run-unit-tests.mjs   (or: node test/deschutes-cdd-permits.test.ts)
import { readFileSync } from "node:fs";
import {
  _clearCsvCache, csvForZip, type CsvRegistryEntry,
} from "../supabase/functions/get-address-report/sources/csv.ts";
import {
  expandUrlDateTokens, reassembleRecords, splitMalformed, situsZip, dedupeByKey,
} from "../supabase/functions/get-address-report/sources/csv-reassemble.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}

// ── the SHIPPED registry entry ────────────────────────────────────────────────────────────────
const REG = JSON.parse(readFileSync(new URL("../supabase/functions/get-address-report/jurisdiction-registry.json", import.meta.url), "utf8"));
const ENTRIES = REG.csv as Record<string, unknown>[];
const ENTRY = ENTRIES.find((e) => e.registry_id === "deschutes-county-cdd-permits") as unknown as CsvRegistryEntry;

console.log("1) registry entry shape");
check("entry exists in jurisdiction-registry.json", !!ENTRY);
check("csv platform, Deschutes OR coverage", ENTRY.platform === "csv" && ENTRY.coverage?.[0]?.state === "OR" && ENTRY.coverage?.[0]?.county === "Deschutes");
check("zip_allowlist is exactly the six ZIPs without a permit feed",
  JSON.stringify([...(ENTRY.zip_allowlist ?? [])].sort()) === JSON.stringify(["97707", "97712", "97739", "97756", "97759", "97760"]));
check("Bend ZIPs are NOT allowlisted (separate step)", !["97701", "97702", "97703", "97709"].some((z) => ENTRY.zip_allowlist?.includes(z)));
check("polygon rule + address ZIP + dedupe + reassembly are on",
  ENTRY.require_point_in_zip === true && ENTRY.zip_from_address === true && ENTRY.dedupe_column === "permitID" && !!ENTRY.record_start_pattern);
check("rolling window uses date tokens", /startDate=\{today-\d+d\}&endDate=\{today\+\d+d\}/.test(ENTRY.url));
const mapped = JSON.stringify(ENTRY.column_map);
check("PRIVACY: column_map never references owner/contractor/lot/valuation/description columns",
  !/name"|contractorName|mapTaxLot|subdivision|valuation|squareFeet|buildingUse/i.test(mapped.replace(/"jurisdiction"/g, "")),
  mapped);
check("PRIVACY: no mapped column is literally `name`", !JSON.stringify(Object.values(ENTRY.column_map).flat()).includes('"name"'));
const buckets = Object.values(ENTRY.status_to_bucket).flat() as string[];
check("a status appears in exactly one bucket", new Set(buckets).size === buckets.length);
check("record link is dataset-precision (the export has no per-permit URL)", ENTRY.record_url_precision === "dataset" && /^https:\/\/webapps\.deschutes\.org\//.test(ENTRY.dataset_url));

// ── invented export ───────────────────────────────────────────────────────────────────────────
const HEADER = ["jurisdiction", "permitID", "name", "mapTaxLot", "situs", "subdivision", "block", "workClass", "buildingClass",
  "buildingCode", "buildingHeight", "buildingType", "buildingUse", "bedrooms", "squareFeet", "contractorName", "status",
  "valuation", "applicationDate", "issueDate", "finalDate"];
const OWNER = "CANARY-OWNER-NAME-ZZ";
const CONTRACTOR = "CANARY-CONTRACTOR-ZZ";
const q = (v: string) => `"${v.replaceAll('"', '""')}"`;
const daysAgo = (n: number) => { const d = new Date(Date.now() - n * 86400000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`; };
function row(o: Partial<Record<string, string>>): string {
  const base: Record<string, string> = {
    jurisdiction: "Deschutes County", permitID: "247-26-000001-DWL", name: OWNER, mapTaxLot: "141223C001400",
    situs: "100 TEST WAY REDMOND, OR 97756", subdivision: "", block: "", workClass: "New - Single Family Dwelling",
    buildingClass: "Residential", buildingCode: "101", buildingHeight: "18", buildingType: "", buildingUse: "NSFD",
    bedrooms: "", squareFeet: "1800", contractorName: CONTRACTOR, status: "Permit Issued", valuation: "100000.00",
    applicationDate: daysAgo(60), issueDate: daysAgo(30), finalDate: "",
  };
  const r = { ...base, ...o };
  return HEADER.map((h) => q(r[h])).join(",");
}
const LINES = [
  HEADER.map(q).join(","),
  row({ permitID: "711-26-000010-DWL", jurisdiction: "Redmond", situs: "100 TEST WAY REDMOND, OR 97756", status: "Finaled" }),
  row({ permitID: "711-26-000011-STR", jurisdiction: "Redmond", situs: "200 TEST WAY REDMOND, OR 97756", workClass: "New - Commercial", buildingClass: "Commercial" }),
  row({ permitID: "247-26-000012-DWL", situs: "300 TEST RD SISTERS, OR 97759", status: "Permit Issued/Under Insp" }),
  // a raw newline inside a free-text field: the continuation line must rejoin its record
  row({ permitID: "247-26-000013-STR", situs: "400 TEST RD SISTERS, OR 97759", buildingUse: "PART ONE\nPART TWO" }),
  // unescaped quote mid-field: the record parses to more than one row -> rejected as malformed, never repaired
  `"Deschutes County","247-26-000014-STR","${OWNER}","1","500 TEST RD SISTERS, OR 97759","","","Other - Other","Residential","434","0","","Install "synthetic" roofing","","","${CONTRACTOR}","Permit Issued","10","${daysAgo(5)}","${daysAgo(2)}",""`,
  row({ permitID: "247-26-000015-STR", situs: "600 TEST RD SISTERS, OR 97759" }),
  row({ permitID: "247-26-000015-STR", situs: "600 TEST RD SISTERS, OR 97759", mapTaxLot: "141223C009999" }),   // duplicate permit ID
  row({ permitID: "711-26-000016-STR", jurisdiction: "Redmond", situs: "700 TEST WAY REDMOND, OR " }),            // no ZIP
  row({ permitID: "247-26-000017-STR", situs: "800 TEST LN BEND, OR 97702" }),                                    // Bend ZIP, not allowlisted
  row({ permitID: "247-26-000018-STR", situs: "900 TEST LN TERREBONNE, OR 97760", status: "Expired" }),            // excluded status
  row({ permitID: "247-26-000019-STR", situs: "910 TEST LN TERREBONNE, OR 97760", status: "Insp Process Complete" }), // unmapped -> surfaced
  row({ permitID: "247-26-000020-STR", situs: "920 TEST LN TERREBONNE, OR 97760", issueDate: daysAgo(900) }),       // outside recency
  row({ permitID: "247-26-000021-STR", situs: "930 TEST LN TERREBONNE, OR 97760" }),                              // geocoder: no match
  row({ permitID: "247-26-000022-STR", situs: "940 TEST LN TERREBONNE, OR 97760" }),                              // geocoder: matched ZIP differs
  row({ permitID: "247-26-000023-STR", situs: "950 TEST LN TERREBONNE, OR 97760" }),                              // point outside the ZIP polygon
  row({ permitID: "247-26-000024-STR", situs: "960 TEST LN TERREBONNE, OR 97760", applicationDate: daysAgo(1), issueDate: daysAgo(40) }), // application after issue: kept as stated, never repaired
];
const TEXT = LINES.join("\r\n") + "\r\n";

const GEO: Record<string, { lat: number; lng: number; matched_address: string }> = {
  "100 TEST WAY REDMOND, OR 97756": { lat: 44.27, lng: -121.17, matched_address: "100 TEST WAY, REDMOND, OR, 97756" },
  "200 TEST WAY REDMOND, OR 97756": { lat: 44.271, lng: -121.171, matched_address: "200 TEST WAY, REDMOND, OR, 97756" },
  "300 TEST RD SISTERS, OR 97759": { lat: 44.29, lng: -121.55, matched_address: "300 TEST RD, SISTERS, OR, 97759" },
  "400 TEST RD SISTERS, OR 97759": { lat: 44.291, lng: -121.551, matched_address: "400 TEST RD, SISTERS, OR, 97759" },
  "600 TEST RD SISTERS, OR 97759": { lat: 44.292, lng: -121.552, matched_address: "600 TEST RD, SISTERS, OR, 97759" },
  "910 TEST LN TERREBONNE, OR 97760": { lat: 44.37, lng: -121.18, matched_address: "910 TEST LN, TERREBONNE, OR, 97760" },
  "940 TEST LN TERREBONNE, OR 97760": { lat: 44.37, lng: -121.18, matched_address: "940 TEST LN, REDMOND, OR, 97756" },
  "950 TEST LN TERREBONNE, OR 97760": { lat: 44.9, lng: -121.18, matched_address: "950 TEST LN, TERREBONNE, OR, 97760" },
  "970 TEST LN TERREBONNE, OR 97760": { lat: 44.373, lng: -121.182, matched_address: "970 TEST LN, TERREBONNE, OR, 97760" },
  "960 TEST LN TERREBONNE, OR 97760": { lat: 44.372, lng: -121.181, matched_address: "960 TEST LN, TERREBONNE, OR, 97760" },
};
const COMM = [{ state: "OR", county: "Deschutes" }];
const members = async (pts: ReadonlyArray<readonly [number, number]>) => pts.map(([lat]) => (lat > 44.8 ? "outside" : "member")) as never;
const depsFor = (over: Record<string, unknown> = {}) => ({
  fetch: (async () => new Response(TEXT, { status: 200 })) as typeof fetch,
  geocode: async (input: string) => GEO[input] ?? null,
  zipMembers: members,
  ...over,
});
const run = async (zip: string, over: Record<string, unknown> = {}) => {
  _clearCsvCache();
  return csvForZip(zip, COMM, [ENTRY], depsFor(over) as never);
};

console.log("\n2) helpers");
check("date tokens expand to M/D/YYYY", expandUrlDateTokens("x?a={today-400d}&b={today+3650d}", new Date("2026-12-11T12:00:00Z")) === "x?a=11/6/2025&b=12/8/2036");
check("an unknown token is left untouched", expandUrlDateTokens("x?a={today*2}") === "x?a={today*2}");
const re = reassembleRecords('"h"\r\n"A","111-22-3"\r\ncont\r\n"A","111-22-4"\r\n', /^"[^"]+","\d{3}-\d{2}-/);
check("a continuation line rejoins its record", re.records.length === 2 && re.records[0].includes("cont") && re.orphanLines === 0);
check("situsZip reads the trailing ZIP only", situsZip("97701 NW EXAMPLE ST BEND, OR 97703") === "97703" && situsZip("1 X ST REDMOND, OR ") === null);
check("splitMalformed keeps only the id of a bad row", JSON.stringify(splitMalformed([["a", "b"], ["c"]], 2, 0).malformed) === '[{"id":"c","fields":1}]');
check("dedupeByKey keeps the first", JSON.stringify(dedupeByKey(["a", "b", "a"], (x) => x)) === '{"kept":["a","b"],"duplicates":["a"]}');

console.log("\n3) Redmond 97756 — accepted, rejected, counted");
{
  const out = await run("97756");
  const r = out.reports[0];
  const ids = out.sites.map((s) => String(s.source_id).split(":").pop()).sort();
  check("two Redmond permits emitted", JSON.stringify(ids) === JSON.stringify(["711-26-000010-DWL", "711-26-000011-STR"]), JSON.stringify(ids));
  check("file stats: malformed rejected and counted, id only", r.file_stats?.malformed === 1 && r.file_stats.malformed_ids[0] === "247-26-000014-STR", JSON.stringify(r.file_stats));
  check("duplicate permit ID flagged, first kept", JSON.stringify(r.file_stats?.duplicate_ids) === '["247-26-000015-STR"]');
  check("row with no ZIP rejected and counted", r.file_stats?.rejected_no_zip === 1);
  check("every emitted record carries the dataset link + permit id", out.sites.every((s) => /^https:\/\/webapps\.deschutes\.org\//.test(String(s.record_url ?? s.url)) && !!s.case_number));
  check("a point inside the ZIP is a pinned address-precision point", out.sites.every((s) => s.scope === "point" && s.geo_precision === "address" && typeof s.lat === "number"));
}

console.log("\n4) Terrebonne 97760 — every reject path is counted, nothing is demoted or guessed");
{
  const out = await run("97760");
  const r = out.reports[0];
  const ids = out.sites.map((s) => String(s.source_id).split(":").pop()).sort();
  check("only the clean record (and the unrepaired application-after-issue record) is emitted",
    JSON.stringify(ids) === JSON.stringify(["247-26-000024-STR"]), JSON.stringify(ids));
  check("geocode no-match rejected", r.rejected?.geocode_failed === 1, JSON.stringify(r.rejected));
  check("geocoder matched ZIP != filed ZIP rejected as a disagreement, point outside the polygon rejected too", r.rejected?.zip_disagreement === 2, JSON.stringify(r.rejected));
  check("status Expired excluded and surfaced", r.excluded_by_status.some((e) => e.status === "Expired"));
  check("an unmapped status is surfaced, never emitted", r.unmapped_statuses.some((u) => u.status === "Insp Process Complete"));
  check("a record older than recency_days is dropped", !out.sites.some((s) => String(s.source_id).endsWith("000020-STR")));
  check("no rejected record became an area item", out.sites.every((s) => s.scope === "point"));
  check("dates are never repaired (application after issue is kept as filed)", out.sites.length === 1);
  check("rejected samples are capped", r.quarantined.length <= 25);
}

console.log("\n5) polygon membership that cannot be known fails closed");
{
  const out = await run("97759", { zipMembers: null });
  const r = out.reports[0];
  check("no membership function => nothing emitted, counted as not measured", out.sites.length === 0 && (r.rejected?.zip_not_measured ?? 0) >= 2, JSON.stringify(r.rejected));
  const out2 = await run("97759", { zipMembers: async () => { throw new Error("rpc down"); } });
  check("membership RPC error => rejected, not assumed", out2.sites.length === 0 && (out2.reports[0].rejected?.zip_not_measured ?? 0) >= 2);
  // The engine passes polygon membership as strictZipMembers (independent of the scope-bounds policy).
  const out3 = await run("97759", { zipMembers: null, strictZipMembers: members });
  check("strictZipMembers alone is enough (scope policy off)", out3.sites.length > 0, JSON.stringify(out3.reports[0].rejected));
}

console.log("\n5b) geocode time budget defers rows, never rejects them");
{
  check("shipped entry carries a geocode budget", typeof (ENTRY as any).geocode_budget_ms === "number" && (ENTRY as any).geocode_budget_ms > 0);
  _clearCsvCache();
  const slow = async (input: string) => { await new Promise((r) => setTimeout(r, 30)); return GEO[input] ?? null; };
  const out = await csvForZip("97759", COMM, [{ ...(ENTRY as any), geocode_budget_ms: 10 }], depsFor({ geocode: slow }) as never);
  const r = out.reports[0];
  check("rows past the budget are deferred, not rejected", (r.deferred_geocode ?? 0) >= 1 && (r.rejected?.geocode_failed ?? 0) === 0, JSON.stringify([r.deferred_geocode, r.rejected]));
  check("rows inside the budget still emit", out.sites.length >= 1, String(out.sites.length));
}

console.log("\n5c) multi-family housing is Residential even though the county files it under its Commercial class");
{
  const text2 = [HEADER.map(q).join(","),
    row({ permitID: "247-26-000030-MF", situs: "970 TEST LN TERREBONNE, OR 97760", workClass: "New - Multi-family", buildingClass: "Commercial" }),
  ].join("\r\n") + "\r\n";
  _clearCsvCache();
  const out = await csvForZip("97760", COMM, [ENTRY], depsFor({ fetch: (async () => new Response(text2, { status: 200 })) as typeof fetch }) as never);
  check("the multi-family permit is emitted", out.sites.length === 1, String(out.sites.length));
  check("its Type is Residential, not Commercial", out.sites[0]?.use_type === "Residential", String(out.sites[0]?.use_type));
  check("the county class stays on the record verbatim", out.sites[0]?.type_raw === "Commercial", String(out.sites[0]?.type_raw));
}

console.log("\n6) staged rollout + coverage");
{
  const out = await run("97702");
  check("Bend ZIP 97702 runs no report (not allowlisted)", out.reports.length === 0 && out.sites.length === 0);
  _clearCsvCache();
  const other = await csvForZip("97756", [{ state: "WA", county: "King" }], [ENTRY], depsFor() as never);
  check("coverage gate: a Washington ZIP never runs the entry", other.reports.length === 0);
}

console.log("\n7) an unusable export fails CLOSED (a failed fetch must not collect as an empty success)");
{
  const html = await run("97756", { fetch: (async () => new Response("<html>maintenance</html>", { status: 200 })) as typeof fetch });
  const rep = html.reports[0];
  check("an HTML page is quarantined as `fetch/parse failed:` and emits nothing", html.sites.length === 0 && rep.quarantined[0]?.reason.startsWith("fetch/parse failed:"), JSON.stringify(rep.quarantined[0]));
  const noCol = await run("97756", { fetch: (async () => new Response(TEXT.replace('"situs"', '"address"'), { status: 200 })) as typeof fetch });
  check("a renamed mapped column is quarantined as a fetch/parse failure", noCol.reports[0].quarantined[0]?.reason.startsWith("fetch/parse failed:") && noCol.sites.length === 0);
  const http = await run("97756", { fetch: (async () => new Response("no", { status: 503 })) as typeof fetch });
  check("HTTP 503 is a fetch/parse failure", http.reports[0].quarantined[0]?.reason.startsWith("fetch/parse failed:"));
}

console.log("\n8) PRIVACY — owner and contractor names never leave the parser");
{
  const out = await run("97756");
  const out2 = await run("97760");
  const blob = JSON.stringify([out, out2]);
  check("canary owner name absent from sites, reports and quarantine", !blob.includes(OWNER));
  check("canary contractor name absent from sites, reports and quarantine", !blob.includes(CONTRACTOR));
  check("free-text use column absent", !blob.includes("PART ONE") && !blob.includes("NSFD"));
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log("\nAll Deschutes CDD permit checks passed.");
