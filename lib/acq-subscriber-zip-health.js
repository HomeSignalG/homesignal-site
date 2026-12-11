/* Acquisition Dashboard · Tab 2 "Subscriber ZIP Health" (2026-11-19).
   A version-controlled renderer for ONE gated, read-only answer: public.hs_subscriber_zip_health()
   (docs/subscriber-zip-health.sql). ZIPs with a real subscriber are listed first on Feed Intelligence, each with
   its sources, last read, failures, records missing from Map 1, pending posts and email readiness.
   It decides NO eligibility and sends/publishes NOTHING. The one decision made here is the per-ZIP VERDICT
   (HS.subscriberZipVerdict): the worst applicable state wins, and a missing instrument is UNVERIFIED, never fine.
   Every value goes through esc() before it is placed in markup. */
(function () {
  'use strict';
  var HS = (typeof window !== 'undefined') ? (window.HS = window.HS || {}) : (globalThis.HS = globalThis.HS || {});

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function t(v) { var x = v ? Date.parse(v) : NaN; return isNaN(x) ? null : x; }
  function hoursSince(v, now) { var x = t(v); return x === null ? null : (now - x) / 36e5; }
  function ago(v, now) {
    var h = hoursSince(v, now);
    if (h === null) return 'never recorded';
    if (h < 1) return 'under an hour ago';
    if (h < 48) return Math.round(h) + ' h ago';
    return Math.round(h / 24) + ' days ago';
  }

  var REPORT_STALE_HOURS = 72;       // the coverage-state window for a report still on schedule (53 h sweep + margin)
  var ACTIVITY_DAYS = 30;            // "latest development activity" window

  var VERDICTS = {
    FAILED_INGESTION: { label: 'Failed ingestion', tone: 'bad' },
    MISSING_SOURCE_COVERAGE: { label: 'Missing source coverage', tone: 'bad' },
    RECORDS_MISSING_FROM_MAP1: { label: 'Records missing from Map 1', tone: 'bad' },
    UNVERIFIED: { label: 'Unverified coverage', tone: 'warn' },
    NO_NEW_DEVELOPMENT_ACTIVITY: { label: 'No new development activity', tone: 'ok' },
    ACTIVITY_CAPTURED: { label: 'Recent activity captured', tone: 'ok' }
  };

  /**
   * One ZIP's facts (hs_subscriber_zip_health) -> { key, reasons[] }. Worst applicable wins. Pure.
   * "ok" tones still carry the standing note that official-record reconciliation is not automated.
   */
  HS.subscriberZipVerdict = function (z, nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var reasons = [];
    var sources = (z && z.sources) || [];
    var report = z && z.report;

    var failing = sources.filter(function (s) { return num(s.failures_48h) > 0; })
      .map(function (s) { return s.registry_id; })
      .concat(((z && z.failures_without_records) || []).map(function (f) { return f.registry_id; }));
    var repAge = report ? hoursSince(report.refreshed_at, now) : null;
    if (failing.length) reasons.push('Failed read in the last 48 h: ' + failing.join(', '));
    if (report && repAge !== null && repAge > REPORT_STALE_HOURS) reasons.push('ZIP report last refreshed ' + ago(report.refreshed_at, now));
    if (reasons.length) return { key: 'FAILED_INGESTION', reasons: reasons };

    if (!sources.length) return { key: 'MISSING_SOURCE_COVERAGE', reasons: ['No development source has stored a record for this ZIP'] };

    if (num(z.not_in_serving_generation) > 0) {
      return { key: 'RECORDS_MISSING_FROM_MAP1', reasons: [num(z.not_in_serving_generation) + ' recent live record(s) are in no ZIP’s Map 1 (not in the serving generation)'] };
    }

    if (!report) reasons.push('No cached ZIP report');
    else if (report.facilities_unavailable) reasons.push('EPA facility layer unavailable on the last read');
    // A schedule is recorded when the registry row has one OR the reader returned the development-source class rule (53 h / 72 h) with the feeds list.
    var haveRule = ((z && z.feeds_covering) || []).some(function (f) { return f.kind === 'development_source' && f.expected_interval_h != null; });
    sources.forEach(function (s) {
      if (!s.last_seen) reasons.push(s.registry_id + ': no read time recorded');
      if (!s.cadence && !haveRule) reasons.push(s.registry_id + ': expected schedule not recorded in the source registry');
    });
    if (reasons.length) return { key: 'UNVERIFIED', reasons: reasons };

    var newest = sources.map(function (s) { return t(s.newest_filed); }).filter(function (x) { return x !== null; });
    var latest = newest.length ? Math.max.apply(null, newest) : null;
    var recent = latest !== null && (now - latest) / 864e5 <= ACTIVITY_DAYS;
    return { key: recent ? 'ACTIVITY_CAPTURED' : 'NO_NEW_DEVELOPMENT_ACTIVITY', reasons: [] };
  };

  function postsLine(z) {
    var p = z.posts || {};
    var order = ['draft', 'approved', 'published', 'skipped'];
    var bits = order.filter(function (k) { return p[k]; }).map(function (k) { return num(p[k].n) + ' ' + k; });
    return bits.length ? bits.join(' · ') : 'no MAPS posts';
  }

  // Email readiness: states facts only. It never sends and never claims a delivery that is not in email_deliveries.
  function emailLine(z) {
    var e = z.email || {}, subs = num(z.subscribers), pub = num(e.published_posts), dl = num(e.deliveries), dup = num(e.duplicate_deliveries);
    if (dup > 0) return { tone: 'bad', text: dup + ' duplicate delivery row(s) for a published post: investigate before the next send' };
    if (!pub) return { tone: 'warn', text: subs + ' subscriber(s) waiting: no published MAPS post for this ZIP, so no email can go out yet' };
    return { tone: 'ok', text: subs + ' subscriber(s) · ' + pub + ' published post(s) · ' + dl + ' delivery row(s), no duplicates' };
  }


  // ---- ZIP PAGE HEALTH (founder-approved definition, 2026-12-06: docs/zip-page-health-definition.md). ONE decision, here, and nowhere else. ----
  // Labels are the Government Notices workbook's seven. A label never claims more than was measured; nothing is Healthy by default.
  // This is separate from the Live bar (CLAUDE.md Rule #0b), which is about wiring and allows an honest-empty page.
  var STATUS = {
    ERROR: { label: 'Error', tone: 'bad', rank: 0 },
    STALE: { label: 'Stale', tone: 'warn', rank: 1 },
    UNKNOWN: { label: 'Unknown', tone: 'muted', rank: 2 },
    VERIFIED_ZERO: { label: 'Verified zero', tone: 'info', rank: 3 },
    HEALTHY: { label: 'Healthy', tone: 'ok', rank: 4 },
    PAUSED: { label: 'Paused', tone: 'off', rank: 5 },
    NA: { label: 'N/A', tone: 'off', rank: 6 }
  };
  // Every PROVISIONAL value in one place (also listed in docs/zip-page-health-definition.md). Revisit when the freshness SLA is decided.
  // The 53 h / 72 h rule itself is stored in public.source_expected_schedule and arrives with each development feed.
  HS.zipHealthProvisional = {
    development_expected_h: 53, development_stale_h: 72,
    window_local_news_days: 14, window_notices_past_days: 365, window_notices_future_days: 730, window_meetings_days: 730
  };
  function mk(key, detail) { var m = STATUS[key]; return { key: key, label: m.label, tone: m.tone, rank: m.rank, detail: detail || '' }; }

  // One feed -> one workbook label. Government feeds have no per-feed read time (homesignal-ingest#1199), so an active one is UNKNOWN.
  HS.feedStatus = function (f, nowMs) {
    var now = nowMs == null ? Date.now() : nowMs;
    var gov = f.kind === 'government_feed';
    if (gov && f.active === false) return mk('PAUSED', 'The feed is switched off.');
    if (gov) return mk('UNKNOWN', 'No per-feed read time is recorded (homesignal-ingest#1199).' + (f.records == null ? '' : ' ' + num(f.records) + ' row(s) stored.'));
    if (num(f.failures_48h) > 0) return mk('ERROR', f.last_error || 'failed read in the last 48 h');
    // Development sources are read in one ZIP-report refresh (pg_cron rolling sweep): the only per-ZIP read evidence is the report's refreshed_at.
    // app_projects.last_seen_at is when a row's content last changed, never when it was read.
    if (f.zip_report_refreshed_at === undefined) return mk('UNKNOWN', 'The reader does not return the ZIP report refresh time.');
    if (t(f.zip_report_refreshed_at) === null) return mk('UNKNOWN', 'No ZIP report refresh is recorded for this ZIP.');
    var every = f.expected_interval_h, limit = f.stale_after_h;
    if (every == null || limit == null || !isFinite(Number(every)) || !isFinite(Number(limit))) return mk('UNKNOWN', 'No expected schedule is recorded for development sources.');
    var age = hoursSince(f.zip_report_refreshed_at, now);
    if (age > Number(limit)) return mk('STALE', 'ZIP report last refreshed ' + ago(f.zip_report_refreshed_at, now) + '; expected about every ' + Number(every) + ' h, stale after ' + Number(limit) + ' h (provisional).');
    if (f.records === null || f.records === undefined) return mk('UNKNOWN', 'No record count is returned for this source.');
    var read = 'ZIP report refreshed ' + ago(f.zip_report_refreshed_at, now) + ', no failure in 48 h';
    return num(f.records) > 0 ? mk('HEALTHY', read + '; ' + num(f.records) + ' record(s).') : mk('VERIFIED_ZERO', read + '; the source returned nothing for this ZIP.');
  };

  var TILES = [
    { key: 'development', label: 'Development' },
    { key: 'local_news', label: 'Local news' },
    { key: 'meetings', label: 'Government meetings' },
    { key: 'notices', label: 'Government notices' }
  ];
  function tileFeeds(z, key) {
    return ((z && z.feeds_covering) || []).filter(function (f) {
      if (key === 'development') return f.kind === 'development_source';
      if (key === 'meetings') return f.kind === 'government_feed' && f.target_table === 'meetings';
      if (key === 'notices') return f.kind === 'government_feed' && f.target_table === 'alerts';
      return false;
    });
  }
  // One tile -> one label. Worst feed wins (Error, Stale, Unknown, then Healthy / Verified zero). Paused feeds never lower the tile;
  // all paused = Paused; no feeds = N/A; Healthy beside Verified zero shows Healthy. Local news is Unknown until per-ZIP read times exist.
  HS.zipTileStatus = function (z, key, nowMs) {
    if (key === 'local_news') return mk('UNKNOWN', 'No per-ZIP local news read time is recorded.');
    if (!z || !z.feeds_covering) return mk('UNKNOWN', 'The reader did not return the feeds covering this ZIP.');
    var feeds = tileFeeds(z, key);
    if (!feeds.length) return mk('NA', 'No source applies to this ZIP for this tile.');
    var st = feeds.map(function (f) { return HS.feedStatus(f, nowMs); });
    var live = st.filter(function (s) { return s.key !== 'PAUSED'; });
    if (!live.length) return mk('PAUSED', 'All ' + feeds.length + ' feed(s) are switched off.');
    var has = function (k) { return live.some(function (s) { return s.key === k; }); };
    var key2 = has('ERROR') ? 'ERROR' : has('STALE') ? 'STALE' : has('UNKNOWN') ? 'UNKNOWN' : has('HEALTHY') ? 'HEALTHY' : 'VERIFIED_ZERO';
    var n = function (k) { return live.filter(function (s) { return s.key === k; }).length; };
    var parts = ['ERROR', 'STALE', 'UNKNOWN', 'HEALTHY', 'VERIFIED_ZERO'].filter(n).map(function (k) { return n(k) + ' ' + STATUS[k].label.toLowerCase(); });
    return mk(key2, 'Worst of ' + live.length + ' feed(s): ' + parts.join(', ') + (feeds.length > live.length ? '; ' + (feeds.length - live.length) + ' paused' : '') + '.');
  };
  function tilesBlock(z, now) {
    return '<div class="szh-ft"><b>ZIP page tiles</b> <span class="szh-sm">each tile on its own; no overall badge</span><table class="szh-tbl"><tbody>' +
      TILES.map(function (tl) {
        var s = HS.zipTileStatus(z, tl.key, now);
        return '<tr><td>' + esc(tl.label) + '</td><td><span class="szh-st szh-st-' + s.tone + '">' + esc(s.label) + '</span></td><td class="szh-sm">' + esc(s.detail) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  HS.sortFeeds = function (list, nowMs) {
    return (list || []).map(function (f) { return { f: f, s: HS.feedStatus(f, nowMs) }; })
      .sort(function (a, b) { return a.s.rank - b.s.rank || (a.f.kind < b.f.kind ? -1 : a.f.kind > b.f.kind ? 1 : 0) || (String(a.f.name) < String(b.f.name) ? -1 : 1); });
  };
  function day(v) { var x = t(v); return x === null ? '—' : new Date(x).toISOString().slice(0, 10); }
  function feedsTable(z, now) {
    var rows = HS.sortFeeds(z.feeds_covering, now).map(function (e) {
      var f = e.f, s = e.s, gov = f.kind === 'government_feed';
      var type = gov ? 'Government feed' + (f.target_table ? ' · ' + f.target_table : '') : 'Development source';
      var cover = gov ? (f.coverage_level || '—') + (f.community ? ' · ' + f.community : '') : (f.coverage_level || '—') + (f.declared === false ? ' (not in registry coverage)' : '');
      var recs = (f.records === null || f.records === undefined) ? 'not recorded' : String(num(f.records));
      var newest = gov ? (f.newest_item ? day(f.newest_item) : '—') : (f.newest_filed || '—');
      var read = gov ? 'not recorded' : ago(f.zip_report_refreshed_at, now);
      var sched = (!gov && f.expected_interval_h != null) ? Number(f.expected_interval_h) + ' h (rolling refresh)' : 'not recorded';
      var fails = gov ? 'not recorded' : (num(f.failures_48h) > 0 ? f.failures_48h + ' failed · ' + (f.last_error || '') : 'none');
      var active = gov ? (f.active ? 'active' : 'inactive') : '—';
      return '<tr><td title="' + esc(f.category || f.host || '') + '">' + esc(f.name) + (gov && f.host ? '<div class="szh-sm">' + esc(f.host) + '</div>' : '') + '</td><td>' + esc(type) + '</td><td>' + esc(cover) + '</td><td>' +
        esc(recs) + '</td><td>' + esc(newest) + '</td><td>' + esc(read) + '</td><td>' + esc(sched) + '</td><td' + (s.key === 'ERROR' ? ' class="szh-bad"' : '') + '>' + esc(fails) +
        '</td><td>' + esc(active) + '</td><td><span class="szh-st szh-st-' + s.tone + '" title="' + esc(s.detail) + '">' + esc(s.label) + '</span>' +
        (s.detail ? '<div class="szh-sm">' + esc(s.detail) + '</div>' : '') + '</td></tr>';
    }).join('');
    return '<div class="szh-ft"><b>Feeds covering this ZIP</b> <span class="szh-sm">' + esc((z.feeds_covering || []).length) + ' listed, worst status first</span>' +
      '<table class="szh-tbl"><thead><tr><th>Feed / source</th><th>Type</th><th>Coverage</th><th>Records stored</th><th>Newest filed / meeting</th><th>Last read (ZIP report)</th><th>Expected schedule</th><th>Failures (48 h)</th><th>Active</th><th>Status</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="10">No feed is declared for, or has stored anything for, this ZIP.</td></tr>') + '</tbody></table></div>';
  }

  function sourcesTable(z, now) {
    var rows = (z.sources || []).map(function (s) {
      var bad = num(s.failures_48h) > 0;
      return '<tr><td>' + esc(s.registry_id) + '</td><td>' + esc(num(s.records)) + '</td><td>' + esc(s.newest_filed || '—') +
        '</td><td>' + esc(ago(s.last_seen, now)) + '</td><td>' + esc(s.cadence || 'not recorded') + '</td><td' + (bad ? ' class="szh-bad"' : '') + '>' +
        (bad ? esc(s.failures_48h + ' failed · ' + (s.failure_reason || '')) : 'none') + '</td></tr>';
    }).join('');
    (z.failures_without_records || []).forEach(function (f) {
      rows += '<tr><td>' + esc(f.registry_id) + '</td><td>0</td><td>—</td><td>—</td><td>not recorded</td><td class="szh-bad">' +
        esc(f.failures_48h + ' failed · ' + (f.reason || '')) + '</td></tr>';
    });
    return '<table class="szh-tbl"><thead><tr><th>Development source</th><th>Records</th><th>Newest filed</th><th>Last read (ZIP report)</th><th>Expected schedule</th><th>Failures (48 h)</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6">No development source has stored a record for this ZIP.</td></tr>') + '</tbody></table>';
  }

  function card(z, now) {
    var v = HS.subscriberZipVerdict(z, now), meta = VERDICTS[v.key];
    var g = z.government || {}, rep = z.report;
    var email = emailLine(z);
    var live = num(z.recent_live_records);
    var map1 = live + ' recent live record(s): ' + num(z.drawn_on_map1) + ' drawn on this ZIP’s Map 1 · ' + num(z.drawn_on_other_zip) +
      ' belong to a neighbouring ZIP’s page · ' + num(z.not_in_serving_generation) + ' in no Map 1 yet';
    return '<div class="szh-card szh-' + meta.tone + '"><div class="szh-head"><strong class="szh-zip">' + esc(z.zip) + '</strong>' +
      '<span class="szh-chip szh-chip-' + meta.tone + '">' + esc(meta.label) + '</span><span class="szh-subs">' + esc(num(z.subscribers)) + ' subscriber(s)</span></div>' +
      // The ZIP's chip population (11-cell strip, PASS / FAIL) is filled in here by lib/acq-zip-chip-health.js: one tile per ZIP, not a second one.
      '<div class="szh-chipslot" data-zip="' + esc(z.zip) + '"><div class="szh-sm">Chip population: reading Map 1 data…</div></div>' +
      (v.reasons.length ? '<ul class="szh-why">' + v.reasons.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      tilesBlock(z, now) + (z.feeds_covering ? feedsTable(z, now) : sourcesTable(z, now)) +
      '<div class="szh-rows">' +
      '<div><b>Map 1</b> ' + esc(map1) + '</div>' +
      '<div><b>ZIP report</b> refreshed ' + esc(rep ? ago(rep.refreshed_at, now) : 'never') + (rep && rep.facilities_unavailable ? ' · EPA layer unavailable' : '') + '</div>' +
      '<div><b>Government feeds</b> ' + esc(num(g.feeds_active)) + ' of ' + esc(num(g.feeds_total)) + ' active on this ZIP’s community chain · newest notice or meeting stored ' + esc(ago(g.newest_item, now)) + (z.feeds_covering ? ' · each feed is listed in the table above' : '') + '</div>' +
      '<div><b>Bluesky MAPS posts</b> ' + esc(postsLine(z)) + '</div>' +
      '<div><b>Email alert</b> <span class="szh-e-' + email.tone + '">' + esc(email.text) + '</span></div>' +
      '<div class="szh-gap"><b>Not instrumented</b> official-record reconciliation against the city’s own system is a one-time check, not a standing one; this card cannot say a source is complete.</div>' +
      '</div></div>';
  }

  var CSS = '.szh{margin:0 0 18px}.szh h3{margin:0 0 4px}.szh-sub{font-size:13px;opacity:.75;margin:0 0 10px}.szh-card{border:1px solid var(--line,#d6d6d6);border-left-width:5px;border-radius:8px;padding:12px 14px;margin:0 0 12px;background:var(--card,#fff)}' +
    '.szh-bad{border-left-color:#c0392b}.szh-warn{border-left-color:#d68910}.szh-ok{border-left-color:#1e8449}.szh-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.szh-zip{font-size:20px}' +
    '.szh-chip{font-size:12px;font-weight:600;padding:2px 8px;border-radius:99px;color:#fff}.szh-chip-bad{background:#c0392b}.szh-chip-warn{background:#b9770e}.szh-chip-ok{background:#1e8449}' +
    '.szh-why{margin:8px 0 0 18px;padding:0;font-size:13px}.szh-tbl{width:100%;border-collapse:collapse;font-size:12.5px;margin:10px 0}.szh-tbl th,.szh-tbl td{text-align:left;padding:4px 8px;border-bottom:1px solid var(--line,#e6e6e6)}' +
    'td.szh-bad{color:#c0392b;font-weight:600}.szh-rows{font-size:13px;display:grid;gap:4px}.szh-rows b{display:inline-block;min-width:130px}.szh-e-bad{color:#c0392b}.szh-e-warn{color:#b9770e}.szh-gap{opacity:.8}' +
    '.szh-ft{margin:10px 0}.szh-sm{font-size:11.5px;opacity:.7;font-weight:400}.szh-st{display:inline-block;font-size:11.5px;font-weight:600;padding:1px 8px;border-radius:99px;color:#fff}' +
    '.szh-st-bad{background:#c0392b}.szh-st-warn{background:#d68910}.szh-st-info{background:#2e6da4}.szh-st-muted{background:#6b7280}.szh-st-off{background:#9ca3af}.szh-st-ok{background:#1e8449}' +
    '@media(max-width:640px){.szh-tbl{display:block;overflow-x:auto}.szh-rows b{display:block;min-width:0}}';

  function shell(inner) {
    return '<style>' + CSS + '</style><h3>Subscriber ZIP Health</h3><p class="szh-sub">ZIPs with a real subscriber, checked end to end. Read-only: nothing here sends an email or publishes a post. Each ZIP page tile (development, local news, meetings, notices) has its own status in the workbook’s labels (Healthy, Stale, Error, Verified zero, Unknown, N/A, Paused). Healthy means the tile has records and a successful recent read; it is a different question from the Live bar, which only asks whether the wiring works. See docs/zip-page-health-definition.md. This is not a standing completeness check against each city’s own system, and a source with no declared coverage cannot be matched to a ZIP here.</p>' + inner;
  }

  // ONE read of hs_subscriber_zip_health per page load, shared by every Tab 2 module that needs the subscriber ZIP list.
  // The function costs about 2 s of database time per call (~600,000 buffer hits) and the signed-in role stops a statement
  // at 8 s. Subscriber ZIP Health and Chip population each made their own call, and the dashboard reloads on every auth
  // event, so one page load put 6-7 calls on the database at once and they all hit the 8 s limit (measured 2026-12-05:
  // 7 POSTs within 1 s at 14:31, six answered 500 after 8.4-9.0 s). The read is kept for 60 s and dropped on any failure,
  // so a failed read is always retried. Promise.resolve() matters: a supabase-js query builder runs its request every time
  // .then is called, so sharing the builder itself would still send one request per caller.
  var SHARED_READ_MS = 60000;
  HS.subscriberZipHealthRead = function (client, now) {
    var t = now == null ? Date.now() : now, c = client.__szhRead;
    if (c && t - c.at < SHARED_READ_MS) return c.p;
    var p = Promise.resolve(client.rpc('hs_subscriber_zip_health'));
    var mine = { at: t, p: p };
    client.__szhRead = mine;
    var drop = function () { if (client.__szhRead === mine) client.__szhRead = null; };
    p.then(function (r) { if (!r || r.error || !r.data) drop(); }, drop);
    return p;
  };

  HS.acqSubscriberZipHealth = {
    esc: esc,
    renderZips: function (answer, now) {
      var zips = (answer && answer.zips) || [];
      if (!zips.length) return shell('<div class="szh-card szh-warn">No real-subscriber ZIPs were returned. That is an unverified state, not an all-clear.</div>');
      return shell(zips.map(function (z) { return card(z, now == null ? Date.now() : now); }).join(''));
    },
    // Prepends one host to the Feed Intelligence tab (the snapshot rewrites that tab's innerHTML, so this is called after each render).
    mount: function (client, tabEl) {
      if (!tabEl || !client || typeof client.rpc !== 'function') return;
      var host = tabEl.querySelector('#szh-host');
      if (!host) { host = document.createElement('div'); host.id = 'szh-host'; host.className = 'szh'; tabEl.insertBefore(host, tabEl.firstChild); }
      host.innerHTML = shell('<div class="szh-sub">Loading subscriber ZIP health…</div>');
      HS.subscriberZipHealthRead(client).then(function (r) {
        if (r.error) { host.innerHTML = shell('<div class="szh-card szh-bad">Could not read subscriber ZIP health (' + esc(r.error.message || 'error') + '). Treat every ZIP as unverified.</div>'); return; }
        host.innerHTML = HS.acqSubscriberZipHealth.renderZips(r.data, Date.now());
        if (HS.acqZipChipHealth && HS.acqZipChipHealth.fillSlots) HS.acqZipChipHealth.fillSlots(host);   // chip results that arrived first
      }, function () { host.innerHTML = shell('<div class="szh-card szh-bad">Could not reach the dashboard service. Treat every ZIP as unverified.</div>'); });
    }
  };
})();
