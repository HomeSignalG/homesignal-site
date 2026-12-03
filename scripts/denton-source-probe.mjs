// READ-ONLY recon pass 2. GET only. Throwaway.
const UA = { "User-Agent": "HomeSignal-source-recon/1.0 (+https://jodytracks.com)" };
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
async function get(url, text = false, ms = 40000) {
  try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), redirect: "follow" });
    const b = text ? await r.text() : await r.json().catch(() => null);
    return { status: r.status, ct: r.headers.get("content-type"), len: r.headers.get("content-length"), lm: r.headers.get("last-modified"), body: b, url: r.url };
  } catch (e) { return { status: 0, err: String(e).slice(0, 150) }; } }
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const NOW = Date.now(), D = 864e5;
const A = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services";
const q = (base, params) => get(`${base}/query?${new URLSearchParams({ f: "json", ...params })}`);
// ---- C. Hub page content ----
for (const id of ["0dbb2ca9d428492a9db40b7589a5f3eb", "86982b6e19b345318ca623fc78647f27"]) {
  const d = await get(`https://www.arcgis.com/sharing/rest/content/items/${id}/data?f=json`);
  const txt = JSON.stringify(d.body || {});
  const plain = txt.replace(/\\u003c[^>]*?\\u003e/g, " ").replace(/<[^>]+>/g, " ").replace(/\\n|\\"/g, " ");
  log("C.PAGE." + id.slice(0, 6), { len: txt.length, hits: [...plain.matchAll(/.{0,160}(Listing|Metrics|Issuance|Report).{0,200}/gi)].slice(0, 12).map(m => m[0]) });
  log("C.HREFS." + id.slice(0, 6), [...new Set([...txt.matchAll(/(?:href\\?=\\?"|https?:\\?\/\\?\/)([^"\\ <>]+)/g)].map(m => m[0]))].slice(0, 60));
  log("C.KEYS." + id.slice(0, 6), Object.keys((d.body && d.body.values) || d.body || {}).slice(0, 20));
}
const pg = await get("https://hawaii-county-public-works-hawaiicountygis.hub.arcgis.com/pages/blg-permit-info", true);
log("C.SSR", { hits: [...(pg.body || "").matchAll(/.{0,120}(Listing|Metrics|Issuance).{0,200}/gi)].slice(0, 8).map(m => m[0].replace(/\s+/g, " ")) });
for (const u of ["https://hawaiicountyhi-energovpub.tylerhost.net/Apps/SelfService", "https://records.hawaiicounty.gov/weblink/Browse.aspx?dbid=1&startid=24977", "https://www.dpw.hawaiicounty.gov/home/showpublisheddocument/14/638630376990370000"]) {
  const r = await get(u, true, 30000); log("C.LINK", { u, status: r.status, ct: r.ct, len: r.len, lm: r.lm, final: r.url, head: (r.body || "").slice(0, 120).replace(/\s+/g, " "), login: /sign in|log in|login/i.test((r.body || "").slice(0, 8000)) });
}
for (const [slug] of [["dpw-project-info"], ["dpw-project-map"]]) { const r = await get(`https://hawaii-county-public-works-hawaiicountygis.hub.arcgis.com/pages/${slug}`, true); log("C.DPWPROJ", { slug, status: r.status, title: ((r.body || "").match(/<title>([^<]*)/) || [])[1] }); }
// ---- D. Planning MapServer token check (several shapes) ----
for (const u of ["https://gis.hawaiicounty.gov/arcgis/rest/info?f=json", "https://gis.hawaiicounty.gov/arcgis/rest/services/Planning_Department_GIS_Public_Layers/MapServer/0?f=json", "https://gis.hawaiicounty.gov/arcgis/rest/services/Planning_Department_GIS_Public_Layers/MapServer/layers?f=json", "https://gis.hawaiicounty.gov/arcgis/rest/services/Planning_Department_GIS_Public_Layers/MapServer/legend?f=json"]) {
  const r = await get(u); log("D.TOKEN", { u: u.slice(36), status: r.status, err: r.err, body: JSON.stringify(r.body).slice(0, 220) }); }
