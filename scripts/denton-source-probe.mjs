// READ-ONLY recon, GET only. Throwaway.
const UA = { "User-Agent": "HomeSignal-source-recon/1.0 (+https://jodytracks.com)" };
const T = (ms = 40000) => AbortSignal.timeout(ms);
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
async function get(url, asText = false, ms) {
  try { const r = await fetch(url, { headers: UA, signal: T(ms), redirect: "follow" });
    const body = asText ? await r.text() : await r.json().catch(async () => null);
    return { status: r.status, ct: r.headers.get("content-type"), len: r.headers.get("content-length"), lm: r.headers.get("last-modified"), body, finalUrl: r.url };
  } catch (e) { return { status: 0, err: String(e).slice(0, 160) }; }
}
const DAY = 864e5, now = Date.now();
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---------- 1. Hub site / page ----------
const HUB = "https://hawaii-county-public-works-hawaiicountygis.hub.arcgis.com";
let r = await get(HUB + "/pages/blg-permit-info", true);
log("S1.PAGE", { status: r.status, ct: r.ct, len: (r.body || "").length, title: ((r.body || "").match(/<title>([^<]*)/) || [])[1], hasAnchors: ((r.body || "").match(/href="[^"]+"/g) || []).length });
// 2. DCAT feed
r = await get(HUB + "/api/feed/dcat-us/1.1.json");
log("S2.DCAT.STATUS", { status: r.status, n: r.body && r.body.dataset ? r.body.dataset.length : null });
if (r.body && r.body.dataset) for (const d of r.body.dataset) log("S2.DCAT", { title: d.title, modified: d.modified, ids: (d.distribution || []).map(x => x.format + ":" + (x.accessURL || x.downloadURL || "")).slice(0, 4), desc: (d.description || "").replace(/<[^>]+>/g, " ").slice(0, 140) });
// 3. org-wide item inventory (ArcGIS Online org that hosts the county's services)
const ORG = "C2LPusZs5OXNGFDn";
let start = 1, all = [];
for (let i = 0; i < 12 && start > 0; i++) {
  const q = encodeURIComponent(`orgid:${ORG}`);
  const s = await get(`https://www.arcgis.com/sharing/rest/search?q=${q}&num=100&start=${start}&sortField=modified&sortOrder=desc&f=json`);
  if (!s.body || !s.body.results) { log("S3.SEARCH.ERR", { status: s.status, err: s.err, body: JSON.stringify(s.body).slice(0, 200) }); break; }
  all.push(...s.body.results); start = s.body.nextStart; }
log("S3.ORG.COUNT", { n: all.length });
for (const it of all) log("S3.ITEM", { id: it.id, type: it.type, title: it.title, access: it.access, modified: iso(it.modified), url: it.url || null, tags: (it.tags || []).slice(0, 4) });
// 4. Hub pages: get data of any Hub Page / Site item and extract links
for (const it of all.filter(x => /Hub Page|Hub Site|Site Application|Web Mapping Application|Hub Initiative/i.test(x.type))) {
  const d = await get(`https://www.arcgis.com/sharing/rest/content/items/${it.id}/data?f=json`);
  const txt = JSON.stringify(d.body || {});
  const links = [...new Set((txt.match(/https?:\\?\/\\?\/[^"\\ <>)]+/g) || []).map(s => s.replace(/\\\//g, "/")))];
  const isPermit = /permit|blg|build/i.test(it.title + txt.slice(0, 20000));
  log("S4.PAGE", { id: it.id, type: it.type, title: it.title, permitish: isPermit, nLinks: links.length, links: links.filter(l => /\.(csv|pdf|xlsx?|zip)|arcgis|hub\.arcgis|hawaii/i.test(l)).slice(0, 60) });
}
// ---------- 5. Planning dept MapServer ----------
const MS = "https://gis.hawaiicounty.gov/arcgis/rest/services/Planning_Department_GIS_Public_Layers/MapServer";
const root = await get(MS + "?f=json");
log("S5.ROOT", { status: root.status, err: root.err, keys: root.body ? Object.keys(root.body).slice(0, 12) : null, error: root.body && root.body.error, nLayers: root.body && root.body.layers ? root.body.layers.length : null });
const cat = await get("https://gis.hawaiicounty.gov/arcgis/rest/services?f=json");
log("S5.CATALOG", { status: cat.status, folders: cat.body && cat.body.folders, services: cat.body && (cat.body.services || []).map(s => s.name + ":" + s.type) });
const folder = await get("https://gis.hawaiicounty.gov/arcgis/rest/services/Planning_Department_GIS_Public_Layers?f=json");
log("S5.FOLDER", { status: folder.status, services: folder.body && (folder.body.services || []).map(s => s.name + ":" + s.type), error: folder.body && folder.body.error });

async function analyze(tag, base, id, name) {
  const meta = await get(`${base}/${id}?f=json`);
  const m = meta.body;
  if (!m || m.error) { log(tag, { id, name, status: meta.status, error: m && m.error, err: meta.err }); return; }
  const fields = (m.fields || []).map(f => f.name + ":" + f.type.replace("esriFieldType", ""));
  const dateFields = (m.fields || []).filter(f => f.type === "esriFieldTypeDate").map(f => f.name);
  const cnt = await get(`${base}/${id}/query?where=1%3D1&returnCountOnly=true&f=json`);
  const out = { id, name: m.name || name, type: m.type, geom: m.geometryType, count: cnt.body && cnt.body.count, countErr: cnt.body && cnt.body.error, nFields: fields.length, fields: fields.join(","), editing: m.editFieldsInfo ? "yes" : "no", dateFields };
  for (const df of dateFields) {
    const st = encodeURIComponent(JSON.stringify([{ statisticType: "max", onStatisticField: df, outStatisticFieldName: "mx" }, { statisticType: "min", onStatisticField: df, outStatisticFieldName: "mn" }]));
    const s = await get(`${base}/${id}/query?where=1%3D1&outStatistics=${st}&f=json`);
    const a = s.body && s.body.features && s.body.features[0] && s.body.features[0].attributes;
    const cut = iso(now - 45 * DAY);
    const c45 = await get(`${base}/${id}/query?where=${encodeURIComponent(`${df} >= DATE '${cut}'`)}&returnCountOnly=true&f=json`);
    out["date_" + df] = { max: a && a.mx ? iso(a.mx) : null, min: a && a.mn ? iso(a.mn) : null, last45: c45.body && (c45.body.count ?? JSON.stringify(c45.body.error)) };
  }
  log(tag, out);
  const smp = await get(`${base}/${id}/query?where=1%3D1&outFields=*&returnGeometry=false&resultRecordCount=20&orderByFields=${encodeURIComponent(m.objectIdFieldName || "OBJECTID")}%20DESC&f=json`);
  if (smp.body && smp.body.features) for (const f of smp.body.features.slice(0, 20)) log(tag + ".ROW." + id, Object.fromEntries(Object.entries(f.attributes).filter(([, v]) => v !== null && v !== "").map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 80) : (dateFields.includes(k) ? iso(v) : v)])));
  else log(tag + ".ROWERR." + id, { status: smp.status, error: smp.body && smp.body.error });
}
if (root.body && root.body.layers) for (const l of root.body.layers) await analyze("S5.LAYER", MS, l.id, l.name);
// ---------- 6. the two existing entries ----------
const SP = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services/Special_Permits/FeatureServer";
const FS = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services/Final_Subdivisions/FeatureServer";
await analyze("S6.SPECIAL", SP, 25, "Special_Permits");
await analyze("S6.FINALSUB", FS, 10, "Final_Subdivisions");
// ---------- 7. permit-ish hosted feature layers from the org inventory ----------
for (const it of all.filter(x => /Feature Service|Map Service/.test(x.type) && /permit|inspect|applic|plan|subdiv|zoning|build|grading|SMA|shoreline|variance|use/i.test(x.title) && x.url && !/Special_Permits|Final_Subdivisions/.test(x.url))) {
  const j = await get(it.url + "?f=json");
  const layers = ((j.body && j.body.layers) || []).concat((j.body && j.body.tables) || []);
  log("S7.SERVICE", { title: it.title, url: it.url, nLayers: layers.length, status: j.status });
  for (const l of layers.slice(0, 6)) await analyze("S7.LAYER", it.url, l.id, l.name);
}
// ---------- 8. DPW links found on the page (CSV/PDF probing) ----------
