// READ-ONLY recon pass 6: anonymous WebLink listing + downloads. Throwaway.
import { execSync } from "node:child_process"; import { writeFileSync, mkdirSync, statSync } from "node:fs";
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
const BASE = "https://records.hawaiicounty.gov/weblink"; const REPO = "PublicDocuments";
const text = async (u, o) => { const r = await req(u, o); return { status: r.status, body: await r.text() }; };
const bin = async (u) => { const r = await req(u); return { status: r.status, ct: r.headers.get("content-type"), cd: r.headers.get("content-disposition"), b: Buffer.from(await r.arrayBuffer()) }; };
await text(`${BASE}/Browse.aspx?dbid=1&startid=24977`);
async function list(id) {
  const r = await text(`${BASE}/FolderListingService.aspx/GetFolderListing2`, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/Browse.aspx?dbid=1&startid=${id}` }, body: JSON.stringify({ repoName: REPO, folderId: id, getNewListing: true, start: 0, end: 500, sortColumn: "", sortAscending: true }) });
  const j = JSON.parse(r.body); return { total: j.data.totalEntries, name: j.data.name, items: (j.data.results || []).map(e => ({ id: e.entryId, name: e.name, ext: e.extension, folder: e.type === 0 && !e.extension, pages: e.data[1], created: e.data[3], modified: e.data[4], mime: e.mediaMimeType })) };
}
mkdirSync("/tmp/dl", { recursive: true });


import { readFileSync } from "node:fs";

const FILES = [["nov", 160702], ["oct", 160271], ["sep", 159395]];
writeFileSync("/tmp/k.py", `import sys,collections,datetime
import openpyxl,warnings
warnings.filterwarnings('ignore')
f,label=sys.argv[1],sys.argv[2]
wb=openpyxl.load_workbook(f,data_only=True); ws=wb.worksheets[0]
rows=list(ws.iter_rows(values_only=True))
hi=0
for i,r in enumerate(rows[:12]):
  if r and r[0]=='PERMITNUMBER': hi=i;break
H=[str(c) if c is not None else '' for c in rows[hi]]
idx={h:i for i,h in enumerate(H) if h}
def g(r,k):
  i=idx.get(k); v=r[i] if i is not None and i<len(r) else None
  return '' if v is None else str(v).strip()
data=[r for r in rows[hi+1:] if r and r[0]]
def zone(r):
  t=g(r,'PARCELNUMBER'); return t[:2]
kona=[r for r in data if g(r,'PARCELNUMBER')[:1]=='7' and g(r,'PARCELNUMBER')[:2] in ('73','74','75','76','77')]
addrk=[r for r in data if g(r,'MAL1').lstrip().startswith(('74-','75-','73-'))]
print(label,'total',len(data),'TMK-zone7(73-77):',len(kona),'MAL1 73-/74-/75-:',len(addrk))
print(label,'TMK prefix counts',dict(collections.Counter(g(r,'PARCELNUMBER')[:2] for r in data).most_common(14)))
cut=datetime.datetime(2026,10,20)
def d(r):
  v=g(r,'ISSUEDATE')[:10]
  try: return datetime.datetime.strptime(v,'%Y-%m-%d')
  except: return None
for r in kona[:60]:
  print('KONA',label,g(r,'PERMITNUMBER'),'|',g(r,'ISSUEDATE')[:10],'|',g(r,'TypeOfUse'),'|',g(r,'ScopeofWork'),'|',g(r,'ProjectType'),'|',g(r,'ProjectClassCategory')[:26],g(r,'ProjectClassCode'),'|occ',g(r,'OccupancyCode'),'|units',g(r,'NumberofUnits'),'|sf',g(r,'MajorFloorAreaSqFt'),'|val',g(r,'VALUATION'),'|',g(r,'PARCELNUMBER')[:12],'|',g(r,'MAL1')[:34])
print(label,'KONA by scope',dict(collections.Counter(g(r,'ScopeofWork') for r in kona)))
print(label,'KONA by TypeOfUse',dict(collections.Counter(g(r,'TypeOfUse') or '(blank)' for r in kona)))
print(label,'KONA by ProjectType',dict(collections.Counter(g(r,'ProjectType') for r in kona)))
print(label,'ISLAND non-residential TypeOfUse sample',[ (g(r,'TypeOfUse'),g(r,'ScopeofWork'),g(r,'ProjectType'),g(r,'VALUATION'),g(r,'MAL1')[:24]) for r in data if g(r,'TypeOfUse') not in ('Single-Family Dwelling','Accessory','','Farm Dwelling','Other')][:14])
print(label,'DATE range',min(d(r) for r in data if d(r)),max(d(r) for r in data if d(r)))
`);
for (const [label, id] of FILES) {
  const d = await bin(`${BASE}/ElectronicFile.aspx?docid=${id}&dbid=1&repo=${REPO}`); const file = `/tmp/dl/${label}.xlsx`; writeFileSync(file, d.b);
  try { execSync("pip install -q openpyxl 2>&1 | tail -1", { timeout: 120000 }); console.log("K>>>" + label + "\n" + execSync(`python3 /tmp/k.py "${file}" ${label} 2>&1`, { timeout: 120000 }).toString().slice(0, 9000)); } catch (e) { console.log("K.ERR " + String(e.stdout || e).slice(0, 1200)); }
}
// TMK join check against the county parcel layer (2024 snapshot) in the org
const P = "https://services1.arcgis.com/C2LPusZs5OXNGFDn/arcgis/rest/services";
const sv = await (await fetch(`${P}/Hilo_Bay_Watershed_Management_Plan_RFP_GIS/FeatureServer/2?f=json`, { headers: { "User-Agent": UA } })).json().catch(() => null);
log("TMK.PARCELLAYER", { name: sv && sv.name, fields: sv && (sv.fields || []).map(f => f.name + ":" + f.type.replace("esriFieldType", "")).join(",") });
for (const tmk of ["750230130000", "810220910000", "150500630000"]) {
  const r = await (await fetch(`${P}/Hilo_Bay_Watershed_Management_Plan_RFP_GIS/FeatureServer/2/query?` + new URLSearchParams({ where: `1=1`, returnCountOnly: "true", f: "json" }), { headers: { "User-Agent": UA } })).json().catch(() => null);
  log("TMK.COUNT", r);
  break;
}
