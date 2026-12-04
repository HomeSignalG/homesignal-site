// READ-ONLY recon pass 7 (plan phase for the monthly extract). Anonymous GET + the WebLink browse call. Throwaway.
import { execSync } from "node:child_process"; import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
const UA = "HomeSignal-source-recon/1.0 (+https://jodytracks.com)";
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
const jar = {};
async function req(url, opts = {}, hops = 0, nojar = false) {
  const h = { "User-Agent": UA, ...(opts.headers || {}) };
  const host = new URL(url).host; const ck = nojar ? "" : Object.entries(jar[host] || {}).map(([k, v]) => k + "=" + v).join("; "); if (ck) h.Cookie = ck;
  const r = await fetch(url, { ...opts, headers: h, redirect: "manual", signal: AbortSignal.timeout(90000) });
  if (!nojar) (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach(c => { const [kv] = c.split(";"); const i = kv.indexOf("="); (jar[host] ||= {})[kv.slice(0, i).trim()] = kv.slice(i + 1); });
  if ([301, 302, 303, 307, 308].includes(r.status) && hops < 8) return req(new URL(r.headers.get("location"), url).href, { headers: opts.headers }, hops + 1, nojar);
  return r; }
const T = async (u, o, nojar) => { try { const r = await req(u, o, 0, nojar); return { status: r.status, ct: r.headers.get("content-type"), body: await r.text(), url: r.url }; } catch (e) { return { status: 0, err: String(e).slice(0, 120), body: "" }; } };
const B = async (u, nojar) => { const r = await req(u, {}, 0, nojar); return { status: r.status, ct: r.headers.get("content-type"), cd: r.headers.get("content-disposition"), b: Buffer.from(await r.arrayBuffer()) }; };
const J = async (u) => { const r = await T(u); try { return JSON.parse(r.body); } catch { return { _raw: r.body.slice(0, 200), _status: r.status }; } };
const BASE = "https://records.hawaiicounty.gov/weblink"; const REPO = "PublicDocuments";
await T(`${BASE}/Browse.aspx?dbid=1&startid=24977`);
// does the download need the session cookie?
const nc = await B(`${BASE}/ElectronicFile.aspx?docid=160702&dbid=1&repo=${REPO}`, true);
log("R.NOCOOKIE", { status: nc.status, ct: nc.ct, size: nc.b.length, magic: nc.b.slice(0, 4).toString("latin1").replace(/[^\x20-\x7e]/g, ".") });
// files
const FILES = [["nov", 160702], ["oct", 160271], ["sep", 159395]]; mkdirSync("/tmp/dl", { recursive: true });
for (const [l, id] of FILES) { const d = await B(`${BASE}/ElectronicFile.aspx?docid=${id}&dbid=1&repo=${REPO}`); writeFileSync(`/tmp/dl/${l}.xlsx`, d.b); log("R.FILE", { l, id, status: d.status, size: d.b.length, cd: d.cd && decodeURIComponent(d.cd.split("filename*=UTF-8''")[1] || "").slice(0, 60) }); }
execSync("pip install -q openpyxl 2>&1 | tail -1", { timeout: 120000 });
writeFileSync("/tmp/parse.py", `import sys,json,warnings,datetime
warnings.filterwarnings('ignore')
import openpyxl
out={}
for l in ['nov','oct','sep']:
  wb=openpyxl.load_workbook('/tmp/dl/%s.xlsx'%l,data_only=True); ws=wb.worksheets[0]; rows=list(ws.iter_rows(values_only=True))
  hi=next(i for i,r in enumerate(rows[:12]) if r and r[0]=='PERMITNUMBER')
  H=[str(c).strip() if c is not None else '' for c in rows[hi]]
  rec=None
  for r in rows[:hi]:
    for c in r:
      if c and str(c).startswith('Rec Cnt'): rec=str(c)
  data=[]
  for r in rows[hi+1:]:
    if not r or not r[0]: continue
    d={H[i]:(None if (c is None or str(c).strip()=='') else (c.isoformat() if hasattr(c,'isoformat') else str(c).strip())) for i,c in enumerate(r) if i<len(H) and H[i]}
    data.append(d)
  out[l]={'header':[h for h in H if h],'header_row':hi+1,'rec_cnt':rec,'sheet':ws.title,'rows':data,'first_cell':str(rows[0][0])[:30]}
json.dump(out,open('/tmp/dl/all.json','w'))
`);
execSync("python3 /tmp/parse.py"); const ALL = JSON.parse(readFileSync("/tmp/dl/all.json", "utf8"));
const rowsAll = []; 
for (const l of ["nov", "oct", "sep"]) { const X = ALL[l]; const ds = X.rows.map(r => (r.ISSUEDATE || "").slice(0, 10)).filter(Boolean).sort();
  log("R.MONTH", { l, sheet: X.sheet, header_row: X.header_row, title_cell: X.first_cell, rec_cnt: X.rec_cnt, rows: X.rows.length, min_issue: ds[0], max_issue: ds[ds.length - 1], header: X.header.join(",") });
  const nb = {}; X.header.forEach(h => nb[h] = X.rows.filter(r => r[h] != null).length); log("R.NONBLANK." + l, nb);
  X.rows.forEach(r => rowsAll.push({ ...r, _m: l })); }
// ---- PII ----
const personLike = (s) => s && !/\(|owner|none|llc|inc|corp|co\b|company|construction|builders?|electric|plumbing|solar|roofing|hawaii|county|state|llp|ltd|enterprises|services|contracting|pacific|energy|power|homes|development/i.test(s);
for (const l of ["nov", "oct", "sep"]) { const rs = ALL[l].rows;
  log("R.PII." + l, { OWNERNAME_nonblank: rs.filter(r => r.OWNERNAME).length, OWNERNAME_sample: rs.filter(r => r.OWNERNAME).slice(0, 4).map(r => r.OWNERNAME), CONTRACTOR_nonblank: rs.filter(r => r.CONTRACTOR).length, CONTRACTOR_owner_builder: rs.filter(r => /owner-builder/i.test(r.CONTRACTOR || "")).length, CONTRACTOR_person_like: rs.filter(r => personLike(r.CONTRACTOR)).length, CONTRACTOR_person_sample: rs.filter(r => personLike(r.CONTRACTOR)).slice(0, 4).map(r => r.CONTRACTOR), PLANSBY_nonblank: rs.filter(r => r.PLANSBY).length, PLANSBY_sample: rs.filter(r => r.PLANSBY).slice(0, 3).map(r => r.PLANSBY) }); }
// ---- TMK structure + dedup ----
const parent = (t) => { const d = (t || "").replace(/\D/g, ""); return d.length >= 8 ? "3" + d.slice(0, 8) : null; };
for (const l of ["nov", "oct", "sep"]) { const rs = ALL[l].rows;
  const lens = {}; rs.forEach(r => { const n = (r.PARCELNUMBER || "").replace(/\D/g, "").length; lens[n] = (lens[n] || 0) + 1; });
  const cpr = rs.filter(r => (r.PARCELNUMBER || "").replace(/\D/g, "").slice(8) !== "0000" && (r.PARCELNUMBER || "").replace(/\D/g, "").length === 12).length;
  const key = (r) => [parent(r.PARCELNUMBER), r.ScopeofWork, r.ProjectType, r.ProjectClassCode, r.TypeOfUse, r.VALUATION].join("|");
  const keyLoose = (r) => [parent(r.PARCELNUMBER), r.ScopeofWork, r.ProjectClassCode, (r.ISSUEDATE || "").slice(0, 7)].join("|");
  const g = {}; rs.forEach(r => (g[key(r)] ||= []).push(r)); const g2 = {}; rs.forEach(r => (g2[keyLoose(r)] ||= []).push(r));
  const top = Object.entries(g).sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([k, v]) => ({ k, n: v.length, addr: v[0].MAL1 }));
  log("R.DEDUP." + l, { rows: rs.length, tmk_len_dist: lens, rows_with_cpr_unit: cpr, distinct_parent_tmk: new Set(rs.map(r => parent(r.PARCELNUMBER))).size, distinct_permit_numbers: new Set(rs.map(r => r.PERMITNUMBER)).size, groups_strict: Object.keys(g).length, groups_loose: Object.keys(g2).length, top });
}
// ---- parcel layers ----
const sw = await J("https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer?f=json");
log("J.STATEWIDE", { err: sw._raw || sw.error, layers: (sw.layers || []).filter(l => /parcel/i.test(l.name)).map(l => l.id + ":" + l.name).slice(0, 12) });
const COH = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services/1offMapAssignments_gdb/FeatureServer/2";
const cm = await J(COH + "?f=json"); log("J.COH", { name: cm.name, geom: cm.geometryType, fields: (cm.fields || []).map(f => f.name + ":" + f.type.replace("esriFieldType", "")).join(","), err: cm._raw || cm.error });
const swLayer = (sw.layers || []).find(l => /^parcels?$/i.test(l.name)) || (sw.layers || []).find(l => /parcel/i.test(l.name));
let swMeta = null; if (swLayer) { swMeta = await J(`https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer/${swLayer.id}?f=json`); log("J.SWLAYER", { id: swLayer.id, name: swMeta.name, geom: swMeta.geometryType, fields: (swMeta.fields || []).map(f => f.name + ":" + f.type.replace("esriFieldType", "")).join(","), count: (await J(`https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer/${swLayer.id}/query?where=1%3D1&returnCountOnly=true&f=json`)).count }); }
const tmkField = (meta, re) => ((meta && meta.fields) || []).find(f => re.test(f.name));
const cohF = tmkField(cm, /^tmk/i), swF = tmkField(swMeta, /^tmk/i);
log("J.TMKFIELDS", { coh: cohF && cohF.name, sw: swF && swF.name });
function centroid(rings) { let A = 0, cx = 0, cy = 0; for (const ring of rings) { for (let i = 0, n = ring.length - 1; i < n; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1]; const a = x0 * y1 - x1 * y0; A += a; cx += (x0 + x1) * a; cy += (y0 + y1) * a; } } if (!A) { const p = rings[0][0]; return p; } return [cx / (3 * A), cy / (3 * A)]; }
const allParents = [...new Set(rowsAll.map(r => parent(r.PARCELNUMBER)).filter(Boolean))];
log("J.PARENTS", { unique_parent_tmk_3mo: allParents.length });
async function lookup(base, field, tmks, cohStyle) {
  const found = {};
  for (let i = 0; i < tmks.length; i += 100) {
    const chunk = tmks.slice(i, i + 100); const lst = chunk.map(t => `'${t}'`).join(",");
    const p = new URLSearchParams({ f: "json", where: `${field} IN (${lst})`, outFields: field, returnGeometry: "true", outSR: "4326", maxAllowableOffset: "0.00005", resultRecordCount: "2000" });
    const r = await J(`${base}/query?${p}`);
    if (r.error || r._raw) { log("J.QERR", { base: base.slice(-50), err: JSON.stringify(r.error || r._raw).slice(0, 200) }); continue; }
    for (const f of r.features || []) { const k = String(f.attributes[field]).trim(); if (f.geometry && f.geometry.rings) { const [x, y] = centroid(f.geometry.rings); (found[k] ||= []).push([y, x]); } else (found[k] ||= []).push(null); }
  } return found; }
