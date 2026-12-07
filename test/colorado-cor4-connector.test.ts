// Offline test: the REAL registry entry colorado-cor4-construction-stormwater run through the shipped csv connector over
// a file shaped exactly like the one homesignal-ingest's scripts/colorado_cor4_convert.py publishes (columns, status words
// and site names copied from the 2026-12-07 run on EPA's npdes_downloads.zip). Dates are computed from today so the
// 365-day window never ages the fixture out. NO network. Run: node test/colorado-cor4-connector.test.ts
import { readFileSync } from "node:fs";
import { _clearCsvCache, csvForZip, type CsvRegistryEntry } from "../supabase/functions/get-address-report/sources/csv.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}

const reg = JSON.parse(readFileSync(new URL("../supabase/functions/get-address-report/jurisdiction-registry.json", import.meta.url), "utf8"));
const ENTRY = reg.csv.find((e: { registry_id: string }) => e.registry_id === "colorado-cor4-construction-stormwater") as CsvRegistryEntry;
check("the entry exists in the registry", !!ENTRY);

const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
const T = "Construction stormwater certification (COR4)";
const HEADER = "permit_id,status,permit_type,effective_date,facility_name,address,city,zip,lat,lng";
const rows = [
  `COR429367,Effective,${T},${day(10)},ROLLING MEADOWS SUBSTATION,BRADLEY ROAD AND MERIDIAN ROAD,UNINCORPORATED,80925,38.764050,-104.616366`,
  `COR429449,Effective,${T},${day(20)},ACADEMY BLVD RECONSTRUCTION PHASE 2,2495 S ACADEMY BLVD,COLORADO SPRINGS,80916,38.796589,-104.756940`,
  `COR432156,Effective,${T},${day(5)},CHENEY PEAK SUBD 487 LOT 2,LOCUST RD,MONTROSE,81401,,`,
  `COR400050,Terminated,${T},${day(30)},3 SPRINGS SUBD BLK 8 LOT 143C,HWY 160 AND HWY 550 S,DURANGO,81301,37.234400,-107.820555`,
  `COR420552,Expired,${T},${day(40)},HARVEST FIELD-WIDE NSJB,HWY 172 AND COUTY ROAD 322,IGNACIO,81137,37.028096,-107.610391`,
  `COR499999,Effective,${T},${day(400)},TOO OLD SITE,1 OLD RD,DENVER,80925,38.764050,-104.616366`,
  `COR430001,Effective,${T},${day(3)},Residential construction site,5 HOUSE LN,MONTROSE,81401,38.47,-107.88`,
].join("\n");
const body = HEADER + "\n" + rows + "\n";
const fetchFn = (async () => new Response(body, { status: 200 })) as typeof fetch;
const CO = [{ state: "CO", county: "El Paso" }];

console.log("colorado-cor4 entry through csv.ts");
{
  _clearCsvCache();
  const { sites, reports } = await csvForZip("80925", CO, [ENTRY], { fetch: fetchFn });
  const rpt = reports[0];
  check("scoped by the file's own ZIP column: one 80925 certificate", sites.length === 1 && sites[0].case_number === "COR429367", JSON.stringify(rpt));
  check("older than 365 days is dropped at parse", rpt.file_rows === 6, `file_rows ${rpt.file_rows}`);
  const s = sites[0];
  check("approved by its effective date, labelled as issued", s.type === "approved" && s.file_date === day(10) && s.file_date_kind === "issued");
  check("type Development (draws as Other project), raw type kept", s.use_type === "Development" && s.type_raw === T);
  check("the file's own point, never geocoded", s.lat === 38.76405 && s.lng === -104.616366 && s.geo_precision === "point");
  check("record link is the ECHO downloads page (dataset precision)", s.record_url === "https://echo.epa.gov/tools/data-downloads");
  check("title is the site name plus the certificate kind", /^ROLLING MEADOWS SUBSTATION Construction stormwater certification/.test(s.title ?? ""));
}
{
  _clearCsvCache();
  const { sites, reports } = await csvForZip("81401", [{ state: "CO", county: "Montrose" }], [ENTRY], { fetch: fetchFn });
  check("a row with no point is kept as an area record, not centre-pinned", sites.length === 2 && sites.some((s) => s.case_number === "COR432156" && s.scope === "area" && s.lat == null), JSON.stringify(reports[0]));
}
{
  _clearCsvCache();
  const { sites, reports } = await csvForZip("81301", [{ state: "CO", county: "La Plata" }], [ENTRY], { fetch: fetchFn });
  check("Terminated is excluded and counted", sites.length === 0 && reports[0].excluded_by_status.some((e) => e.status === "Terminated"));
  const e = await csvForZip("81137", [{ state: "CO", county: "La Plata" }], [ENTRY], { fetch: fetchFn });
  check("Expired is excluded and counted", e.sites.length === 0 && e.reports[0].excluded_by_status.some((x) => x.status === "Expired"));
}
{
  _clearCsvCache();
  let calls = 0;
  const f = (async () => { calls++; return new Response(body); }) as typeof fetch;
  const a = await csvForZip("84302", [{ state: "UT", county: "Box Elder" }], [ENTRY], { fetch: f });
  check("a Utah ZIP never fetches the Colorado file", a.sites.length === 0 && a.reports.length === 0 && calls === 0);
}
{
  const c = ENTRY.column_map;
  check("no applicant, owner or permittee column is mapped", !JSON.stringify(c).match(/permit_name|owner|applicant|contact/i));
}
if (failures) { console.error(`\n${failures} assertion(s) FAILED`); process.exit(1); }
console.log("\nAll colorado-cor4 connector assertions passed.");
