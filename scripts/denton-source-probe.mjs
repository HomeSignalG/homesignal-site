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
const targets = [["PERMITS_ISSUED/2026", 153372], ["PERMITS_ISSUED/2025", 144356], ["PERMITS_ISSUED/2024", 127465], ["METRICS/2025", 153395], ["METRICS/2024", 145961], ["METRICS/2023", 143142], ["METRICS/root", 143133], ["PERMITS_ISSUED/root", 24977]];
const lists = {};
for (const [name, id] of targets) { try { const L = await list(id); lists[name] = L; log("F." + name, { folder: L.name, total: L.total, n: L.items.length }); L.items.forEach(it => log("F." + name + ".E", it)); } catch (e) { log("F." + name, "ERR " + String(e).slice(0, 150)); } }
// newest 3 files per branch
const pick = (L) => (L ? L.items.filter(i => !i.folder) : []).sort((a, b) => Date.parse(b.modified) - Date.parse(a.modified) || Date.parse(b.created) - Date.parse(a.created));
const newest = { "PERMITS_ISSUED": pick(lists["PERMITS_ISSUED/2026"]).slice(0, 3), "METRICS": pick(lists["METRICS/root"]).slice(0, 3) };
if (!newest.PERMITS_ISSUED.length) newest.PERMITS_ISSUED = pick(lists["PERMITS_ISSUED/2025"]).slice(0, 3);
for (const [br, files] of Object.entries(newest)) {
  let k = 0; for (const f of files) { k++;
    const d = await bin(`${BASE}/ElectronicFile.aspx?docid=${f.id}&dbid=1&repo=${REPO}`);
    log(`D.${br}.${k}`, { name: f.name, ext: f.ext, created: f.created, modified: f.modified, status: d.status, ct: d.ct, cd: d.cd && d.cd.slice(0, 90), size: d.b.length, magic: d.b.slice(0, 6).toString("latin1").replace(/[^\x20-\x7e]/g, ".") });
    if (d.status !== 200 || d.b.length < 500 || /html/i.test(d.ct || "")) continue;
    const file = `/tmp/dl/${br}_${k}`; writeFileSync(file, d.b);
    const t = execSync(`file -b "${file}"`).toString().trim(); log(`P.${br}.${k}.TYPE`, t.slice(0, 100));
    try {
      if (/PDF/i.test(t)) {
        const tx = execSync(`pdftotext -layout "${file}" - 2>&1 | head -80`, { timeout: 60000 }).toString();
        log(`P.${br}.${k}.PDFTEXT`, { chars: tx.length, text: tx.slice(0, 3500) });
        if (tx.replace(/\s/g, "").length < 40) {
          log(`P.${br}.${k}.PDFINFO`, execSync(`pdfimages -list "${file}" 2>&1 | head -6; pdffonts "${file}" 2>&1 | head -4`).toString());
          try { execSync("pip install -q pypdf 2>&1 | tail -1", { timeout: 90000 }); const o = execSync(`python3 -c "import pypdf,sys;r=pypdf.PdfReader(sys.argv[1]);print(len(r.pages));print(''.join((p.extract_text() or '') for p in r.pages)[:2500])" "${file}"`).toString(); log(`P.${br}.${k}.PYPDF`, o.slice(0, 2600)); } catch (e) { log(`P.${br}.${k}.PYPDFERR`, String(e).slice(0, 150)); }
          if (br === "METRICS" && k === 1) { try { execSync("sudo apt-get install -y -q tesseract-ocr poppler-utils >/dev/null 2>&1", { timeout: 170000 }); execSync(`pdftoppm -r 150 -png "${file}" /tmp/dl/m1`); const o = execSync(`for p in /tmp/dl/m1*.png; do tesseract "$p" - 2>/dev/null; done | head -90`, { timeout: 170000 }).toString(); log(`P.${br}.${k}.OCR`, o.slice(0, 4500)); } catch (e) { log(`P.${br}.${k}.OCRERR`, String(e).slice(0, 200)); } }
        }
      } else if (/Excel|Composite|Zip|OOXML/i.test(t)) {
        execSync("pip install -q openpyxl xlrd 2>&1 | tail -1", { timeout: 120000 });
        writeFileSync("/tmp/x.py", `import sys\nf=sys.argv[1]\ntry:\n  import openpyxl\n  wb=openpyxl.load_workbook(f,read_only=True,data_only=True)\n  for ws in wb.worksheets[:4]:\n    print('SHEET',ws.title,ws.max_row,ws.max_column)\n    for i,r in enumerate(ws.iter_rows(values_only=True)):\n      if i>=10:break\n      print([str(c)[:28] if c is not None else None for c in r][:18])\nexcept Exception as e:\n  import xlrd\n  wb=xlrd.open_workbook(f)\n  for ws in wb.sheets()[:4]:\n    print('SHEET',ws.name,ws.nrows,ws.ncols)\n    for i in range(min(10,ws.nrows)): print([str(c)[:28] for c in ws.row_values(i)][:18])\n`);
        log(`P.${br}.${k}.SHEETS`, execSync(`python3 /tmp/x.py "${file}"`, { timeout: 120000 }).toString().slice(0, 4500));
      } else log(`P.${br}.${k}.HEAD`, execSync(`head -c 2500 "${file}"`).toString());
    } catch (e) { log(`P.${br}.${k}.ERR`, String(e).slice(0, 220)); }
  }
}