// ---- A. DPW Building Permits ----
const BP = A + "/DPW_Building_Permits/FeatureServer/14";
const lo = iso(NOW - 45 * D), hi = iso(NOW), y1 = iso(NOW - 365 * D);
const cnt = async (where, extra = {}) => { const r = await q(BP, { where, returnCountOnly: "true", ...extra }); return r.body && (r.body.count ?? r.body.error); };
log("A.COUNTS", { all: await cnt("1=1"), valid_le_today: await cnt(`APRVD_DATE <= DATE '${hi}' AND APRVD_DATE >= DATE '1900-01-01'`), last45: await cnt(`APRVD_DATE >= DATE '${lo}' AND APRVD_DATE <= DATE '${hi}'`), last365: await cnt(`APRVD_DATE >= DATE '${y1}' AND APRVD_DATE <= DATE '${hi}'`), future: await cnt(`APRVD_DATE > DATE '${hi}'`), null_date: await cnt("APRVD_DATE IS NULL") });
const mx = await q(BP, { where: `APRVD_DATE <= DATE '${hi}'`, outStatistics: JSON.stringify([{ statisticType: "max", onStatisticField: "APRVD_DATE", outStatisticFieldName: "mx" }]) });
log("A.MAXVALID", mx.body && mx.body.features && mx.body.features[0].attributes.mx && iso(mx.body.features[0].attributes.mx));
const byYear = await q(BP, { where: `APRVD_DATE >= DATE '2018-01-01' AND APRVD_DATE <= DATE '${hi}'`, outFields: "APRVD_DATE", returnGeometry: "false", resultRecordCount: "5000" });
const yc = {}; ((byYear.body && byYear.body.features) || []).forEach(f => { const y = iso(f.attributes.APRVD_DATE).slice(0, 4); yc[y] = (yc[y] || 0) + 1; }); log("A.BYYEAR", yc);
const newest = await q(BP, { where: `APRVD_DATE <= DATE '${hi}'`, outFields: "OBJECTID,TMK,DISTRICT,PERMIT_NO,APRVD_DATE,ISSUED_TO,COMMENTS", returnGeometry: "true", orderByFields: "APRVD_DATE DESC", resultRecordCount: "30" });
((newest.body && newest.body.features) || []).forEach(f => log("A.NEWEST", { ...f.attributes, APRVD_DATE: iso(f.attributes.APRVD_DATE), x: f.geometry && f.geometry.x, y: f.geometry && f.geometry.y }));
const dist = await q(BP, { where: `APRVD_DATE >= DATE '${y1}' AND APRVD_DATE <= DATE '${hi}'`, outFields: "DISTRICT,COMMENTS,PERMIT_NO", returnGeometry: "false", resultRecordCount: "3000" });
const dc = {}, cc = {}, pc = {}; ((dist.body && dist.body.features) || []).forEach(f => { const a = f.attributes; dc[a.DISTRICT] = (dc[a.DISTRICT] || 0) + 1; const c = (a.COMMENTS || "").slice(0, 40); cc[c] = (cc[c] || 0) + 1; const p = (a.PERMIT_NO || "").replace(/[0-9-]+$/, ""); pc[p] = (pc[p] || 0) + 1; });
log("A.LAST365.DISTRICT", dc); log("A.LAST365.PERMITPREFIX", pc); log("A.LAST365.COMMENTS", Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 60));
// Kona area (5 mi of 96740 centre 19.6531,-155.9798)
const geo = { geometry: JSON.stringify({ x: -155.9798, y: 19.6531, spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects", distance: "5", units: "esriSRUnit_StatuteMile" };
const kc = async (where) => { const r = await q(BP, { where, returnCountOnly: "true", ...geo }); return r.body && (r.body.count ?? r.body.error); };
log("A.KONA5MI", { all: await kc("1=1"), last45: await kc(`APRVD_DATE >= DATE '${lo}' AND APRVD_DATE <= DATE '${hi}'`), last365: await kc(`APRVD_DATE >= DATE '${y1}' AND APRVD_DATE <= DATE '${hi}'`) });
const kn = await q(BP, { where: `APRVD_DATE <= DATE '${hi}'`, outFields: "PERMIT_NO,APRVD_DATE,COMMENTS,DISTRICT,ISSUED_TO", returnGeometry: "false", orderByFields: "APRVD_DATE DESC", resultRecordCount: "20", ...geo });
((kn.body && kn.body.features) || []).forEach(f => log("A.KONA.NEWEST", { ...f.attributes, APRVD_DATE: iso(f.attributes.APRVD_DATE) }));
const fl = await get(A + "/DPW_Building_Permits/FeatureServer/14?f=json"); log("A.META", { lastEdit: fl.body && fl.body.editingInfo, cap: fl.body && fl.body.capabilities, maxRec: fl.body && fl.body.maxRecordCount, svcdesc: (fl.body && fl.body.description || "").slice(0, 200) });
const si = await get(A + "/DPW_Building_Permits/FeatureServer?f=json"); log("A.SVC", { lastEdit: si.body && si.body.editingInfo, desc: (si.body && si.body.serviceDescription || "").slice(0, 200), copyright: si.body && si.body.copyrightText });
// ---- B. text-date planning layers: fields + 20 rows + Kona-area recent ----
const LAY = { ohana: [A + "/Ohana_Permits/FeatureServer/16"], variances: [A + "/Variances/FeatureServer/22"], use_permits: [A + "/Use_Permits/FeatureServer/21"], sma_major: [A + "/SMA_Major/FeatureServer/18"], sma_minor: [A + "/SMA_Minor/FeatureServer/19"], sma_exempt: [A + "/SMA_Exemptions/FeatureServer/17"], planned_unit_dev: [A + "/Planned_Unit_Developments/FeatureServer/60"], pw_subdiv: [A + "/Public_Works_Subdivisions/FeatureServer/53"], gp_amend: [A + "/General_Plan_Amendments/FeatureServer/0"] };
for (const [k, [u]] of Object.entries(LAY)) {
  const m = await get(u + "?f=json"); const fs = ((m.body && m.body.fields) || []).map(f => f.name + ":" + f.type.replace("esriFieldType", ""));
  const rows = await q(u, { where: "1=1", outFields: "*", returnGeometry: "false", orderByFields: "OBJECTID DESC", resultRecordCount: "20" });
  log("B." + k + ".META", { u: u.slice(60), geom: m.body && m.body.geometryType, fields: fs.join(",") });
  ((rows.body && rows.body.features) || []).forEach(f => log("B." + k + ".ROW", Object.fromEntries(Object.entries(f.attributes).filter(([kk, v]) => v !== null && v !== "" && !/^(GlobalID|LINK|IMAGE|MapSymbol)/.test(kk)).map(([kk, v]) => [kk, typeof v === "string" ? v.slice(0, 70) : v]))));
  const kr = await q(u, { where: "1=1", returnCountOnly: "true", ...geo }); log("B." + k + ".KONA5MI", kr.body && kr.body.count);
}
// ---- 5. existing entries: Special Permits within 5mi + status/type distribution ----
const SPU = A + "/Special_Permits/FeatureServer/25";
const spk = await q(SPU, { where: "1=1", outFields: "TYPE,STATUS,DATE,DISTRICT,PERMIT_NO", returnGeometry: "false", orderByFields: "OBJECTID DESC", resultRecordCount: "400", ...geo });
((spk.body && spk.body.features) || []).slice(0, 40).forEach(f => log("SP.KONA", f.attributes));
const sp = await q(SPU, { where: "1=1", outFields: "STATUS,DISTRICT", returnGeometry: "false", resultRecordCount: "2000" });
const sc = {}; ((sp.body && sp.body.features) || []).forEach(f => { const k = f.attributes.STATUS + "|" + f.attributes.DISTRICT; sc[k] = (sc[k] || 0) + 1; }); log("SP.STATUS_DISTRICT", sc);
const FSU = A + "/Final_Subdivisions/FeatureServer/10";
const lud = await q(FSU, { where: "1=1", outFields: "LUDCODE", returnGeometry: "false", returnDistinctValues: "true", resultRecordCount: "100" }); log("FS.LUDCODE", ((lud.body && lud.body.features) || []).map(f => f.attributes.LUDCODE));
const fsk = await q(FSU, { where: "Approved_D >= DATE '2024-01-01'", outFields: "SUB_NO,LUDCODE,Approved_D", returnGeometry: "false", resultRecordCount: "20", ...geo }); ((fsk.body && fsk.body.features) || []).forEach(f => log("FS.KONA", { ...f.attributes, Approved_D: iso(f.attributes.Approved_D) }));
const fsm = await get(FSU + "?f=json"); log("FS.META", { desc: (fsm.body && fsm.body.description || "").slice(0, 300), alias: (fsm.body && fsm.body.fields || []).map(f => f.name + "=" + f.alias).join(",") });
const spm = await get(SPU + "?f=json"); log("SP.META", { desc: (spm.body && spm.body.description || "").slice(0, 300), alias: (spm.body && spm.body.fields || []).map(f => f.name + "=" + f.alias).join(",") });
// item licence / description for the two services
for (const id of ["ccb35005", "89b99e95", "8c2ae4fe"]) { }
