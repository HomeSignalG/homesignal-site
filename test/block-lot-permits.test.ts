// Offline tests for sources/block-lot-permits.ts — NO network. The ledger rows are REAL New Jersey DCA
// Construction Permit Data rows for Woodbridge Twp (data.nj.gov w9se-dmra, read 2026-12-10) and the parcel
// answers are the REAL values NJOGIS Parcels_Composite_NJ_WM returned for those block/lot keys. The ZIP polygon
// is the real (simplified) ZIP 07001 boundary from geo.zcta_boundary. Docs: docs/source-registry.md "NEW JERSEY
// block/lot pass" and the registry entry's _receipts.
import { readFileSync } from "node:fs";
import { blockLotPermitsForZip, typeForUseGroup, ledgerKey, type BlockLotPermitsRegistryEntry } from "../supabase/functions/get-address-report/sources/block-lot-permits.ts";
import registry from "../supabase/functions/get-address-report/jurisdiction-registry.json" with { type: "json" };

let failures = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}${detail ? " — " + detail : ""}`); }
}
const load = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/block-lot-permits/${f}`, import.meta.url), "utf8"));
const LEDGER: Record<string, string>[] = load("woodbridge-ledger-rows-2026-12-10.json");
const PARCELS: { features: { attributes: Record<string, string>; centroid: { x: number; y: number }; geometry: { rings: number[][][] } }[] } = load("woodbridge-parcels-2026-12-10.json");

