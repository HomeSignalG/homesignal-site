// Shared by the chip-population tests: loads the SHIPPED Map 1 modules and the chip module the way the browser does,
// and rebuilds the reader payloads from the stored row shapes in test/fixtures/zip-chip-health/zips-2026-12-03.json.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const NOW = Date.parse('2026-12-03T17:00:00Z');
export function loadModules() {
  globalThis.window = globalThis; globalThis.HS = {}; globalThis.document = undefined;
  ['project-type.js', 'residential-qualify.js', 'map.js', 'n5-radius.js', 'zip-authoritative.js', 'data.js', 'acq-zip-chip-health.js']
    .forEach((f) => new Function('window', 'document', readFileSync(join(root, 'lib', f), 'utf8'))(globalThis, undefined));
  return globalThis.HS;
}
export const fixture = JSON.parse(readFileSync(join(root, 'test/fixtures/zip-chip-health/zips-2026-12-03.json'), 'utf8'));
const KEYED = { '48854': ['227403', '227401'] };
export function inputFor(HS, zip, opts = {}) {
  const f = fixture.zips[zip];
  const projects = [], markers = [];
  f.rows.forEach(([reg, status, type, type_raw, name, d, nm], i) => {
    const ref = KEYED[zip] ? 'arcgis:mdot-stip-projects:' + KEYED[zip][i] : 'arcgis:' + reg + ':' + zip + '-' + i;
    projects.push({ name, type, type_raw, status, source_ref: 'https://example.test/' + zip + '/' + i, registry_id: reg, submitted_at: d, project_ref: ref, provenance: null });
    for (let j = 0; j < (nm || 1); j++) markers.push({ project_ref: ref, marker_seq: j + 1, lat: 40 + i / 1000, lng: -100 + j / 1000, marker_rule: 'X' });
  });
  const sites = [];
  Object.entries(f.facilities).forEach(([layer, n]) => { for (let i = 0; i < n; i++) sites.push({ scope: 'point', layer, src: 'EPA FRS · registry 1100' + i, label: 'FACILITY ' + i, lat: 40, lng: -100, record_url: 'https://echo.epa.gov/x', registry_id: '1100' + layer + i, zip_membership: 'member' }); });
  sites.push({ scope: 'area', relevance: 'civic', label: 'County notice', record_url: 'https://example.test/n' });
  const regs = [...new Set(f.rows.map((r) => r[0]))];
  const health = { zip, report: { refreshed_at: opts.refreshedAt || f.refreshed_at, facilities_unavailable: false },
    sources: regs.map((r) => ({ registry_id: r, records: f.rows.filter((x) => x[0] === r).length, failures_48h: (f.failing || []).indexOf(r) !== -1 ? 1 : 0, failure_reason: 'HTTP 500', cadence: null })), failures_without_records: [] };
  const natl = (f.dc || []).map((r) => HS.map1DcSite(r));
  const stamped = f.stamped ? {
    projects: f.stamped.map(([ref, status], i) => ({ name: 'Stamped ' + i, type: 'Utility', type_raw: null, status, source_ref: 'https://example.test/s' + i, registry_id: 'mdot-stip-projects', submitted_at: '2026-09-01', project_ref: ref })),
    markers: f.stamped.map(([ref], i) => ({ project_ref: ref, marker_seq: 1, lat: 42 + i / 1000, lng: -84, marker_rule: 'LEGACY_ROW_POINT' })) } : null;
  return { zip, health, auth: { zip, mode: 'authoritative', status: opts.authStatus || 'boundary_complete', projects, markers },
    report: { zip, status: 'complete', sites, facility_counts: { member: sites.length - 1 } }, national: { sites: natl, complete: opts.nationalComplete !== false },
    stamped: opts.noStamped ? null : stamped, causes: opts.noCauses ? null : ((fixture.causes || {})[zip] || null) };
}