const results = {};
if (cohF) results.coh = await lookup(COH, cohF.name, allParents, true);
if (swLayer && swF) results.sw = await lookup(`https://geodata.hawaii.gov/arcgis/rest/services/ParcelsZoning/MapServer/${swLayer.id}`, swF.name, allParents, false);
for (const [k, v] of Object.entries(results)) log("J.MATCH." + k, { parents_queried: allParents.length, matched: Object.keys(v).length, rate: +(Object.keys(v).length / allParents.length).toFixed(3), multi_polygon: Object.values(v).filter(a => a.length > 1).length });
// per-month row match with best layer
const best = (results.sw && Object.keys(results.sw).length >= Object.keys(results.coh || {}).length) ? "sw" : "coh";
for (const l of ["nov", "oct", "sep"]) { const rs = ALL[l].rows; const m = rs.filter(r => results[best] && results[best][parent(r.PARCELNUMBER)]).length; log("J.ROWMATCH." + l, { layer: best, rows: rs.length, matched: m, unmatched: rs.length - m, unmatched_sample: rs.filter(r => !(results[best] && results[best][parent(r.PARCELNUMBER)])).slice(0, 6).map(r => [r.PARCELNUMBER, r.MAL1])}); }
// centroids for zone 7x parents (for ZIP polygon test) + compact rows
const out = []; for (const t of allParents) { if (!/^37[2-8]/.test(t)) continue; const c = results[best] && results[best][t]; if (c && c[0]) out.push([t, +c[0][0].toFixed(6), +c[0][1].toFixed(6)]); }
console.log("CENT>>>" + JSON.stringify(out));
for (const r of rowsAll) { const p = parent(r.PARCELNUMBER); if (!p || !/^37[2-8]/.test(p)) continue; console.log("ROW " + JSON.stringify([r._m, r.PERMITNUMBER, (r.ISSUEDATE || "").slice(0, 10), p, r.TypeOfUse, r.ScopeofWork, r.ProjectType, r.ProjectClassCategory, r.ProjectClassCode, r.OccupancyCode, r.NumberofUnits, r.MajorFloorAreaSqFt, r.VALUATION, r.MAL1])); }
// ---- rights ----
for (const u of ["https://records.hawaiicounty.gov/robots.txt", "https://records.hawaiicounty.gov/weblink/Welcome.aspx?dbid=1", "https://www.hawaiicounty.gov/terms-of-use", "https://www.hawaiicounty.gov/website-policies", "https://www.hawaiicounty.gov/our-county/legislative/office-of-the-county-clerk/open-records", "https://hawaii-county-public-works-hawaiicountygis.hub.arcgis.com/pages/about-public-works"]) {
  const r = await T(u); const txt = r.body.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  log("L.PAGE", { u: u.slice(8, 90), status: r.status, len: r.body.length, terms: [...txt.matchAll(/.{0,140}(terms of use|terms and conditions|disclaimer|public domain|copyright|reuse|commercial use|open data|license|licence|may not be|prohibited).{0,180}/gi)].slice(0, 5).map(m => m[0]) });
}
const rb = await T("https://records.hawaiicounty.gov/robots.txt"); log("L.ROBOTS", rb.body.slice(0, 300));
