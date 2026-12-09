// Offline test: the two Colorado ECMC registry entries read the CSVs homesignal-ingest publishes
// (scripts/ecmc_permits_convert.py), through the shipped csv connector. NO network: deps.fetch serves small extracts of the
// converter's real 2026-12-07 output (test/fixtures/ecmc-permits.csv, ecmc-pending.csv).
// Run: node test/ecmc-permits-csv.test.ts   (also discovered by scripts/run-unit-tests.mjs)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _clearCsvCache, csvForZip, type CsvRegistryEntry } from "../supabase/functions/get-address-report/sources/csv.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}
const here = dirname(fileURLToPath(import.meta.url));
const REG = JSON.parse(readFileSync(join(here, "..", "supabase/functions/get-address-report/jurisdiction-registry.json"), "utf8"));
const entry = (id: string) => REG.csv.find((e: { registry_id: string }) => e.registry_id === id) as CsvRegistryEntry;
const APPROVED = entry("colorado-ecmc-approved-permits");
const PENDING = entry("colorado-ecmc-pending-permits");
const fx = (n: string) => readFileSync(join(here, "fixtures", n), "utf8");
const serve = (body: string) => { let calls = 0; return { fn: (async () => { calls++; return new Response(body, { status: 200 }); }) as typeof fetch, calls: () => calls }; };

const realNow = Date.now;
Date.now = () => Date.parse("2026-12-07T12:00:00Z"); // the fixtures are dated 2025-2026; the 365-day window is judged on the day they were saved

console.log("ecmc permits csv entries");
check("both entries exist, statewide Colorado, record-precision links", !!APPROVED && !!PENDING
  && JSON.stringify(APPROVED.coverage) === '[{"state":"CO"}]' && APPROVED.record_url_precision === "record" && PENDING.record_url_precision === "record");
check("published where the converter writes them", APPROVED.url.endsWith("/county-permits/colorado-ecmc/permits.csv") && PENDING.url.endsWith("/county-permits/colorado-ecmc/pending.csv"));
check("the date kinds are declared", APPROVED.file_date_kind === "issued" && PENDING.file_date_kind === "filed");
check("every CSV column the entries read is a column the converter writes",
  ["description", "status", "permit_type", "approved_date", "permit_number", "lat", "lng", "api"].every((c) => fx("ecmc-permits.csv").split("\n")[0].split(",").includes(c))
  && ["description", "status", "permit_type", "received_date", "doc_number", "lat", "lng"].every((c) => fx("ecmc-pending.csv").split("\n")[0].split(",").includes(c)));

// 1. Approved: a ZIP centred on the 05-001-10690 well (Adams County) gets that permit and none of the far ones.
{
  _clearCsvCache();
  const { fn, calls } = serve(fx("ecmc-permits.csv"));
  const { sites, reports } = await csvForZip("80102", [{ state: "CO", county: "Adams" }], [APPROVED], { fetch: fn, zipCentroid: { lat: 39.74049, lng: -104.53417 } });
  const s = sites.find((x) => x.case_number === "05-001-10690");
  check("the near permit is emitted, and at least one in-window row is scoped out by distance", !!s && reports[0].fetched < reports[0].file_rows && sites.length === reports[0].fetched, JSON.stringify(reports[0]));
  check("status Approved -> approved bucket", s?.type === "approved" && s?.status_raw === "Approved");
  check("use_type is the Energy & utilities Type", s?.use_type === "Energy & utilities", String(s?.use_type));
  check("the date is the agency's approval date, kind issued", s?.file_date === "2026-12-03" && s?.file_date_kind === "issued");
  check("the link is the COGIS well page by 8-digit API", s?.record_url === "https://ecmc.state.co.us/cogisdb/Facility/FacilityDetail?api=00110690", s?.record_url);
  check("the record keeps its own point", s?.lat === 39.74049 && s?.lng === -104.53417 && s?.geo_precision === "point");
  check("one fetch", calls() === 1);
  check("nothing unmapped or quarantined", reports[0].unmapped_statuses.length === 0 && reports[0].quarantined.length === 0 && reports[0].no_record_url === 0);
}

// 2. Pending: filed date, Proposed bucket, document link; the 365-day window drops 2023 rows.
{
  _clearCsvCache();
  const { fn } = serve(fx("ecmc-pending.csv"));
  const { sites, reports } = await csvForZip("81641", [{ state: "CO", county: "Moffat" }], [PENDING], { fetch: fn, zipCentroid: { lat: 39.93668, lng: -108.25414 } });
  check("pending rows near the centroid are emitted", sites.length >= 2, JSON.stringify(reports[0]));
  check("status Pending -> proposed bucket", sites.every((x) => x.type === "proposed" && x.status_raw === "Pending"));
  check("date is the received date, kind filed", sites.every((x) => x.file_date_kind === "filed" && /^2026-/.test(x.file_date || "")));
  check("the link is the COGIS document list by document number", sites.every((x) => x.record_url === "https://ecmc.state.co.us/cogisdb/Resources/Docs?DocNum=" + x.case_number));
  check("use_type is the Energy & utilities Type", sites.every((x) => x.use_type === "Energy & utilities"));
}

// 3. A pending row older than 365 days is not shown; a statewide entry still needs a Colorado community.
{
  _clearCsvCache();
  const { fn } = serve(fx("ecmc-pending.csv"));
  const first = fx("ecmc-pending.csv").split("\n").find((l) => l.startsWith("403270803") || /,2023-/.test(l));
  const rows = (first || "").split(",");
  const old = await csvForZip("80020", [{ state: "CO", county: "Boulder" }], [PENDING], { fetch: fn, zipCentroid: { lat: Number(rows[rows.length - 2]), lng: Number(rows[rows.length - 1]) } });
  check("a 2023 pending row is outside the 365-day window", !first || old.sites.every((x) => (x.file_date || "") >= "2025-12-07"));
  _clearCsvCache();
  const other = serve(fx("ecmc-permits.csv"));
  const ut = await csvForZip("84302", [{ state: "UT", county: "Box Elder" }], [APPROVED, PENDING], { fetch: other.fn, zipCentroid: { lat: 39.74049, lng: -104.53417 } });
  check("a Utah ZIP never fetches the Colorado files", ut.sites.length === 0 && ut.reports.length === 0 && other.calls() === 0);
}

Date.now = realNow;
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall ecmc permit csv checks passed");
