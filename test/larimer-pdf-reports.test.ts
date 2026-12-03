// Offline tests for sources/pdf-reports.ts and its csv.ts entry point. NO network, NO PDF engine: the PDF text
// extractor is injected, and the fixtures are the text unpdf extracted from the real October 2026 Larimer County
// PDFs (larimer.gov/building/activity-reports) with every owner / engineer / applicant / contractor / tenant line
// removed. Run: node test/larimer-pdf-reports.test.ts   (discovered by scripts/run-unit-tests.mjs)
import { readFileSync } from "node:fs";
import { _clearCsvCache, csvForZip, type CsvRegistryEntry } from "../supabase/functions/get-address-report/sources/csv.ts";
import { parsePermitBlocks, pdfLinks, loadPdfReports } from "../supabase/functions/get-address-report/sources/pdf-reports.ts";

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}
const fx = (n: string) => readFileSync(new URL(`./fixtures/larimer/${n}.txt`, import.meta.url), "utf8");
const reg = JSON.parse(readFileSync(new URL("../supabase/functions/get-address-report/jurisdiction-registry.json", import.meta.url), "utf8"));
const ENTRIES: CsvRegistryEntry[] = reg.csv.filter((e: { registry_id: string }) => e.registry_id.startsWith("larimer-county-"));

console.log("pdf-reports offline tests");

// 1. parser on the real issued fixture
const issued = parsePermitBlocks(fx("oct-2026-issued"), "Issued Date", "oct-2026-issued-permits.pdf");
check("issued fixture: 6 blocks, 5 kept, 1 without an address counted", issued.stats.blocks === 6 && issued.stats.kept === 5 && issued.stats.no_address === 1, JSON.stringify(issued.stats));
const res = issued.rows.find((r) => r.Permit === "26-RES0479")!;
check("a row carries permit, type, work class, status, ISO date, address, ZIP, size, valuation",
  res.PermitType === "BLD Residential" && res.WorkClass === "New" && res.TypeWork === "BLD Residential - New" && res.Status === "BLD Issued"
  && res.Date === "2026-10-21" && res.Address === "2565 E County Road 3e" && res.City === "Fort Collins" && res.ZIP === "80525"
  && res.SquareFeet === "11794" && res.Valuation === "1315111.00", JSON.stringify(res));
check("no row carries a person's name or any field beyond the declared columns", issued.rows.every((r) => Object.keys(r).length === 13 && !/owner|applicant|contractor/i.test(JSON.stringify(r))));
const applied = parsePermitBlocks(fx("oct-2026-applied"), "Applied Date", "x");
check("applied fixture parses with its own date label", applied.stats.kept > 0 && applied.rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.Date)));
check("a block read with the WRONG date label is dropped, never dated otherwise", parsePermitBlocks(fx("oct-2026-issued"), "Applied Date", "x").stats.kept === 0
  && parsePermitBlocks(fx("oct-2026-issued"), "Applied Date", "x").stats.no_date === 6);
const cofo = parsePermitBlocks(fx("oct-2026-cofo"), "Finaled Date", "x");
check("certificate-of-occupancy fixture parses", cofo.rows.length === 2 && cofo.stats.no_address === 1 && cofo.rows.every((r) => r.Status === "BLD CO"), JSON.stringify(cofo.stats));

// 2. link selection from the landing page
const html = `<a href="/sites/default/files/oct-2026-issued-permits.pdf">Issued Permits</a><a href="/sites/default/files/oct-2026-applied-permits.pdf">Applied</a>
<a href="/sites/default/files/sept-2026-issued-permits.pdf">Issued</a><a href="/sites/default/files/oct-2026-issued-permits.pdf">again</a><a href="/sites/default/files/oct-2026-cofo-permits.pdf">c</a><a href="/x/other.pdf">no</a>`;
const links = pdfLinks(html, "-issued-permits.pdf", "https://www.larimer.gov/building/activity-reports");
check("links: only this kind, absolute, de-duplicated, page order", links.length === 2 && links[0] === "https://www.larimer.gov/sites/default/files/oct-2026-issued-permits.pdf" && links[1].includes("sept-2026"));

