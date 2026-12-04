// READ-ONLY recon pass 4. GET (and the WebLink browse POST the page itself makes), anonymous only. Throwaway.
import { execSync } from "node:child_process"; import { writeFileSync, mkdirSync } from "node:fs";
const UA = "HomeSignal-source-recon/1.0 (+https://jodytracks.com)";
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
const jar = {};
async function req(url, opts = {}, hops = 0) {
  const h = { "User-Agent": UA, ...(opts.headers || {}) };
  const host = new URL(url).host; const ck = Object.entries(jar[host] || {}).map(([k, v]) => k + "=" + v).join("; "); if (ck) h.Cookie = ck;
  const r = await fetch(url, { ...opts, headers: h, redirect: "manual", signal: AbortSignal.timeout(60000) });
  (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach(c => { const [kv] = c.split(";"); const i = kv.indexOf("="); (jar[host] ||= {})[kv.slice(0, i).trim()] = kv.slice(i + 1); });
  if ([301, 302, 303, 307, 308].includes(r.status) && hops < 8) return req(new URL(r.headers.get("location"), url).href, { headers: opts.headers }, hops + 1);
  return r;
}
const text = async (url, opts) => { try { const r = await req(url, opts); return { status: r.status, ct: r.headers.get("content-type"), body: await r.text(), url: r.url }; } catch (e) { return { status: 0, err: String(e).slice(0, 160), body: "" }; } };
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const BASE = "https://records.hawaiicounty.gov/weblink";
// ---- 1. WebLink: establish anonymous session, read page ----
for (const [name, id] of [["PermitsIssued", 24977], ["PermitMetrics", 143133]]) {
  const first = await text(`${BASE}/Browse.aspx?dbid=1&startid=${id}`);
  const again = await text(`${BASE}/Browse.aspx?dbid=1&startid=${id}&cr=1`);
  log("W1." + name, { s1: first.status, len1: first.body.length, s2: again.status, len2: again.body.length, cookies: Object.keys(jar["records.hawaiicounty.gov"] || {}), text: strip(again.body).slice(0, 500) });
  const html = again.body.length > first.body.length ? again.body : first.body;
  log("W1.JS." + name, { repoName: (html.match(/repoName['":\s=]+['"]?([A-Za-z0-9_ -]+)/) || [])[1], folderListing: [...html.matchAll(/(FolderBrowserService[^"' ]*|GetFolderListing\w*|DocView\.aspx[^"' ]*)/g)].map(m => m[1]).slice(0, 6), version: (html.match(/WebLink\s*(?:Version)?\s*([0-9.]+)/i) || [])[1] });
  if (name === "PermitsIssued") writeFileSync("/tmp/wl_permits.html", html);
}
// ---- 1b. Laserfiche public API (if enabled) ----
for (const u of ["https://records.hawaiicounty.gov/LFRepositoryAPI/v1/Repositories", "https://records.hawaiicounty.gov/LFRepositoryAPI/v2/Repositories", "https://records.hawaiicounty.gov/weblink/api/v1/Repositories"]) {
  const r = await text(u, { headers: { Accept: "application/json" } }); log("W1B.API", { u: u.slice(32), status: r.status, ct: r.ct, body: r.body.slice(0, 300) });
}
// ---- 1c. folder browse JSON (the call WebLink's own page makes) ----
for (const [name, id] of [["PermitsIssued", 24977], ["PermitMetrics", 143133]]) {
  const html = (await text(`${BASE}/Browse.aspx?dbid=1&startid=${id}&cr=1`)).body;
  const repo = (html.match(/repoName['":\s=]+['"]([^'"]+)['"]/) || [])[1] || "";
  for (const ep of ["FolderBrowserService.aspx/GetFolderListing2", "FolderBrowserService.aspx/GetFolderListing"]) {
    const body = JSON.stringify({ repoName: repo, folderId: id, getNewListing: true, start: 0, end: 200, sortColumn: "", sortAscending: true });
    const r = await text(`${BASE}/${ep}`, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/Browse.aspx?dbid=1&startid=${id}&cr=1` }, body });
    log("W1C." + name, { ep, repo, status: r.status, ct: r.ct, len: r.body.length, head: r.body.slice(0, 600) });
    if (r.status === 200 && r.body.includes("data")) { writeFileSync(`/tmp/wl_${name}.json`, r.body); break; }
  }
}
// dump whatever listing JSON we got
for (const name of ["PermitsIssued", "PermitMetrics"]) {
  try { const j = JSON.parse(require_fs(`/tmp/wl_${name}.json`)); const d = (j.data && j.data.results) || (j.d && j.d.results) || j.d || j; log("W1D." + name, JSON.stringify(d).slice(0, 4000)); } catch (e) { log("W1D." + name, "no listing json: " + String(e).slice(0, 80)); }
}
function require_fs(p) { return execSync(`cat ${p}`).toString(); }
