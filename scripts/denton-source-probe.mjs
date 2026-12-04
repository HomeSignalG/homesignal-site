// READ-ONLY recon pass 5. Anonymous sessions only, no logins. Throwaway.
import { execSync } from "node:child_process"; import { writeFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
const UA = "HomeSignal-source-recon/1.0 (+https://jodytracks.com)";
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
const jar = {};
async function req(url, opts = {}, hops = 0) {
  const h = { "User-Agent": UA, ...(opts.headers || {}) };
  const host = new URL(url).host; const ck = Object.entries(jar[host] || {}).map(([k, v]) => k + "=" + v).join("; "); if (ck) h.Cookie = ck;
  const r = await fetch(url, { ...opts, headers: h, redirect: "manual", signal: AbortSignal.timeout(90000) });
  (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach(c => { const [kv] = c.split(";"); const i = kv.indexOf("="); (jar[host] ||= {})[kv.slice(0, i).trim()] = kv.slice(i + 1); });
  if ([301, 302, 303, 307, 308].includes(r.status) && hops < 8) return req(new URL(r.headers.get("location"), url).href, { headers: opts.headers }, hops + 1);
  return r; }
const text = async (url, opts) => { try { const r = await req(url, opts); return { status: r.status, ct: r.headers.get("content-type"), cd: r.headers.get("content-disposition"), body: await r.text(), url: r.url }; } catch (e) { return { status: 0, err: String(e).slice(0, 160), body: "" }; } };
const bin = async (url) => { try { const r = await req(url); const b = Buffer.from(await r.arrayBuffer()); return { status: r.status, ct: r.headers.get("content-type"), cd: r.headers.get("content-disposition"), b }; } catch (e) { return { status: 0, err: String(e).slice(0, 160), b: Buffer.alloc(0) }; } };
const BASE = "https://records.hawaiicounty.gov/weblink"; const REPO = "PublicDocuments";
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
function findItems(o) { if (Array.isArray(o) && o.length && typeof o[0] === "object" && o[0] && ("name" in o[0] || "Name" in o[0])) return o; if (o && typeof o === "object") for (const v of Object.values(o)) { const r = findItems(v); if (r) return r; } return null; }
async function tryParse(file, label) {
  const t = execSync(`file -b "${file}"`).toString().trim(); const sz = statSync(file).size;
  log(label + ".FILE", { type: t.slice(0, 80), size: sz });
  try {
    if (/PDF/i.test(t)) log(label + ".PDFTEXT", execSync(`pdftotext -layout "${file}" - | head -60`, { timeout: 60000 }).toString().slice(0, 4500));
    else if (/Microsoft Excel|Composite Document|Zip archive|OpenDocument|Microsoft OOXML/i.test(t)) {
      execSync("pip install -q openpyxl xlrd 2>&1 | tail -1", { timeout: 120000 });
      const py = `import sys\nf=sys.argv[1]\ntry:\n  import openpyxl\n  wb=openpyxl.load_workbook(f,read_only=True,data_only=True)\n  for ws in wb.worksheets[:4]:\n    print('SHEET',ws.title,ws.max_row,ws.max_column)\n    for i,r in enumerate(ws.iter_rows(values_only=True)):\n      if i>=8:break\n      print([str(c)[:30] if c is not None else None for c in r][:16])\nexcept Exception as e:\n  try:\n    import xlrd\n    wb=xlrd.open_workbook(f)\n    for ws in wb.sheets()[:4]:\n      print('SHEET',ws.name,ws.nrows,ws.ncols)\n      for i in range(min(8,ws.nrows)): print([str(c)[:30] for c in ws.row_values(i)][:16])\n  except Exception as e2: print('XLERR',e,e2)\n`;
      writeFileSync("/tmp/x.py", py); log(label + ".SHEETS", execSync(`python3 /tmp/x.py "${file}"`, { timeout: 120000 }).toString().slice(0, 4500)); }
    else log(label + ".HEAD", execSync(`head -c 1800 "${file}"`).toString());
  } catch (e) { log(label + ".PARSEERR", String(e).slice(0, 200)); }
}
// ---- 1 & 3: folder listings ----
mkdirSync("/tmp/dl", { recursive: true });
await text(`${BASE}/Browse.aspx?dbid=1&startid=24977`);  // anonymous session + AcceptsCookies
for (const [name, id] of [["PERMITS_ISSUED", 24977], ["METRICS", 143133]]) {
  await text(`${BASE}/Browse.aspx?dbid=1&startid=${id}`);
  const hdr = { "Content-Type": "application/json; charset=utf-8", Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/Browse.aspx?dbid=1&startid=${id}` };
  const r = await text(`${BASE}/FolderListingService.aspx/GetFolderListing2`, { method: "POST", headers: hdr, body: JSON.stringify({ repoName: REPO, folderId: id, getNewListing: true, start: 0, end: 300, sortColumn: "", sortAscending: true }) });
  log("L." + name + ".RAW", { status: r.status, ct: r.ct, len: r.body.length, head: r.body.slice(0, 700) });
  let j = null; try { j = JSON.parse(r.body); } catch { }
  const items = j && findItems(j); if (!items) { log("L." + name, "no items parsed"); continue; }
  log("L." + name + ".COUNT", { n: items.length, keys: Object.keys(items[0]).slice(0, 30) });
  const dkey = Object.keys(items[0]).find(k => /modif|date|creat/i.test(k));
  items.slice(0, 120).forEach(it => log("L." + name + ".ITEM", Object.fromEntries(Object.entries(it).filter(([k, v]) => v !== null && v !== "" && typeof v !== "object").slice(0, 14))));
  writeFileSync(`/tmp/dl/${name}.json`, JSON.stringify(items));
  // newest 3 non-folder
  const files = items.filter(it => !(it.isFolder || it.IsFolder || /folder/i.test(String(it.type || it.entryType || it.EntryType || it.icon || "")))).filter(it => it.entryId || it.id || it.EntryId);
  const parse = (it) => { const v = it[dkey]; const t = Date.parse(v); return isNaN(t) ? 0 : t; };
  files.sort((a, b) => parse(b) - parse(a) || String(b.name).localeCompare(String(a.name)));
  log("L." + name + ".NEWEST3", files.slice(0, 3).map(f => ({ name: f.name, id: f.entryId || f.id, [dkey]: f[dkey] })));
  let k = 0;
  for (const f of files.slice(0, 3)) {
    k++; const eid = f.entryId || f.id || f.EntryId;
    for (const u of [`${BASE}/ElectronicFile.aspx?docid=${eid}&dbid=1&repo=${REPO}`, `${BASE}/DocView.aspx?id=${eid}&dbid=1&repo=${REPO}`, `${BASE}/PDF10/${encodeURIComponent(f.name)}.pdf?docid=${eid}&dbid=1&repo=${REPO}`]) {
      const d = await bin(u); const magic = d.b.slice(0, 8).toString("latin1").replace(/[^\x20-\x7e]/g, ".");
      log(`D.${name}.${k}`, { name: f.name, u: u.slice(36, 100), status: d.status, ct: d.ct, cd: d.cd, size: d.b.length, magic });
      if (d.status === 200 && d.b.length > 500 && !/text\/html/i.test(d.ct || "")) { const file = `/tmp/dl/${name}_${k}`; writeFileSync(file, d.b); await tryParse(file, `P.${name}.${k}`); break; }
    }
  }
}
// ---- 4. EnerGov: report only whether public search exists without login (static app files only) ----
const EG = "https://hawaiicountyhi-energovpub.tylerhost.net";
const home = await text(`${EG}/Apps/SelfService`);
const srcs = [...home.body.matchAll(/(?:src|href)="([^"]+\.(?:js|json))[^"]*"/g)].map(m => m[1]).slice(0, 12);
log("EG.HOME", { status: home.status, title: (home.body.match(/<title>([^<]*)/) || [])[1], len: home.body.length, srcs });
const hits = [];
for (const s of [`${EG}/Apps/SelfService`, ...srcs.map(s => new URL(s, `${EG}/Apps/SelfService/`).href)].slice(0, 10)) {
  const r = await text(s); for (const m of r.body.matchAll(/.{0,110}(AllowAnonymous|anonymous|Anonymous|public search|PublicSearch|allowGuest|guest)[^;]{0,110}/g)) hits.push({ f: s.slice(-40), t: m[0].replace(/\s+/g, " ").slice(0, 230) });
}
log("EG.HITS", hits.slice(0, 14));
const cfg = await text(`${EG}/Apps/SelfService/api/energov/tenants/tenantlist`); log("EG.TENANTS", { status: cfg.status, head: cfg.body.slice(0, 160) });
// ---- 5. DPW_Projects ----
const A = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services/DPW_Projects_2024_03_01v2/FeatureServer";
const J = async (u) => { const r = await text(u); try { return JSON.parse(r.body); } catch { return { raw: r.body.slice(0, 200), status: r.status }; } };
const item = await J("https://www.arcgis.com/sharing/rest/content/items/8062586a73c44b3f962edfd02aa26d7f?f=json");
log("P.ITEM", { title: item.title, modified: item.modified && new Date(item.modified).toISOString().slice(0, 10), desc: (item.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 400), snippet: item.snippet, license: item.licenseInfo, access: item.access });
const svc = await J(A + "?f=json"); log("P.SVC", { layers: (svc.layers || []).map(l => l.id + ":" + l.name), tables: (svc.tables || []).map(l => l.id + ":" + l.name), edit: svc.editingInfo, err: svc.error || svc.raw });
const NOW = Date.now(), D = 864e5, iso = (m) => new Date(m).toISOString().slice(0, 10);
const dLat = 5 / 69.0, dLng = 5 / (69.17 * Math.cos(19.6531 * Math.PI / 180));
const env = JSON.stringify({ xmin: -155.9798 - dLng, ymin: 19.6531 - dLat, xmax: -155.9798 + dLng, ymax: 19.6531 + dLat, spatialReference: { wkid: 4326 } });
for (const l of [...(svc.layers || []), ...(svc.tables || [])]) {
  const m = await J(`${A}/${l.id}?f=json`); const fields = (m.fields || []);
  log("P.LAYER", { id: l.id, name: m.name, geom: m.geometryType, fields: fields.map(f => f.name + ":" + f.type.replace("esriFieldType", "") + (f.alias && f.alias !== f.name ? "(" + f.alias + ")" : "")).join(","), srs: m.extent && m.extent.spatialReference && m.extent.spatialReference.wkid });
  const c = await J(`${A}/${l.id}/query?where=1%3D1&returnCountOnly=true&f=json`); log("P.COUNT", { id: l.id, count: c.count, err: c.error });
  const kona = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: "1=1", returnCountOnly: "true", geometry: env, geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", f: "json" })); log("P.KONA5MI", { id: l.id, count: kona.count, err: kona.error });
  for (const f of fields.filter(f => /status|phase|stage|type|categ|class|state|program|fund|island|district|dept|division/i.test(f.name) && f.type === "esriFieldTypeString")) {
    const dv = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: "1=1", outFields: f.name, returnDistinctValues: "true", returnGeometry: "false", resultRecordCount: "60", f: "json" }));
    log("P.DISTINCT." + f.name, ((dv.features || []).map(x => x.attributes[f.name])).slice(0, 60));
  }
  for (const f of fields.filter(f => f.type === "esriFieldTypeDate")) {
    const st = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: "1=1", outStatistics: JSON.stringify([{ statisticType: "max", onStatisticField: f.name, outStatisticFieldName: "mx" }, { statisticType: "min", onStatisticField: f.name, outStatisticFieldName: "mn" }]), f: "json" }));
    const a = st.features && st.features[0] && st.features[0].attributes; const cut = iso(NOW - 45 * D), cut365 = iso(NOW - 365 * D), hi = iso(NOW);
    const n45 = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: `${f.name} >= DATE '${cut}' AND ${f.name} <= DATE '${hi}'`, returnCountOnly: "true", f: "json" }));
    const n365 = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: `${f.name} >= DATE '${cut365}' AND ${f.name} <= DATE '${hi}'`, returnCountOnly: "true", f: "json" }));
    log("P.DATE." + f.name, { min: a && a.mn && iso(a.mn), max: a && a.mx && iso(a.mx), last45: n45.count, last365: n365.count });
  }
  const rows = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: "1=1", outFields: "*", returnGeometry: "false", orderByFields: (m.objectIdField || "OBJECTID") + " DESC", resultRecordCount: "20", f: "json" }));
  const dfs = fields.filter(f => f.type === "esriFieldTypeDate").map(f => f.name);
  ((rows.features) || []).forEach(x => log("P.ROW." + l.id, Object.fromEntries(Object.entries(x.attributes).filter(([k, v]) => v !== null && v !== "" && !/^(GlobalID|Shape|CreationDate|Creator|EditDate|Editor)/.test(k)).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 90) : (dfs.includes(k) ? iso(v) : v)]))));
  const kr = await J(`${A}/${l.id}/query?` + new URLSearchParams({ where: "1=1", outFields: "*", returnGeometry: "false", geometry: env, geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", resultRecordCount: "30", f: "json" }));
  ((kr.features) || []).slice(0, 30).forEach(x => log("P.KONAROW." + l.id, Object.fromEntries(Object.entries(x.attributes).filter(([k, v]) => v !== null && v !== "" && !/^(GlobalID|Shape|CreationDate|Creator|EditDate|Editor)/.test(k)).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 90) : (dfs.includes(k) ? iso(v) : v)]))));
}
