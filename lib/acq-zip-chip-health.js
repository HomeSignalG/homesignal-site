/* Acquisition Dashboard · Tab 2 "Chip population" (2026-12-03).
   For every subscriber ZIP: is each of Map 1's 7 Type chips and 4 Stage chips backed by real DEVELOPMENT rows, and which feeds
   are or are not supplying it. EPA facility points are environmental context and never count as a populated development chip.

   ONE TRUTH PATH, NOT A SECOND CLASSIFIER. This file decides nothing about what a record IS:
     population  = HS.zipModeSites  (lib/zip-authoritative.js, the one ZIP-mode admission door Map 1 uses)
     chip        = HS.resolveTrackerMarker (lib/map.js, with lib/project-type.js and the residential gate)
     chip list   = HS.typeFilterKeys and HS.STATUS_LEGEND_ROWS (read at run time, never typed here)
   from the same three reads Map 1 makes (app_zip_projects_markers with p_authoritative:true, map1_dc_zip_members,
   zip_mode_report_sites). It decides only: the cell kind, the freshness word, the expected-gap tier and the cause code.
   Read-only: it writes nothing and sends nothing. Every value goes through esc() before it is placed in markup. */
(function () {
  'use strict';
  var HS = (typeof window !== 'undefined') ? (window.HS = window.HS || {}) : (globalThis.HS = globalThis.HS || {});

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function ms(v) { var x = v ? Date.parse(v) : NaN; return isNaN(x) ? null : x; }
  function hoursSince(v, now) { var x = ms(v); return x === null ? null : (now - x) / 36e5; }
  function ago(v, now) {
    var h = hoursSince(v, now);
    if (h === null) return 'never recorded';
    if (h < 1) return 'under an hour ago';
    if (h < 48) return Math.round(h) + ' h ago';
    return Math.round(h / 24) + ' days ago';
  }

  // ── FRESHNESS (founder-approved 2026-12-03). Nothing else is used: not last_seen_at, last_observed_at, sources or not_complete. ──
  var REFRESH_HOURS = 72, FAILURE_HOURS = 48, RECENT_DAYS = 45;
  HS.ZIP_CHIP_FRESHNESS_WORDING = 'Fresh means: this ZIP’s latest accepted refresh is within 72 h and the source has no failure row for this ZIP in the last 48 h.';

  var CAUSES = {
    A: 'A? No drawn source feeds this chip, and whether any source is declared to cover it is unknown (source_declared_coverage is not applied).',
    B: 'B  not computed: needs declared coverage',
    C: 'C  rows stamped to this ZIP are not drawn on it',
    D: 'D  rows were dropped by the Residential gate',
    E: 'E  every feeding source is stale or failed'
  };

  // HEURISTIC, named as one: a registry id that is a state transport-program list is not a local permit or planning source.
  var STATE_PROGRAM_RE = /(^|-)([a-z]*dot|stip|tip|spms|atrip)(-|$)/i;
  HS.zipChipIsStateProgram = function (id) { return STATE_PROGRAM_RE.test(String(id || '')); };

  // ── The chip list is READ from the registries Map 1 uses. ──
  HS.zipChipKeys = function () {
    var reg = (HS.projectType && HS.projectType.CATEGORY_REGISTRY) || {};
    var core = HS.CORE_TYPE_KEYS || (HS.typeFilterKeys || []).filter(function (k) { return !(reg[k] && reg[k].extra); });
    var types = core.map(function (k) { return { group: 'type', key: k, label: (reg[k] && reg[k].label) || k }; });
    var stages = (HS.STATUS_LEGEND_ROWS || []).filter(function (r) { return r.key !== 'facility'; })
      .map(function (r) { return { group: 'stage', key: r.key, label: r.label }; });
    return types.concat(stages);
  };
  HS.zipChipReady = function () {
    return !!(HS.zipModeSites && HS.zipAuthSiteFromMarker && HS.zipAuthOutcome && HS.resolveTrackerMarker && HS.typeFilterKeys &&
      HS.STATUS_LEGEND_ROWS && HS.map1DcSite && HS.nationalPlaneResult && HS.zipReportSites && HS.MAP1_DC_RPC);
  };

  function frsRid(s) { return (s && s.registry_id != null) ? String(s.registry_id).trim() : ''; }   // the page's own rule
  function baseKey(ref) { return String(ref == null ? '' : ref).replace(/#\d+$/, ''); }            // legacy refs carry #seq, authoritative ones do not

  function planeOf(site) {
    if (site && site.zip_authoritative === true) return 'development';
    if (site && site.record_kind === 'national_project') return 'listing';     // third-party data-centre listing (map1_dc_zip_members)
    if (site && site.scope === 'point') return 'facility';                      // the EPA facility plane
    return 'other';                                                             // area notices: listed under the map, never pins (development-map.html:1685-1693)
  }
  function chipOf(m) {
    var types = HS.CORE_TYPE_KEYS || HS.typeFilterKeys || [], c = (m && m.categories) || [], i;
    for (i = 0; i < c.length; i++) if (types.indexOf(c[i]) !== -1) return c[i];
    return null;
  }
  function registryOf(site) { return site.src || site.source_name || site.registry_id || ''; }

  /** Everything Map 1 draws for the ZIP, tagged by plane and classified by the shipped resolver. Pure. */
  HS.zipChipSites = function (input) {
    var natl = (input && input.national && input.national.sites) || [];
    var sites = HS.zipModeSites(HS.zipReportSites(input && input.report), input && input.auth, natl, [], []);
    var out = [];
    sites.forEach(function (s) {
      var plane = planeOf(s);
      if (plane === 'other') return;
      var m = HS.resolveTrackerMarker(s, frsRid);
      out.push({ plane: plane, type: chipOf(m), stage: m && m.lifecycle, registry: plane === 'facility' ? 'EPA FRS' : registryOf(s), file_date: s.file_date || null, site: s });
    });
    return out;
  };

  // Build the site Map 1 would build from a stored row, or say why it would not (gate vs no point).
  function buildFromRow(marker, project) {
    if (!marker || typeof marker.lat !== 'number' || typeof marker.lng !== 'number' || !isFinite(marker.lat) || !isFinite(marker.lng)) return { why: 'no_point' };
    var site = HS.zipAuthSiteFromMarker(marker, project);
    return site ? { site: site } : { why: 'gate' };
  }

  /** Rows stamped to this ZIP that Map 1 does NOT draw on it, and projects the Residential gate dropped. Pure. */
  HS.zipChipHiddenRows = function (auth, stamped) {
    var res = { dropped: 0, notDrawn: [], noPoint: 0 };
    var authKeys = {};
    var aProjects = (auth && auth.projects) || [], aMarkers = (auth && auth.markers) || [];
    var firstMarker = {};
    aMarkers.forEach(function (m) { if (m && m.project_ref != null && !firstMarker[m.project_ref]) firstMarker[m.project_ref] = m; });
    aProjects.forEach(function (p) {
      authKeys[baseKey(p.project_ref)] = 1;
      var b = buildFromRow(firstMarker[p.project_ref], p);
      if (b.why === 'gate') res.dropped += 1;
    });
    var sProjects = (stamped && stamped.projects) || [], sMarkers = (stamped && stamped.markers) || [];
    var sFirst = {};
    sMarkers.forEach(function (m) { if (m && m.project_ref != null && !sFirst[m.project_ref]) sFirst[m.project_ref] = m; });
    var seen = {};
    sProjects.forEach(function (p) {
      var k = baseKey(p.project_ref);
      if (authKeys[k] || seen[k]) return;
      seen[k] = 1;
      var b = buildFromRow(sFirst[p.project_ref], p), m = b.site ? HS.resolveTrackerMarker(b.site, frsRid) : null;
      if (b.why === 'no_point') res.noPoint += 1;
      res.notDrawn.push({ key: k, registry: p.registry_id || '', gate: b.why === 'gate', type: m ? chipOf(m) : null, stage: m ? m.lifecycle : null,
        status: p.status || null, created_at: p.created_at || null });
    });
    return res;
  };

  // ── FRESHNESS PER SOURCE, from the existing hs_subscriber_zip_health facts only ──
  function freshness(health, now) {
    var report = health && health.report, age = report ? hoursSince(report.refreshed_at, now) : null;
    var refreshOk = age !== null && age <= REFRESH_HOURS;
    var failing = {};
    ((health && health.sources) || []).forEach(function (s) { if (num(s.failures_48h) > 0) failing[s.registry_id] = s.failure_reason || 'failed read'; });
    ((health && health.failures_without_records) || []).forEach(function (f) { failing[f.registry_id] = f.reason || 'failed read'; });
    return {
      refreshAt: report ? report.refreshed_at : null, refreshAgeH: age, refreshOk: refreshOk,
      check: function (reg) {
        if (!health) return { fresh: false, reason: 'no health facts for this ZIP' };
        if (!refreshOk) return { fresh: false, reason: age === null ? 'no accepted refresh recorded' : 'latest accepted refresh ' + ago(report.refreshed_at, now) };
        if (failing[reg] !== undefined) return { fresh: false, reason: 'failure row in the last 48 h: ' + failing[reg] };
        return { fresh: true, reason: '' };
      }
    };
  }

  // ── EXPECTED GAPS: explicit per-chip rules, in code. A rule can only excuse an EMPTY or FACILITY-ONLY chip, never a STALE one, and never a chip
  // that rows stamped to this ZIP would have fed (those are cause C, a real gap). ctx: { nationalComplete, undrawn: {chipKey: rows} }
  // DELIBERATELY ABSENT: any rule excusing a Type or Stage chip because "a local source exists". Whether a source is meant to supply a chip
  // depends on declared coverage (source_declared_coverage, held for approval), so until it exists those chips stay real gaps (cause A?).
  HS.ZIP_CHIP_GAP_RULES = [
    { id: 'DC_NONE_FOUND', chips: ['datacenter'], applies: function (c, chip) { return c.nationalComplete && !c.undrawn[chip]; },
      why: 'Data-center projects are rare; the national data-center read was complete and returned none for this ZIP.' },
    { id: 'STAGE_UNKNOWN_BY_DESIGN', chips: ['unknown'], applies: function (c, chip) { return !c.undrawn[chip]; },
      why: 'Development connectors state a lifecycle; "Lifecycle unknown" is reached only by a record with no stated stage, so empty is normal.' },
    { id: 'OTHER_CATCHALL', chips: ['other'], applies: function (c, chip) { return !c.undrawn[chip]; },
      why: '"Other project" is the catch-all; empty means every record had a more specific type.' }
  ];
  function gapRule(chipKey, ctx) {
    for (var i = 0; i < HS.ZIP_CHIP_GAP_RULES.length; i++) {
      var r = HS.ZIP_CHIP_GAP_RULES[i];
      if (r.chips.indexOf(chipKey) !== -1 && r.applies(ctx, chipKey)) return r;
    }
    return null;
  }

  // PASS = all chips BACKED (the strict headline). PASS_EXPECTED_GAPS = every non-backed chip is an EMPTY or FACILITY-ONLY chip that an
  // explicit rule above excuses; a STALE chip is never excused. A ZIP whose map area is not measured cannot pass.
  HS.zipChipTier = function (cells, authOutcome) {
    if (authOutcome !== 'complete') return 'FAIL';
    var backed = cells.filter(function (c) { return c.kind === 'BACKED'; }).length;
    if (backed === cells.length) return 'PASS';
    return cells.every(function (c) { return c.kind === 'BACKED' || (c.kind !== 'STALE' && !!c.gap); }) ? 'PASS_EXPECTED_GAPS' : 'FAIL';
  };

  /**
   * The ZIP's 11 cells, its tier and its causes. Pure.
   * input: { zip, health, auth, report, national:{sites, complete}, stamped?, causes? }   (see mount() for where each comes from)
   */
  HS.zipChipCells = function (input, nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var keys = HS.zipChipKeys(), items = HS.zipChipSites(input);
    var fr = freshness(input.health, now);
    var hidden = HS.zipChipHiddenRows(input.auth, input.stamped);
    var causes = input.causes || null;

    var devItems = items.filter(function (i) { return i.plane === 'development' || i.plane === 'listing'; });
    var facItems = items.filter(function (i) { return i.plane === 'facility'; });
    var undrawn = {};
    hidden.notDrawn.forEach(function (r) { if (r.type) undrawn[r.type] = (undrawn[r.type] || 0) + 1; if (r.stage) undrawn[r.stage] = (undrawn[r.stage] || 0) + 1; });
    var stampedNotDrawn = hidden.notDrawn.length;
    var ctx = { nationalComplete: !!(input.national && input.national.complete), undrawn: undrawn };

    var cells = keys.map(function (k) {
      var mine = devItems.filter(function (i) { return i[k.group] === k.key; });
      var fac = facItems.filter(function (i) { return i[k.group] === k.key; });
      var regs = {}, newest = null, recent = 0, future = 0, undated = 0;
      mine.forEach(function (i) {
        regs[i.registry] = (regs[i.registry] || 0) + 1;
        var d = ms(i.file_date);
        if (d === null) undated += 1;
        else if (d > now) future += 1;
        else { if (newest === null || d > newest) newest = d; if ((now - d) / 864e5 <= RECENT_DAYS) recent += 1; }
      });
      var feeders = Object.keys(regs).sort().map(function (reg) {
        var f = reg === 'listing' ? { fresh: true, reason: '' } : fr.check(reg);
        return { registry: reg, rows: regs[reg], fresh: f.fresh, reason: f.reason };
      });
      var listingOnly = mine.length > 0 && mine.every(function (i) { return i.plane === 'listing'; });
      var kind;
      if (mine.length) kind = (mine.some(function (i) { return i.plane === 'listing'; }) || feeders.some(function (f) { return f.fresh; })) ? 'BACKED' : 'STALE';
      else if (fac.length) kind = 'FACILITY_ONLY';
      else kind = 'EMPTY';

      var cell = { group: k.group, key: k.key, label: k.label, kind: kind, count: mine.length, facilityCount: fac.length, feeders: feeders, listingOnly: listingOnly,
        newestFiled: newest === null ? null : new Date(newest).toISOString().slice(0, 10), recent45: recent, futureDated: future, undated: undated, causes: [], gap: null };

      if (kind !== 'BACKED') {
        if (kind === 'STALE') cell.causes.push({ code: 'E', text: CAUSES.E + ' (' + feeders.map(function (f) { return f.registry + ': ' + f.reason; }).join('; ') + ')' });
        var cRows = hidden.notDrawn.filter(function (r) { return r[k.group] === k.key; });
        if (cRows.length) cell.causes.push({ code: 'C', text: CAUSES.C + ': ' + cRows.length + ' would land here (' + causeSplit(cRows, causes) + ')' });
        if (k.key === 'residential' && hidden.dropped > 0) cell.causes.push({ code: 'D', text: CAUSES.D + ': ' + hidden.dropped + ' in this ZIP’s drawn set (lib/residential-qualify.js)' });
        if (!cell.causes.length) cell.causes.push({ code: 'A', text: CAUSES.A });
        if (kind === 'EMPTY' || kind === 'FACILITY_ONLY') {
          var r = gapRule(k.key, ctx);
          if (r) cell.gap = { id: r.id, why: r.why };
        }
      }
      return cell;
    });

    var backed = cells.filter(function (c) { return c.kind === 'BACKED'; }).length;
    var authOutcome = HS.zipAuthOutcome(input.auth);
    var tier = HS.zipChipTier(cells, authOutcome);
    return { zip: input.zip, tier: tier, backed: backed, total: cells.length, cells: cells, authOutcome: authOutcome, refreshAt: fr.refreshAt,
      dropped: hidden.dropped, notDrawn: stampedNotDrawn, readerPresent: !!causes, stampedLoaded: !!input.stamped,
      scheduleCount: ((input.health && input.health.sources) || []).filter(function (s) { return !!s.cadence; }).length,
      sourceCount: ((input.health && input.health.sources) || []).length };
  };

  function causeSplit(rows, causes) {
    if (!causes) return 'drawn on a neighbouring ZIP or in no map: the row-cause reader is not applied, so this cannot be split';
    var where = {};
    ((causes.nowhere) || []).forEach(function (n) { where[n.source_key] = n; });
    var late = 0, unres = 0, unexpl = 0, elsewhere = 0;
    rows.forEach(function (r) {
      var n = where[r.key];
      if (!n) elsewhere += 1;
      else if (n.reason) unres += 1;
      else if (n.created_after_cutoff) late += 1;
      else unexpl += 1;
    });
    return elsewhere + ' drawn on a neighbouring ZIP, ' + late + ' newer than the serving generation, ' + unres + ' unresolved by it, ' + unexpl + ' unexplained';
  }

  /** Scorecard over all ZIPs: strict PASS, PASS with expected gaps, FAIL, plus cell totals. Pure. */
  HS.zipChipScore = function (results) {
    var s = { zips: results.length, pass: 0, expected: 0, fail: 0, cells: { BACKED: 0, STALE: 0, FACILITY_ONLY: 0, EMPTY: 0 }, expectedGapCells: 0 };
    results.forEach(function (r) {
      if (r.tier === 'PASS') s.pass += 1; else if (r.tier === 'PASS_EXPECTED_GAPS') s.expected += 1; else s.fail += 1;
      r.cells.forEach(function (c) { s.cells[c.kind] += 1; if (c.gap) s.expectedGapCells += 1; });
    });
    return s;
  };
  HS.zipChipSort = function (results) {
    var rank = { FAIL: 0, PASS_EXPECTED_GAPS: 1, PASS: 2 };
    return results.slice().sort(function (a, b) { return rank[a.tier] - rank[b.tier] || (a.backed - b.backed) || (a.zip < b.zip ? -1 : 1); });
  };

  /** One row per source across all ZIPs: ZIPs it backs, ZIPs where it has stamped rows but draws nothing, freshness. Pure. */
  HS.zipChipFeeds = function (results, healthByZip, now) {
    var by = {};
    function ent(reg) { return by[reg] || (by[reg] = { registry: reg, backs: {}, stampedNoDraw: {}, fresh: {}, stale: {}, cadence: false }); }
    results.forEach(function (r) {
      var h = healthByZip[r.zip], fr = freshness(h, now), drawn = {};
      r.cells.forEach(function (c) { c.feeders.forEach(function (f) { if (f.registry !== 'listing') { drawn[f.registry] = 1; ent(f.registry).backs[r.zip] = 1; } }); });
      ((h && h.sources) || []).forEach(function (s) {
        var e = ent(s.registry_id);
        if (s.cadence) e.cadence = true;
        if (!drawn[s.registry_id]) e.stampedNoDraw[r.zip] = num(s.records);
      });
      Object.keys(by).forEach(function (reg) {
        var inZip = by[reg].backs[r.zip] || by[reg].stampedNoDraw[r.zip] !== undefined || ((h && h.failures_without_records) || []).some(function (f) { return f.registry_id === reg; });
        if (!inZip) return;
        var c = fr.check(reg);
        (c.fresh ? by[reg].fresh : by[reg].stale)[r.zip] = c.reason || 'fresh';
      });
    });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  };

  // ── rendering ──
  var KIND = { BACKED: ['Backed', 'ok'], STALE: ['Stale', 'warn'], FACILITY_ONLY: ['Facility only', 'fac'], EMPTY: ['Empty', 'bad'] };
  var TIER = { PASS: ['PASS', 'ok'], PASS_EXPECTED_GAPS: ['PASS with expected gaps', 'warn'], FAIL: ['FAIL', 'bad'] };
  var CSS = '.zch{margin:0 0 18px}.zch h3{margin:0 0 4px}.zch-sub{font-size:13px;opacity:.78;margin:0 0 10px}.zch-score{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}' +
    '.zch-tile{border:1px solid var(--line,#d6d6d6);border-radius:8px;padding:8px 12px;min-width:120px}.zch-n{font-size:24px;font-weight:700}.zch-l{font-size:12px;opacity:.8}' +
    '.zch-t-bad .zch-n{color:#c0392b}.zch-t-warn .zch-n{color:#b9770e}.zch-t-ok .zch-n{color:#1e8449}' +
    '.zch-rule{font-size:12.5px;border-left:4px solid #6b7280;background:rgba(107,114,128,.08);padding:6px 10px;margin:0 0 10px}' +
    '.zch-zip{border:1px solid var(--line,#d6d6d6);border-left-width:5px;border-radius:8px;margin:0 0 10px;background:var(--card,#fff)}.zch-zip.zch-bad{border-left-color:#c0392b}.zch-zip.zch-warn{border-left-color:#d68910}.zch-zip.zch-ok{border-left-color:#1e8449}' +
    '.zch-zip>summary{cursor:pointer;padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.zch-zipn{font-size:19px;font-weight:700}.zch-pill{font-size:12px;font-weight:600;padding:2px 8px;border-radius:99px;color:#fff}' +
    '.zch-pill-bad{background:#c0392b}.zch-pill-warn{background:#b9770e}.zch-pill-ok{background:#1e8449}.zch-strip{display:flex;gap:4px;flex-wrap:wrap;width:100%}.zch-grp{font-size:11px;opacity:.65;align-self:center;margin:0 4px}' +
    '.zch-cell{border:1px solid var(--line,#d6d6d6);border-radius:6px;padding:3px 6px;font-size:11.5px;min-width:86px;line-height:1.25}.zch-cell b{display:block;font-size:11px}' +
    '.zch-cell-ok{background:rgba(30,132,73,.12);border-color:#1e8449}.zch-cell-warn{background:rgba(214,137,16,.14);border-color:#d68910}.zch-cell-bad{background:rgba(192,57,43,.1);border-color:#c0392b}.zch-cell-fac{background:rgba(110,86,160,.12);border-color:#6e56a0}' +
    '.zch-gap{display:block;font-size:10.5px;opacity:.8}.zch-body{padding:0 12px 12px}.zch-tbl{width:100%;border-collapse:collapse;font-size:12.5px;margin:8px 0}.zch-tbl th,.zch-tbl td{text-align:left;padding:4px 8px;border-bottom:1px solid var(--line,#e6e6e6);vertical-align:top}' +
    '.szh-chipslot{min-height:96px;margin:8px 0}.szh-chipslot .zch-zip{border:0;border-top:1px dashed var(--line,#d6d6d6);border-radius:0;margin:0;background:transparent}.szh-chipslot .zch-zip>summary{padding:8px 0}.zch-lbl{font-size:12px;font-weight:700;opacity:.8}.zch-body{padding:0 0 8px}' +
    '.zch-note{font-size:12px;opacity:.8;margin:4px 0}@media(max-width:640px){.zch-tbl{display:block;overflow-x:auto}}';

  function cellHtml(c) {
    var k = KIND[c.kind];
    var gap = c.gap ? '<span class="zch-gap">expected gap: ' + esc(c.gap.id) + '</span>' : '';
    return '<div class="zch-cell zch-cell-' + k[1] + '" title="' + esc(c.label + ': ' + k[0] + (c.gap ? ' (' + c.gap.why + ')' : '')) + '"><b>' + esc(c.label) + '</b>' + esc(k[0]) + ' · ' + esc(c.count) + ' pins' +
      (c.kind === 'FACILITY_ONLY' ? ' (facility ' + esc(c.facilityCount) + ')' : '') + gap + '</div>';
  }
  function detailTable(r, now) {
    var rows = r.cells.map(function (c) {
      var feeders = c.feeders.length ? c.feeders.map(function (f) { return esc(f.registry) + ' (' + esc(f.rows) + ')' + (f.fresh ? '' : ' <b>not fresh: ' + esc(f.reason) + '</b>'); }).join('<br>') : '—';
      var causes = c.causes.length ? c.causes.map(function (x) { return esc(x.text); }).join('<br>') : '—';
      var info = c.count ? 'newest filed ' + esc(c.newestFiled || '—') + ' · ' + esc(c.recent45) + ' in last 45 d' + (c.futureDated ? ' · ' + esc(c.futureDated) + ' future-dated' : '') + (c.undated ? ' · ' + esc(c.undated) + ' undated' : '') : '—';
      return '<tr><td>' + esc(c.label) + '</td><td>' + esc(KIND[c.kind][0]) + '</td><td>' + esc(c.count) + '</td><td>' + feeders + '</td><td>' + info + '</td><td>' + causes +
        (c.gap ? '<div class="zch-gap">' + esc(c.gap.id) + ': ' + esc(c.gap.why) + '</div>' : '') + '</td></tr>';
    }).join('');
    return '<table class="zch-tbl"><thead><tr><th>Chip</th><th>Cell</th><th>Drawn pins</th><th>Feeding sources</th><th>Record dates (information only)</th><th>Cause / expected gap</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="zch-note">ZIP’s latest accepted refresh: ' + esc(r.refreshAt ? ago(r.refreshAt, now) : 'never recorded') + ' · map area: ' + esc(r.authOutcome) +
      ' · stamped here, not drawn here: ' + esc(r.notDrawn) + (r.readerPresent ? '' : ' (row-cause reader not applied: cannot split further)') + ' · dropped by Residential gate: ' + esc(r.dropped) + '</div>';
  }
  function zipHtml(r, now) {
    var t = TIER[r.tier];
    var types = r.cells.filter(function (c) { return c.group === 'type'; }), stages = r.cells.filter(function (c) { return c.group === 'stage'; });
    // One block per ZIP, placed inside that ZIP's Subscriber ZIP Health tile (its header and verdict badge are the tile's own).
    return '<details class="zch-zip zch-' + t[1] + '" data-zip="' + esc(r.zip) + '"><summary><span class="zch-lbl">Chip population</span><span class="zch-pill zch-pill-' + t[1] + '">' + esc(t[0]) + '</span>' +
      '<span>' + esc(r.backed) + ' of ' + esc(r.total) + ' chips backed by development rows</span><div class="zch-strip"><span class="zch-grp">TYPE</span>' + types.map(cellHtml).join('') +
      '<span class="zch-grp">STAGE</span>' + stages.map(cellHtml).join('') + '</div></summary><div class="zch-body">' + detailTable(r, now) + '</div></details>';
  }
  function feedsHtml(feeds) {
    var rows = feeds.map(function (f) {
      var n = function (o) { return Object.keys(o).length; };
      return '<tr><td>' + esc(f.registry) + '</td><td>' + esc(Object.keys(f.backs).join(', ') || '—') + '</td><td>' + esc(Object.keys(f.stampedNoDraw).join(', ') || '—') + '</td><td>' +
        esc(n(f.fresh)) + ' fresh · ' + esc(n(f.stale)) + ' not fresh' + (n(f.stale) ? ' (' + esc(Object.keys(f.stale).map(function (z) { return z + ': ' + f.stale[z]; }).join('; ')) + ')' : '') + '</td><td>' +
        esc(f.cadence ? 'recorded' : 'none recorded') + '</td></tr>';
    }).join('');
    return '<h4>Feeds (subscriber ZIPs only)</h4><table class="zch-tbl"><thead><tr><th>Source</th><th>ZIPs it backs</th><th>ZIPs with its rows stamped but none drawn</th><th>Freshness</th><th>Expected schedule</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5">No source stored or failed a read for these ZIPs.</td></tr>') + '</tbody></table><div class="zch-note">Which ZIPs a source is declared to cover, and whether it covers one and produced zero rows (cause B), is not computed: declared coverage is not applied.</div>';
  }

  HS.acqZipChipHealth = {
    esc: esc,
    renderAll: function (results, healthByZip, now, opts) {
      var s = HS.zipChipScore(results);
      var scheduled = 0, total = 0, seen = {};
      Object.keys(healthByZip).forEach(function (z) { ((healthByZip[z] && healthByZip[z].sources) || []).forEach(function (x) { if (!seen[x.registry_id]) { seen[x.registry_id] = 1; total += 1; if (x.cadence) scheduled += 1; } }); });
      var tile = function (n, l, tone) { return '<div class="zch-tile zch-t-' + tone + '"><div class="zch-n">' + esc(n) + '</div><div class="zch-l">' + esc(l) + '</div></div>'; };
      return '<style>' + CSS + '</style><h3>Chip population</h3><p class="zch-sub">Is every Map 1 chip (7 Type, 4 Stage) backed by real development rows, per subscriber ZIP. EPA facility points are context and never count. ' +
        'Read from the same three reads Map 1 makes and classified by Map 1’s own resolver, so this panel cannot drift from the map. Read-only.</p>' +
        '<div class="zch-score">' + tile(s.pass + ' / ' + s.zips, 'ZIPs PASS (all 11 chips backed)', s.pass === s.zips ? 'ok' : 'bad') + tile(s.expected, 'PASS with expected gaps', 'warn') + tile(s.fail, 'ZIPs FAIL', s.fail ? 'bad' : 'ok') +
        tile(s.cells.BACKED, 'chip cells backed', 'ok') + tile(s.cells.STALE, 'stale', s.cells.STALE ? 'warn' : 'ok') + tile(s.cells.FACILITY_ONLY, 'facility only', 'warn') + tile(s.cells.EMPTY, 'empty (' + s.expectedGapCells + ' expected gaps among non-backed)', 'bad') + '</div>' +
        '<div class="zch-rule"><b>Freshness.</b> ' + esc(HS.ZIP_CHIP_FRESHNESS_WORDING) + ' Sources with an expected schedule recorded: <b>' + esc(scheduled) + ' of ' + esc(total) + '</b>, so lateness against a schedule is not judged. ' +
        'Record filing dates are shown for information only (state program lists carry future or missing dates).</div>' +
        (opts && opts.readerNote ? '<div class="zch-note">' + esc(opts.readerNote) + '</div>' : '') +
        '<div class="zch-sub">Each ZIP’s 11-chip strip and PASS / FAIL line sit inside that ZIP’s own tile under Subscriber ZIP Health, in that list’s order. This block is the summary only.</div>' +
        feedsHtml(HS.zipChipFeeds(results, healthByZip, now));
    },
    // The per-ZIP chip block (strip, PASS / FAIL, folded per-chip detail) for one ZIP's tile.
    blockHtml: function (r, now) { return zipHtml(r, now); },
    state: { results: {}, now: Date.now(), error: null },
    // Fills every Subscriber ZIP Health tile's chip slot from the stored results. Safe to call at any time, from either module, any number of times.
    fillSlots: function (root) {
      var st = HS.acqZipChipHealth.state;
      Array.prototype.forEach.call((root || document).querySelectorAll('.szh-chipslot[data-zip]'), function (el) {
        var r = st.results[el.getAttribute('data-zip')];
        if (r) el.innerHTML = zipHtml(r, st.now);
        else if (st.error) el.innerHTML = '<div class="zch-note">Chip population could not be read: ' + esc(st.error) + '. Treat every chip as unverified.</div>';
      });
    },
    // Reads (all through the signed-in admin client, same RPCs Map 1 calls): per ZIP authoritative markers, legacy-stamped rows, data-centre members, facility sites.
    mount: function (client, tabEl) {
      if (!tabEl || !client || typeof client.rpc !== 'function') return;
      var host = tabEl.querySelector('#zch-host');
      if (!host) { host = document.createElement('div'); host.id = 'zch-host'; host.className = 'zch'; tabEl.insertBefore(host, tabEl.firstChild); }
      var shell = function (inner) { return '<style>' + CSS + '</style><h3>Chip population</h3>' + inner; };
      var st = HS.acqZipChipHealth.state; st.results = {}; st.error = null; st.now = Date.now();
      var fail = function (why) { st.error = why; HS.acqZipChipHealth.fillSlots(tabEl); };
      if (!HS.zipChipReady()) { fail('the Map 1 modules this panel reuses are not loaded'); host.innerHTML = shell('<div class="zch-rule">The Map 1 modules this panel reuses are not loaded, so nothing was judged. Treat every chip as unverified.</div>'); return; }
      host.innerHTML = shell('<p class="zch-sub">Loading subscriber ZIPs…</p>');
      // The same one read Subscriber ZIP Health makes (one call per page load, not one per module).
      (HS.subscriberZipHealthRead ? HS.subscriberZipHealthRead(client) : client.rpc('hs_subscriber_zip_health')).then(function (hr) {
        if (hr.error || !hr.data) { fail('the subscriber ZIP list could not be read'); host.innerHTML = shell('<div class="zch-rule">Could not read the subscriber ZIP list (' + esc(hr.error && hr.error.message || 'no data') + '). Treat every chip as unverified.</div>'); return; }
        var zips = hr.data.zips || [], healthByZip = {}, results = [], done = 0;
        zips.forEach(function (z) { healthByZip[z.zip] = z; });
        var zipList = zips.map(function (z) { return z.zip; });
        function paint(note) {
          // Draw once, when every ZIP has answered: rows sorted as they arrive would reorder and shift the card under the reader.
          if (done < zips.length) { host.innerHTML = shell('<p class="zch-sub">Reading Map 1 data for ' + esc(String(done)) + ' of ' + esc(String(zips.length)) + ' subscriber ZIPs…</p>'); return; }
          host.innerHTML = HS.acqZipChipHealth.renderAll(results, healthByZip, Date.now(), { readerNote: note });
        }
        if (!zips.length) { fail('no subscriber ZIPs were returned'); host.innerHTML = shell('<div class="zch-rule">No real-subscriber ZIPs were returned. That is an unverified state, not an all-clear.</div>'); return; }
        var causesP = client.rpc('hs_zip_chip_causes', { p_zips: zipList }).then(function (r) { return r.error ? null : r.data; }, function () { return null; });
        var note = '';
        causesP.then(function (cd) {
          note = cd ? '' : 'Row-cause reader (hs_zip_chip_causes) is not applied: rows stamped to a ZIP but not drawn on it are counted, not split into "next build", "unresolved" and "unexplained".';
          zips.forEach(function (z) {
            var zip = z.zip;
            var rd = function (p) { return p.then(function (r) { return r.error ? null : r.data; }, function () { return null; }); };
            Promise.all([
              rd(client.rpc('app_zip_projects_markers', { p_zip: zip, p_kind: 'development', p_authoritative: true })),
              rd(client.rpc('app_zip_projects_markers', { p_zip: zip, p_kind: 'development', p_authoritative: false })),
              rd(client.rpc('zip_mode_report_sites', { p_zip: zip })),
              client.rpc(HS.MAP1_DC_RPC, { p_zip: zip }).then(function (r) { return r.error ? { transportError: true } : { http: 200, body: r.data }; }, function () { return { transportError: true }; })
            ]).then(function (v) {
              var outcome = HS.nationalPlaneResult(v[3]);
              var sites = (outcome.records || []).map(HS.map1DcSite).filter(function (s) { return s.zip_membership === 'member'; });
              var cz = cd && cd.zips ? cd.zips[zip] : null;
              var cells = HS.zipChipCells({ zip: zip, health: z, auth: v[0], stamped: v[1], report: v[2], national: { sites: sites, complete: outcome.status === 'ok' && !outcome.truncated }, causes: cz }, Date.now());
              results.push(cells); st.results[zip] = cells; st.now = Date.now();
              HS.acqZipChipHealth.fillSlots(tabEl);   // this ZIP's tile gets its chip strip as soon as its own reads are in
              done += 1; paint(note);
            });
          });
        });
      }, function () { fail('the dashboard service could not be reached'); host.innerHTML = shell('<div class="zch-rule">Could not reach the dashboard service. Treat every chip as unverified.</div>'); });
    }
  };
})();
