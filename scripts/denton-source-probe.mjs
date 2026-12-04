const UA = "HomeSignal-source-recon/1.0 (+https://jodytracks.com)";
const log = (tag, o) => console.log(tag, typeof o === "string" ? o : JSON.stringify(o));
const jar = {};
async function req(url, opts = {}, hops = 0) {
  const h = { "User-Agent": UA, ...(opts.headers || {}) };
  const host = new URL(url).host; const ck = Object.entries(jar[host] || {}).map(([k, v]) => k + "=" + v).join("; "); if (ck) h.Cookie = ck;
  const r = await fetch(url, { ...opts, headers: h, redirect: "manual", signal: AbortSignal.timeout(60000) });
  (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach(c => { const [kv] = c.split(";"); const i = kv.indexOf("="); (jar[host] ||= {})[kv.slice(0, i).trim()] = kv.slice(i + 1); });
  if ([301, 302, 303, 307, 308].includes(r.status) && hops < 8) return req(new URL(r.headers.get("location"), url).href, { headers: opts.headers }, hops + 1);
  return r; }
const text = async (url, opts) => { try { const r = await req(url, opts); return { status: r.status, ct: r.headers.get("content-type"), body: await r.text(), url: r.url }; } catch (e) { return { status: 0, err: String(e).slice(0, 160), body: "" }; } };
const BASE = "https://records.hawaiicounty.gov/weblink";
const pg = await text(`${BASE}/Browse.aspx?dbid=1&startid=24977&cr=1`);
console.log("HTML>>>" + pg.body.replace(/\r?\n/g, "\n"));
log("COOKIES", jar["records.hawaiicounty.gov"]);
const scripts = [...pg.body.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
log("SCRIPTS", scripts);
for (const s of scripts.slice(0, 14)) {
  const u = new URL(s, pg.url).href; const r = await text(u);
  const hits = [...r.body.matchAll(/.{0,100}(GetFolderListing\w*|FolderBrowserService|\/api\/[A-Za-z/]+|getNewListing|Authorization|X-CSRF|__RequestVerification)[^;]{0,200}/g)].slice(0, 6).map(m => m[0].replace(/\s+/g, " "));
  log("JS", { u: s, len: r.body.length, hits });
}
