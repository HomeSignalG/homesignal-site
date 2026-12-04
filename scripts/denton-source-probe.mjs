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

try { execSync("sudo apt-get install -y -q poppler-utils >/dev/null 2>&1", { timeout: 170000 }); } catch {}
const wk = await list(153373); log("F.WEEKLY", { folder: wk.name, total: wk.total }); wk.items.slice(-8).forEach(e => log("F.WEEKLY.E", e));
const FILES = [["Nov extract", 160702, "xlsx"], ["Oct extract", 160271, "xlsx"], ["Sep extract", 159395, "xlsx"], ["Nov Public Projects", 160704, ""], ["Nov Private Projects", 160703, ""], ["Nov Details", 160705, ""]];
let k = 0;
for (const [label, id, ext] of FILES) { k++;
  const variants = [`${BASE}/ElectronicFile.aspx?docid=${id}&dbid=1&repo=${REPO}`, `${BASE}/PDF10/${encodeURIComponent(label)}.pdf?docid=${id}&dbid=1&repo=${REPO}`, `${BASE}/GeneratePDF10.aspx?id=${id}&dbid=1&repo=${REPO}`, `${BASE}/GeneratePDF.aspx?id=${id}&dbid=1&repo=${REPO}`];
  for (const u of variants) {
    let d; try { d = await bin(u); } catch (e) { log("D." + label, { u: u.slice(36, 90), err: String(e).slice(0, 100) }); continue; }
    log("D." + label, { u: u.slice(36, 90), status: d.status, ct: d.ct, cd: d.cd && d.cd.slice(0, 100), size: d.b.length, magic: d.b.slice(0, 6).toString("latin1").replace(/[^\x20-\x7e]/g, ".") });
    if (d.status !== 200 || d.b.length < 800 || /html/i.test(d.ct || "")) continue;
    const file = `/tmp/dl/f${k}`; writeFileSync(file, d.b); const t = execSync(`file -b "${file}"`).toString().trim(); log("P." + label + ".TYPE", t.slice(0, 100));
    try {
      if (/PDF/i.test(t)) log("P." + label + ".PDFTEXT", execSync(`pdftotext -layout -l 3 "${file}" - 2>&1 | head -70`, { timeout: 60000 }).toString().slice(0, 4200));
      else if (/Excel|Composite|Zip|OOXML/i.test(t)) {
        execSync("pip install -q openpyxl xlrd 2>&1 | tail -1", { timeout: 120000 });
        writeFileSync("/tmp/x.py", `import sys,collections\nf=sys.argv[1]\nimport openpyxl\nwb=openpyxl.load_workbook(f,read_only=True,data_only=True)\nfor ws in wb.worksheets[:4]:\n  print('SHEET',ws.title,ws.max_row,ws.max_column)\n  rows=list(ws.iter_rows(values_only=True))\n  for r in rows[:8]: print([str(c)[:30] if c is not None else None for c in r][:20])\n  if len(rows)>1:\n    hdr=[str(c) if c is not None else '' for c in rows[0]]\n    for i,h in enumerate(hdr):\n      vals=[r[i] for r in rows[1:] if i<len(r) and r[i] not in (None,'')]\n      c=collections.Counter(str(v)[:40] for v in vals)\n      if 0<len(c)<=25 and len(vals)>3: print('DISTINCT',h,dict(c.most_common(12)))\n`);
        log("P." + label + ".SHEETS", execSync(`python3 /tmp/x.py "${file}"`, { timeout: 120000 }).toString().slice(0, 6000));
      } else log("P." + label + ".HEAD", execSync(`head -c 1500 "${file}"`).toString());
    } catch (e) { log("P." + label + ".ERR", String(e).slice(0, 220)); }
    break;
  }
}