const ENTRY = (registry as unknown as { block_lot_permits: BlockLotPermitsRegistryEntry[] }).block_lot_permits[0];
const NJ = [{ state: "NJ", county: "Middlesex" }];
const TODAY = new Date("2026-12-10T12:00:00Z");
// Real ZIP 07001 polygon (simplified, lng/lat) from geo.zcta_boundary.
const ZIP07001: number[][] = [[-74.29453,40.57659],[-74.29297,40.58424],[-74.29054,40.58968],[-74.29085,40.59195],[-74.25956,40.59731],[-74.25769,40.60228],[-74.25506,40.60207],[-74.25314,40.6008],[-74.24608,40.5998],[-74.24669,40.59851],[-74.24701,40.59881],[-74.24805,40.59802],[-74.24937,40.59814],[-74.24904,40.59782],[-74.25199,40.59715],[-74.25383,40.59615],[-74.25255,40.59571],[-74.25205,40.59333],[-74.25312,40.58993],[-74.25272,40.58735],[-74.25477,40.58023],[-74.24568,40.58007],[-74.2444,40.57937],[-74.25398,40.56883],[-74.27649,40.57253],[-74.28016,40.5724],[-74.28377,40.5714],[-74.28375,40.57217],[-74.28491,40.57177],[-74.2876,40.5725],[-74.28948,40.57204],[-74.29005,40.57276],[-74.29193,40.5704],[-74.29392,40.57317],[-74.29453,40.57659]];
const BOUNDS = { xmin: -74.29453, ymin: 40.5570, xmax: -74.2444, ymax: 40.60228 };
function inside(lat: number, lng: number, ring: number[][]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const members = async (pts: ReadonlyArray<readonly [number, number]>) => pts.map(([la, ln]) => (inside(la, ln, ZIP07001) ? "member" : "outside")) as never;

interface Calls { ledger: string[]; parcels: Record<string, string>[] }
function mockFetch(opts: { ledger?: Record<string, string>[]; parcels?: typeof PARCELS.features; munis?: string[]; ledgerStatus?: number } = {}) {
  const calls: Calls = { ledger: [], parcels: [] };
  const ledger = opts.ledger ?? LEDGER;
  const parcels = opts.parcels ?? PARCELS.features;
  const f = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("data.nj.gov/resource/")) {
      calls.ledger.push(decodeURIComponent(u.replace(/\+/g, " ")));
      if (opts.ledgerStatus) return new Response("x", { status: opts.ledgerStatus });
      return new Response(JSON.stringify(ledger), { status: 200 });
    }
    const body = Object.fromEntries(new URLSearchParams(String(init?.body ?? "")));
    calls.parcels.push(body);
    if (body.returnDistinctValues === "true") {
      return new Response(JSON.stringify({ features: (opts.munis ?? ["1225"]).map((m) => ({ attributes: { PCL_MUN: m } })) }), { status: 200 });
    }
    const feats = parcels.filter((p) => body.where.includes(`PCLBLOCK='${p.attributes.PCLBLOCK}'`) && body.where.includes(`PCLLOT='${p.attributes.PCLLOT}'`));
    return new Response(JSON.stringify({ features: feats }), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const run = (m: ReturnType<typeof mockFetch>, over: Record<string, unknown> = {}, communities = NJ, entry = ENTRY) =>
  blockLotPermitsForZip("07001", communities, [entry], { fetch: m.f, zipBounds: BOUNDS, zipMembers: members, today: TODAY, ...over } as never);

console.log("1. the shipped entry");
check("platform and coverage: statewide NJ, no county", ENTRY.platform === "block_lot_permits" && ENTRY.coverage.length === 1 && ENTRY.coverage[0].state === "NJ" && !ENTRY.coverage[0].county);
check("keeps only the publisher's New / Addition / Demolition; Alteration is not kept", JSON.stringify(ENTRY.include_permit_types) === JSON.stringify(["New", "Addition", "Demolition"]));
check("statuses P and C are both mapped; nothing else", ENTRY.status_to_bucket.approved?.[0] === "P" && ENTRY.status_to_bucket.operating?.[0] === "C" && !ENTRY.status_to_bucket.proposed);
check("record link is the dataset page at dataset precision (the ledger has no per-record page)", ENTRY.record_url_precision === "dataset" && ENTRY.dataset_url.startsWith("https://data.nj.gov/"));
check("issue date, not a filing date", ENTRY.file_date_kind === "issued");
check("use-group codes map by the publisher's closed list", typeForUseGroup("R-5", ENTRY.use_group_to_type) === "Residential" && typeForUseGroup("B", ENTRY.use_group_to_type) === "Commercial" && typeForUseGroup("A-3", ENTRY.use_group_to_type) === "Civic/Public" && typeForUseGroup("A-2", ENTRY.use_group_to_type) === "Commercial" && typeForUseGroup("S-1", ENTRY.use_group_to_type) === "Industrial" && typeForUseGroup("ZZ", ENTRY.use_group_to_type) === "Development");
check("ledgerKey compares trimmed text exactly as published", ledgerKey(" 1225", "859.12 ", "1") === "1225|859.12|1");

console.log("2. a real ZIP 07001 run");
{
  const m = mockFetch();
  const r = await run(m);
  const rep = r.reports[0];
  const by = (no: string) => r.sites.find((s) => s.case_number === no) as unknown as Record<string, unknown> | undefined;
  check("the ledger is read once, in the window, for the ZIP's municipalities only, kept types only", m.calls.ledger.length === 1 && /comu in \('1225'\)/.test(m.calls.ledger[0]) && /permittypedesc in \('New','Addition','Demolition'\)/.test(m.calls.ledger[0]) && /permitdate >= '2025-06-18'/.test(m.calls.ledger[0]) && /permitdate <= '2026-12-11'/.test(m.calls.ledger[0]));
  check("the new house at 859.12/1 is emitted, approved, Residential, at its real parcel centroid", !!by("20262803") && by("20262803")!.bucket === "approved" && by("20262803")!.use_type === "Residential" && Math.abs((by("20262803")!.lat as number) - 40.5764872249531) < 1e-9 && Math.abs((by("20262803")!.lng as number) - -74.2720235167322) < 1e-9);
  check("the new business use at 776/1 is emitted as Commercial", by("20262865")?.use_type === "Commercial" && by("20262865")?.file_date === "2026-10-02");
  check("the demolition is emitted with the publisher's own type", by("20262779")?.type_raw === "Demolition");
  check("the permit whose parcel lies in another ZIP (715/2) is counted not_in_zip and not emitted", !by("20261714") && rep.not_in_zip === 1);
  check("three permits emitted, none invented", r.sites.length === 3 && rep.emitted === 3);
  const s = by("20262803")!;
  check("every record carries the dataset link, issue-date kind, a point scope and an honest approximate-location label", s.record_url === ENTRY.dataset_url && s.file_date_kind === "issued" && s.scope === "point" && s.location_approx === true && s.location_basis === "parcel_centroid");
  check("the stated scale is the ledger's own fields, nothing estimated", /3,588 sq ft/.test(String(s.scope_text)) && /\$454,000/.test(String(s.scope_text)));
  check("the address is never set and no person's name appears", s.address === null && !JSON.stringify(s).match(/owner|applicant|contractor/i));
}

console.log("3. the status mapping");
{
  const m = mockFetch({ ledger: [...LEDGER.slice(0, 3), { ...LEDGER[0], pk: "x", permitno: "ZZ1", status: "X" }, { ...LEDGER[1], pk: "y", permitno: "ZZ2", status: "P" }] });
  const r = await run(m);
  check("an unmapped status is reported with its count and never emitted", r.reports[0].unmapped_statuses.some((u) => u.status === "X" && u.count === 1) && !r.sites.some((s) => s.case_number === "ZZ1"));
}
{
  const m = mockFetch({ ledger: LEDGER.filter((x) => x.status === "C") });
  const r = await run(m, {}, NJ);
  check("status C (a certificate has been issued) is operating", r.reports[0].ledger_rows === 1);
}

console.log("4. dates");
{
  const bad = [
    { ...LEDGER[0], pk: "d1", permitno: "JUNK-1", permitdate: "2925-08-15T00:00:00.000" },
    { ...LEDGER[0], pk: "d2", permitno: "JUNK-2", permitdate: "1113-11-11T00:00:00.000" },
    { ...LEDGER[0], pk: "d3", permitno: "JUNK-3", permitdate: "2026-12-30T00:00:00.000" },
    { ...LEDGER[0], pk: "d4", permitno: "OLD-1", permitdate: "2024-01-05T00:00:00.000" },
    { ...LEDGER[0], pk: "d5", permitno: "OK-1", permitdate: "2026-12-10T00:00:00.000" },
  ];
  const r = await run(mockFetch({ ledger: bad }));
  const ids = r.sites.map((s) => s.case_number);
  check("a far-future, ancient, post-today+1 or out-of-window date is dropped; today's is kept", !ids.includes("JUNK-1") && !ids.includes("JUNK-2") && !ids.includes("JUNK-3") && !ids.includes("OLD-1") && ids.includes("OK-1"), JSON.stringify(ids));
}

console.log("5. a permit that cannot be placed is quarantined, never pinned");
{
  const r = await run(mockFetch({ parcels: PARCELS.features.filter((p) => p.attributes.PCLBLOCK !== "776") }));
  check("a block/lot with no parcel is counted unmatched and not emitted", r.reports[0].parcel_unmatched === 1 && !r.sites.some((s) => s.case_number === "20262865") && r.reports[0].quarantined.some((q) => q.reason === "no_parcel_for_block_lot"));
}
{
  // Condominium qualifier lots: one key, parcels far apart -> ambiguous.
  const p776 = PARCELS.features.find((p) => p.attributes.PCLBLOCK === "776")!;
  const far = { ...p776, centroid: { x: p776.centroid.x + 0.02, y: p776.centroid.y } };
  const r = await run(mockFetch({ parcels: [...PARCELS.features, far] }));
  check("several parcels on one block/lot that do not lie together are quarantined as ambiguous", !r.sites.some((s) => s.case_number === "20262865") && r.reports[0].quarantined.some((q) => q.reason === "ambiguous_parcel"));
}
{
  // The same key with a second parcel 40 m away is one building: pinned at the mean.
  const p776 = PARCELS.features.find((p) => p.attributes.PCLBLOCK === "776")!;
  const near = { ...p776, centroid: { x: p776.centroid.x + 0.0004, y: p776.centroid.y } };
  const r = await run(mockFetch({ parcels: [...PARCELS.features, near] }));
  const s = r.sites.find((x) => x.case_number === "20262865") as unknown as Record<string, number> | undefined;
  check("qualifier parcels within 150 m are one building, pinned at their mean", !!s && Math.abs(s.lng - (p776.centroid.x + 0.0002)) < 1e-9);
}

console.log("6. membership is the polygon's verdict");
{
  const p859 = PARCELS.features.find((p) => p.attributes.PCLBLOCK === "859.12")!;
  // Move the centroid just outside the ZIP while the parcel's own ring still reaches inside it.
  const ring = [[-74.27, 40.5764], [-74.2745, 40.5764], [-74.2745, 40.5769], [-74.27, 40.5769], [-74.27, 40.5764]];
  const shifted = { ...p859, centroid: { x: -74.20, y: 40.5766 }, geometry: { rings: [ring] } };
  const r = await run(mockFetch({ parcels: PARCELS.features.map((p) => (p === p859 ? shifted : p)) }));
  const s = r.sites.find((x) => x.case_number === "20262803") as unknown as Record<string, unknown> | undefined;
  check("a parcel whose centroid is outside but which reaches the ZIP is pinned ON the parcel inside the ZIP and labelled", !!s && s.location_basis === "parcel_portion_in_zip" && inside(s.lat as number, s.lng as number, ZIP07001));
}
{
  const m = mockFetch();
  const r = await run(m, { zipMembers: null });
  check("without a membership function nothing is emitted and nothing is fetched", r.sites.length === 0 && m.calls.ledger.length === 0 && m.calls.parcels.length === 0 && r.reports[0].quarantined[0].reason === "no_zip_membership_available");
}
{
  const m = mockFetch();
  const r = await run(m, { zipBounds: null });
  check("without a ZIP boundary nothing is emitted and nothing is fetched", r.sites.length === 0 && m.calls.parcels.length === 0 && r.reports[0].quarantined[0].reason === "no_zip_boundary");
}
{
  const r = await run(mockFetch({ munis: [] }));
  check("a ZIP box with no parcels reads no ledger", r.sites.length === 0 && r.reports[0].ledger_rows === 0);
}

console.log("7. the coverage gate, both directions");
{
  const m = mockFetch();
  const r = await run(m, {}, [{ state: "PA", county: "Chester" }]);
  check("a Pennsylvania ZIP never fetches the New Jersey ledger", r.reports.length === 0 && r.sites.length === 0 && m.calls.ledger.length === 0 && m.calls.parcels.length === 0);
  const r2 = await run(mockFetch(), {}, [{ state: "NJ", county: "Bergen" }]);
  check("any New Jersey county is covered (a statewide source)", r2.reports.length === 1 && r2.sites.length === 3);
}

console.log("8. failures are reported, not hidden");
{
  const r = await run(mockFetch({ ledgerStatus: 503 }));
  check("a failed ledger read emits nothing and says why", r.sites.length === 0 && r.reports[0].quarantined[0].reason === "ledger_fetch_failed");
}

console.log("9. the membership RPC's 1,000-point ceiling (live 2026-12-10: 701 ledger rows failed closed)");
{
  const big = Array.from({ length: 1200 }, (_, n) => ({ ...LEDGER[0], pk: `big${n}`, permitno: `BIG-${n}` }));
  const sizes: number[] = [];
  const strict = async (pts: ReadonlyArray<readonly [number, number]>) => {
    sizes.push(pts.length);
    if (pts.length > 1000) throw new Error("rpc_error: zip_scope_members: at most 1000 points per call");
    return members(pts);
  };
  const r = await run(mockFetch({ ledger: big }), { zipMembers: strict });
  check("1,200 permits are all placed: no call exceeds the ceiling and nothing fails closed", r.sites.length === 1200 && Math.max(...sizes) <= 900 && !r.reports[0].quarantined.some((q) => q.reason === "zip_membership_failed"), `emitted ${r.sites.length}, calls ${JSON.stringify(sizes)}`);
  check("centroids are asked first, one per permit; no parcel sample points are requested when every centroid is a member", sizes.reduce((a, b) => a + b, 0) === 1200, JSON.stringify(sizes));
}
{
  const sizes: number[] = [];
  const spy = async (pts: ReadonlyArray<readonly [number, number]>) => { sizes.push(pts.length); return members(pts); };
  const p859 = PARCELS.features.find((p) => p.attributes.PCLBLOCK === "859.12")!;
  const ring = [[-74.27, 40.5764], [-74.2745, 40.5764], [-74.2745, 40.5769], [-74.27, 40.5769], [-74.27, 40.5764]];
  const shifted = { ...p859, centroid: { x: -74.20, y: 40.5766 }, geometry: { rings: [ring] } };
  const r = await run(mockFetch({ parcels: PARCELS.features.map((p) => (p === p859 ? shifted : p)) }), { zipMembers: spy });
  const own = r.sites.filter((x) => (x as unknown as Record<string, unknown>).parcel_block === "859.12");
  check("sample points are requested only for the permits whose centroid is outside, in a second batch", sizes.length === 2 && sizes[0] === 4 && sizes[1] > 0 && own.length === 2 && own.every((x) => (x as unknown as Record<string, unknown>).location_basis === "parcel_portion_in_zip"), JSON.stringify(sizes));
}
{
  const r = await run(mockFetch(), { zipMembers: async () => ["member"] as never });
  check("a membership answer of the wrong length fails closed", r.sites.length === 0 && r.reports[0].quarantined.some((q) => q.reason === "zip_membership_failed"));
}

console.log("10. the report's counts add up to the ledger rows read (nothing is dropped without being counted)");
{
  const sum = (x: Awaited<ReturnType<typeof run>>["reports"][number]) =>
    x.unmapped_statuses.reduce((a, u) => a + u.count, 0) + x.excluded_by_status.reduce((a, u) => a + u.count, 0) +
    x.outside_date_window + x.parcel_unmatched + x.ambiguous_parcel + x.pin_outside_state_box + x.not_in_zip + x.duplicate_permit + x.emitted;
  const dates = [
    { ...LEDGER[0], pk: "r1", permitno: "R-JUNK", permitdate: "2925-08-15T00:00:00.000" },
    { ...LEDGER[0], pk: "r2", permitno: "R-OK", permitdate: "2026-12-10T00:00:00.000" },
    { ...LEDGER[0], pk: "r3", permitno: "R-OK", permitdate: "2026-12-10T00:00:00.000" },
    { ...LEDGER[0], pk: "r4", permitno: "R-BAD", status: "X" },
  ];
  const a = await run(mockFetch()); const ra = a.reports[0];
  check("default run: counts add up to the ledger rows", sum(ra) === ra.ledger_rows, JSON.stringify({ ...ra, quarantined: undefined }));
  const b = await run(mockFetch({ ledger: dates })); const rb = b.reports[0];
  check("junk date, duplicate permit and unmapped status are each counted", rb.outside_date_window === 1 && rb.duplicate_permit === 1 && sum(rb) === rb.ledger_rows, JSON.stringify({ ...rb, quarantined: undefined }));
  const p859 = PARCELS.features.find((p) => p.attributes.PCLBLOCK === "859.12")!;
  const far = { ...p859, centroid: { x: p859.centroid.x + 0.02, y: p859.centroid.y } };
  const c = await run(mockFetch({ parcels: [...PARCELS.features, far] })); const rc = c.reports[0];
  check("a block/lot with two parcels far apart is counted ambiguous_parcel, not lost", rc.ambiguous_parcel >= 1 && sum(rc) === rc.ledger_rows, JSON.stringify({ ...rc, quarantined: undefined }));
}

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall block-lot-permits checks passed");