// 3. loader: fetch index + files, tolerate one failed file, fail when none can be read
function mock(opts: { failAll?: boolean; failFile?: string } = {}) {
  const calls: string[] = [];
  const fn = (async (u: RequestInfo | URL) => {
    const url = String(u); calls.push(url);
    if (url.endsWith("/building/activity-reports")) return new Response(html, { status: 200 });
    if (opts.failAll || (opts.failFile && url.includes(opts.failFile))) return new Response("no", { status: 503 });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  }) as typeof fetch;
  return { fn, calls };
}
const cfg = { index_url: "https://www.larimer.gov/building/activity-reports", link_suffix: "-issued-permits.pdf", months: 6, date_label: "Issued Date" };
const pdfText = async () => fx("oct-2026-issued");
const ok = await loadPdfReports(cfg, { fetch: mock().fn, pdfText });
check("loader: reads both linked files, de-duplicates the same permit and date", ok.files.length === 2 && ok.rows.length === 5, `${ok.files.length}/${ok.rows.length}`);
const part = await loadPdfReports(cfg, { fetch: mock({ failFile: "sept-2026" }).fn, pdfText });
check("loader: one failed file is reported, the rest still load", part.failed.length === 1 && part.files.length === 1 && part.rows.length === 5);
let threw = false; try { await loadPdfReports(cfg, { fetch: mock({ failAll: true }).fn, pdfText }); } catch { threw = true; }
check("loader: no readable file is an error, never an empty answer", threw);

// 4. csv.ts entry point: registry entries end to end
const geocode = async (a: string) => ({ lat: 40.55, lng: -105.0, match_type: "Exact", matched_address: a });
async function run(id: string, zip: string, text: string) {
  _clearCsvCache();
  const e = ENTRIES.find((x) => x.registry_id === id)!;
  return await csvForZip(zip, [{ state: "CO", county: "Larimer" }], [e], { fetch: mock().fn, pdfText: async () => text, geocode, zipCentroid: { lat: 40.55, lng: -105.0 } });
}
check("registry: three Larimer entries, each a csv entry with pdf_reports and a Larimer coverage gate",
  ENTRIES.length === 3 && ENTRIES.every((e) => e.platform === "csv" && !!e.pdf_reports && e.coverage[0].county === "Larimer" && e.column_map.zip === "ZIP"));
const r1 = await run("larimer-county-building-permits-issued", "80525", fx("oct-2026-issued"));
const s1 = r1.sites;
check("issued entry: the new house is kept as Residential, approved, dated with its own issued date, geocoded",
  s1.length === 1 && s1[0].use_type === "Residential" && s1[0].bucket === "approved" && s1[0].file_date === "2026-10-21" && s1[0].file_date_kind === "issued"
  && s1[0].geo_precision === "address" && s1[0].case_number === "26-RES0479", JSON.stringify(s1.map((x) => [x.case_number, x.use_type, x.bucket])));
const r2 = await run("larimer-county-building-permits-issued", "80528", fx("oct-2026-issued"));
check("issued entry: the commercial new building is kept in its own ZIP only", r2.sites.length === 1 && r2.sites[0].use_type === "Commercial" && r2.sites[0].zip === "80528");
const allIssued = [];
for (const z of ["80525", "80528", "80524", "80537", "80517", "80512", "80513"]) allIssued.push(...(await run("larimer-county-building-permits-issued", z, fx("oct-2026-issued"))).sites);
check("issued entry: re-roof and every other dropped type never appears", allIssued.every((x) => /New|Addition|Demolition|Conversion|Modular|Cabin|Structure/.test(String(x.type_raw))));
const r3 = await run("larimer-county-building-permits-applied", applied.rows.find((r) => /New|Addition/.test(r.WorkClass) && r.Status === "BLD Applied")?.ZIP ?? "00000", fx("oct-2026-applied"));
check("applied entry: at least one record; filed-dated, never operating, no issued permit drawn here", r3.sites.length > 0 && r3.sites.every((x) => x.file_date_kind === "filed" && x.bucket !== "operating" && x.status_raw !== "BLD Issued"));
const r4 = await run("larimer-county-certificates-of-occupancy", (cofo.rows.find((r) => /New|Addition|Conversion to Dwelling/.test(r.TypeWork)) ?? cofo.rows[0]).ZIP, fx("oct-2026-cofo"));
check("certificate entry: at least one record; operating, completed-dated", r4.sites.length > 0 && r4.sites.every((x) => x.bucket === "operating" && x.file_date_kind === "completed"));
const gated = await csvForZip("80525", [{ state: "UT", county: "Box Elder" }], ENTRIES, { fetch: mock().fn, pdfText, geocode });
check("coverage gate: a Utah ZIP never fetches a Larimer file", gated.sites.length === 0 && gated.reports.length === 0);

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log("\nall pdf-reports checks passed");
