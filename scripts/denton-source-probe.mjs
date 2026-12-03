// READ-ONLY recon pass 3. GET only. Throwaway.
const UA = { "User-Agent": "HomeSignal-source-recon/1.0 (+https://jodytracks.com)" };
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
async function get(url, text = false, ms = 40000) {
  try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), redirect: "follow" });
    const b = text ? await r.text() : await r.json().catch(() => null);
    return { status: r.status, ct: r.headers.get("content-type"), body: b, url: r.url };
  } catch (e) { return { status: 0, err: String(e).slice(0, 150) }; } }
const A = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services";
const NOW = Date.now(), D = 864e5;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
// envelope ±5 mi around 96740 centre (19.6531,-155.9798), WGS84
const dLat = 5 / 69.0, dLng = 5 / (69.17 * Math.cos(19.6531 * Math.PI / 180));
const env = JSON.stringify({ xmin: -155.9798 - dLng, ymin: 19.6531 - dLat, xmax: -155.9798 + dLng, ymax: 19.6531 + dLat, spatialReference: { wkid: 4326 } });
function pdate(s) { if (s == null || s === "") return null; if (typeof s === "number") return s; const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (!m) return null; let y = +m[3]; if (y < 100) y += 2000; return Date.UTC(y, +m[1] - 1, +m[2]); }
const LAYERS = [
  ["special_permits", A + "/Special_Permits/FeatureServer/25", "DATE", "TYPE", "STATUS"],
  ["use_permits", A + "/Use_Permits/FeatureServer/21", "HEARING_DA", "TYPE___USE", "STATUS"],
  ["variances", A + "/Variances/FeatureServer/22", "HEARING_DA", "TYPE_USE", "STATUS"],
  ["sma_major", A + "/SMA_Major/FeatureServer/18", "HEARING_DA", "TYPE___USE", "STATUS"],
  ["sma_minor", A + "/SMA_Minor/FeatureServer/19", "HEARING_DA", "TYPE_USE", "STATUS"],
  ["sma_exempt", A + "/SMA_Exemptions/FeatureServer/17", "HEARING_DA", "TYPE_USE", "STATUS"],
  ["ohana", A + "/Ohana_Permits/FeatureServer/16", "DATE_", "COMMENTS", "STATUS"],
  ["dpw_bldg_permits", A + "/DPW_Building_Permits/FeatureServer/14", "APRVD_DATE", "COMMENTS", "DISTRICT"],
  ["final_subdivisions", A + "/Final_Subdivisions/FeatureServer/10", "Approved_D", "LUDCODE", "SUB_NO"],
  ["planned_unit_dev", A + "/Planned_Unit_Developments/FeatureServer/60", "ACTION_DAT", "PROJECT", "STATUS"],
  ["pw_subdivisions", A + "/Public_Works_Subdivisions/FeatureServer/53", "APPROVED_D", "SUBD_NAME", "NOTES"],
];
for (const [k, u, dcol, tcol, scol] of LAYERS) {
  const p = new URLSearchParams({ f: "json", where: "1=1", outFields: "*", returnGeometry: "false", geometry: env, geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", resultRecordCount: "2000" });
  const r = await get(`${u}/query?${p}`);
  if (!r.body || !r.body.features) { log("E." + k, { status: r.status, err: r.err, body: JSON.stringify(r.body).slice(0, 300) }); continue; }
  const rows = r.body.features.map(f => f.attributes);
  const dated = rows.map(a => ({ a, t: pdate(a[dcol]) }));
  const valid = dated.filter(x => x.t !== null && x.t <= NOW + D && x.t > Date.UTC(1990, 0, 1));
  const mx = valid.length ? Math.max(...valid.map(x => x.t)) : null;
  const n45 = valid.filter(x => NOW - x.t <= 45 * D).length, n365 = valid.filter(x => NOW - x.t <= 365 * D).length;
  log("E." + k, { in_env: rows.length, exceeded: r.body.exceededTransferLimit || false, dated_valid: valid.length, undated_or_unparseable: rows.length - valid.length, newest: mx && iso(mx), last45: n45, last365: n365 });
  const sorted = valid.sort((a, b) => b.t - a.t).slice(0, 12);
  sorted.forEach(x => log("E." + k + ".NEW", { date: iso(x.t), type: String(x.a[tcol] ?? "").replace(/\s+/g, " ").slice(0, 70), status: String(x.a[scol] ?? "").slice(0, 40), district: x.a.DISTRICT, no: x.a.PERMIT_NO ?? x.a.SUB_NO ?? x.a.APP_NUMBER ?? x.a.OHD_NO }));
}
// Laserfiche WebLink pages (Permit Listing Report / Permit Processing Metrics)
for (const u of ["https://records.hawaiicounty.gov/WebLink/Browse.aspx?dbid=1&startid=24977&cr=1", "https://records.hawaiicounty.gov/weblink/Browse.aspx?dbid=1&startid=143133"]) {
  const r = await get(u, true); const t = (r.body || ""); log("W.PAGE", { u: u.slice(36), status: r.status, final: r.url, len: t.length, text: t.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 700) });
}
// EnerGov portal: anonymous page? (GET only)
const en = await get("https://hawaiicountyhi-energovpub.tylerhost.net/Apps/SelfService", true);
log("W.ENERGOV", { status: en.status, title: ((en.body || "").match(/<title>([^<]*)/) || [])[1], mentionsAnon: /anonymous|guest/i.test(en.body || "") });
// the DPW project service
const dp = await get("https://www.arcgis.com/sharing/rest/search?q=" + encodeURIComponent("orgid:C2LPusZs5OXNGFDn title:(DPW Project)") + "&num=20&f=json");
((dp.body && dp.body.results) || []).forEach(i => log("P.DPW", { id: i.id, type: i.type, title: i.title, access: i.access, modified: iso(i.modified), url: i.url }));
// item descriptions / licence for key services
for (const id of ["ccb35005", "89b99e95", "8c2ae4fe", "d1ba42c4", "7e968a0b", "11315fe3"]) {
  const s = await get("https://www.arcgis.com/sharing/rest/search?q=" + encodeURIComponent(`orgid:C2LPusZs5OXNGFDn id:${id}*`) + "&num=3&f=json");
  const i = s.body && s.body.results && s.body.results.find(x => x.id.startsWith(id)); if (!i) { log("L." + id, "not found"); continue; }
  const m = await get(`https://www.arcgis.com/sharing/rest/content/items/${i.id}?f=json`);
  log("L." + id, { title: i.title, licenseInfo: (m.body && m.body.licenseInfo || "").replace(/<[^>]+>/g, " ").slice(0, 200), accessInformation: m.body && m.body.accessInformation, desc: (m.body && m.body.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 250) });
}
