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
const FILES = [["Nov extract", 160702], ["Oct extract", 160271], ["Sep extract", 159395]];
writeFileSync("/tmp/x.py", `import sys,collections,zipfile,re
f=sys.argv[1]
z=zipfile.ZipFile(f)
print('ZIPNAMES',[n for n in z.namelist()][:12])
try:
  import openpyxl
  wb=openpyxl.load_workbook(f,data_only=True)
  for ws in wb.worksheets[:4]:
    print('SHEET',ws.title,ws.max_row,ws.max_column)
    rows=list(ws.iter_rows(values_only=True))
    for r in rows[:7]: print([str(c)[:34] if c is not None else None for c in r][:22])
    hdr=None
    for ri,r in enumerate(rows[:12]):
      if sum(1 for c in r if c not in (None,''))>=4: hdr=ri;break
    if hdr is None: continue
    H=[str(c) if c is not None else '' for c in rows[hdr]]
    print('HEADER',hdr,H)
    body=rows[hdr+1:]
    for i,h in enumerate(H):
      vals=[r[i] for r in body if i<len(r) and r[i] not in (None,'')]
      c=collections.Counter(str(v)[:45] for v in vals)
      if vals and len(c)<=30: print('DISTINCT',h,len(vals),dict(c.most_common(14)))
      elif vals: print('COL',h,len(vals),'e.g.',[str(v)[:40] for v in vals[:3]])
except Exception as e:
  print('OPENPYXL_ERR',repr(e)[:300])
`);
for (const [label, id] of FILES) {
  const d = await bin(`${BASE}/ElectronicFile.aspx?docid=${id}&dbid=1&repo=${REPO}`); const file = `/tmp/dl/${label.replace(/ /g, "_")}.xlsx`; writeFileSync(file, d.b);
  try { execSync("pip install -q openpyxl 2>&1 | tail -1", { timeout: 120000 }); log("X." + label, execSync(`python3 /tmp/x.py "${file}" 2>&1`, { timeout: 120000 }).toString().slice(0, 7000)); } catch (e) { log("X." + label + ".ERR", String(e.stdout || e).slice(0, 1500)); }
}
