#!/usr/bin/env node
// Feed discovery recon: enumerate an ArcGIS Online org's public feature services, score each
// layer as a permit/development feed, write a ranked list. READ-ONLY against the publisher.
// Usage: node scripts/feed_recon/arcgis_org.mjs <orgId> <out.json> [--limit N]
// Score (higher = better candidate): point/polygon geometry 2 · a date field 2 · a status-like
// field 2 · a permit-like name or field 1 · newest date within 45 days 3 (within 365 days 1) ·
// records dated in the last 45 days >0 : 2. A license/terms text the layer exposes is RECORDED
// (copyrightText, licenseInfo, accessInformation); it never gates the score.
import { writeFileSync } from 'node:fs';

export const DAY = 86400000;
const NAME_RE = /permit|plan|zoning|subdivision|land.?use|development|construction|building|inspection|application|case/i;
const STATUS_RE = /status|stage|state|disposition|result|outcome/i;
export const SURVEY_RE = /survey|form_|_form|feedback|site visit|damage assessment|results$/i;
const DATE_TYPES = new Set(['esriFieldTypeDate', 'esriFieldTypeDateOnly']);

export function scoreLayer(l, now = Date.now()) {
  let s = 0; const why = [];
  if (SURVEY_RE.test(l.name) || SURVEY_RE.test(l.service || '')) return { score: 0, why: ['survey/form layer, not a feed'] };
  if (['esriGeometryPoint', 'esriGeometryPolygon'].includes(l.geometryType)) { s += 2; why.push('geometry'); }
  if (l.dateFields.length) { s += 2; why.push('date field'); }
  if (l.statusFields.length) { s += 2; why.push('status field'); }
  if (NAME_RE.test(l.name) || l.dateFields.some((f) => NAME_RE.test(f))) { s += 1; why.push('permit-like name'); }
  if (l.newestMs) {
    const age = (now - l.newestMs) / DAY;
    if (age <= 45) { s += 3; why.push('newest <=45d'); } else if (age <= 365) { s += 1; why.push('newest <=365d'); }
  }
  if (l.recent45 > 0) { s += 2; why.push('records in last 45d'); }
  return { score: s, why };
}

async function j(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'feed-recon/1' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      if (d.error) throw new Error(d.error.message || 'arcgis error');
      return d;
    } catch (e) { if (i === tries - 1) return { _error: String(e.message || e) }; await new Promise((x) => setTimeout(x, 1000 * (i + 1))); }
  }
}

export async function listServices(orgId, limit) {
  const out = [];
  for (let start = 1; start > 0 && out.length < limit;) {
    const q = encodeURIComponent(`orgid:${orgId} AND type:"Feature Service"`);
    const d = await j(`https://www.arcgis.com/sharing/rest/search?q=${q}&num=100&start=${start}&f=json`);
    if (d._error) throw new Error('search failed: ' + d._error);
    out.push(...d.results);
    start = d.nextStart > 0 ? d.nextStart : -1;
  }
  return out.slice(0, limit);
}

async function probeLayer(svcUrl, svc, meta) {
  const d = await j(`${svcUrl}/${meta.id}?f=json`);
  if (d._error) return { service: svc.title, url: `${svcUrl}/${meta.id}`, name: meta.name, error: d._error, score: -1, why: [] };
  const fields = d.fields || [];
  const l = {
    service: svc.title, itemId: svc.id, url: `${svcUrl}/${meta.id}`, name: d.name || meta.name,
    geometryType: d.geometryType || null,
    dateFields: fields.filter((f) => DATE_TYPES.has(f.type)).map((f) => f.name),
    statusFields: fields.filter((f) => STATUS_RE.test(f.name) || STATUS_RE.test(f.alias || '')).map((f) => f.name),
    newestMs: null, recent45: null,
  };
  l.license = { copyrightText: d.copyrightText || null, itemLicenseInfo: svc.licenseInfo || null, accessInformation: svc.accessInformation || null };
  if (l.dateFields.length) {
    const f = l.dateFields[0];
    const today = new Date().toISOString().slice(0, 10);
    const stat = await j(`${l.url}/query?where=${encodeURIComponent(`${f} <= DATE '${today}'`)}&outStatistics=${encodeURIComponent(JSON.stringify([{ statisticType: 'max', onStatisticField: f, outStatisticFieldName: 'mx' }]))}&f=json`);
    l.newestMs = stat.features?.[0]?.attributes?.mx ?? null;
    const since = new Date(Date.now() - 45 * DAY).toISOString().slice(0, 10);
    const cnt = await j(`${l.url}/query?where=${encodeURIComponent(`${f} >= DATE '${since}' AND ${f} <= DATE '${today}'`)}&returnCountOnly=true&f=json`);
    l.recent45 = typeof cnt.count === 'number' ? cnt.count : null;
    l.dateFieldUsed = f;
  }
  l.newest = l.newestMs ? new Date(l.newestMs).toISOString().slice(0, 10) : null;
  Object.assign(l, scoreLayer(l));
  return l;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [orgId, outPath] = process.argv.slice(2);
  const li = process.argv.indexOf('--limit'); const limit = li > 0 ? Number(process.argv[li + 1]) : 500;
  if (!orgId || !outPath) { console.error('usage: arcgis_org.mjs <orgId> <out.json> [--limit N]'); process.exit(2); }
  const services = await listServices(orgId, limit);
  const rows = []; let failed = 0;
  for (const svc of services) {
    const url = svc.url; if (!url) { failed++; continue; }
    const d = await j(`${url}?f=json`);
    if (d._error) { failed++; rows.push({ service: svc.title, url, error: d._error, score: -1, why: [] }); continue; }
    for (const meta of d.layers || []) rows.push(await probeLayer(url, svc, meta));
  }
  rows.sort((a, b) => b.score - a.score);
  const res = { orgId, generated: new Date().toISOString(), services: services.length, layers: rows.length, failed, ranked: rows };
  writeFileSync(outPath, JSON.stringify(res, null, 1));
  console.log(`services ${services.length} · layers ${rows.length} · failed ${failed}`);
  for (const r of rows.slice(0, 25)) console.log(`${r.score}\t${r.newest || '-'}\t${r.recent45 ?? '-'}\t${r.service} / ${r.name}\t${r.url}`);
}
