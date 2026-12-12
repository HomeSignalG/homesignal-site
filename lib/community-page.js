// Community ZIP page runtime - THE ONE SHARED IMPLEMENTATION.
//
// Loaded by BOTH the legacy community.html?zip= page and every generated canonical
// page at /community/<zip>/. There is exactly one implementation and one template;
// the build turns them into per-ZIP DOCUMENTS. There are never 12,722 source
// implementations - that is the architecture invariant (CLAUDE.md 0).
//
// Extracted verbatim from community.html`s inline block, with three changes, each
// marked at its site: data-zip identity, robots is build-time authoritative, and the
// SSR block is torn down on hydration.

// DEVELOPMENT & GROWTH TYPE BADGE — the canonical Development Type, displayed, never decided.
// The Type comes from HS.canonicalProjectType (lib/project-type.js): the ONE classifier Map 1
// draws with and MAPS records as evidence.visual.type_key. This renders its structured key and
// the registry's own label. It never reads p.type, p.sowhat, the Impact text or any card prose,
// so a record the source files as "Industrial" that Map 1 draws as a data centre reads DATA
// CENTER here. No canonical Type (or the module absent) → no badge, never a guessed one.
// The "On the record" line below is deliberately untouched: it states the SOURCE's own type.
// ONE badge renderer for every card that shows a canonical Type: it renders a structured
// { typeKey, label } answer and never decides one. No answer → no badge.
HS.typeBadge = function (t) {
  if (!t) return '';
  return '<span class="devtype" data-type-key="' + HS.esc(t.typeKey) + '" style="font-size:10px;'
    + 'letter-spacing:.05em;color:var(--ink-2);background:var(--line-2);border:1px solid var(--line);'
    + 'border-radius:999px;padding:1px 7px;line-height:1.5;white-space:nowrap">' + HS.esc(t.label) + '</span>';
};
// THE PLACE IN A HEADING THAT ALREADY PRINTS THE ZIP. ZIP page names are "<place> (<ZIP>)", so
// "<ZIP> · <name>, <state>" read "99827 · Haines (99827), AK". Only an exact trailing " (<this ZIP>)"
// is removed; any other name is kept as it is. Same rule as scripts/gen_zip_pages.py place_label
// (test/zip-heading-place.test.mjs runs both on one table), so the server-built heading and the
// hydrated one agree.
HS.placeOnly = function (name, zip) {
  var n = name == null ? '' : String(name);
  var tail = ' (' + String(zip) + ')';
  return (n.length > tail.length && n.slice(-tail.length) === tail) ? n.slice(0, -tail.length) : n;
};
HS.devTypeBadge = function (p) {
  var t = (typeof HS.canonicalProjectType === 'function') ? HS.canonicalProjectType(p) : null;
  return HS.typeBadge(t);
};
// FACILITY PRESENTATION HELPERS. Since 2026-09-25 the ZIP page renders no facility list (see
// the What's Changing note below); these stay the one shared rendering of a facility's identity
// and lifecycle for any future surface. The facility's canonical identity, from
// HS.canonicalFacilityType (lib/project-type.js): the SAME facilityIdentity Map 1's pin uses
// (dual data centre / Type overlay per the founder's Overlay-on-Type ruling / plain
// "Regulated facility"). Class field only — never the facility name, never the status:
// the lifecycle beside it (HS.facLifecycleLabel) is a separate dimension; this is what kind
// of record it is.
HS.facTypeBadge = function (f) {
  var t = (typeof HS.canonicalFacilityType === 'function') ? HS.canonicalFacilityType(f) : null;
  return HS.typeBadge(t);
};
// ...and its LIFECYCLE, in the SAME words Map 1 uses (HS.canonicalLifecycle, lib/project-type.js —
// founder decision 2026-09-24: "LIFECYCLE UNKNOWN · INDUSTRIAL"). It reads the row's stored status
// only: an EPA record proves registration, not operation, so a facility whose source states no
// lifecycle ('On file') reads "Lifecycle unknown" — never "Operating", never a raw permit/program
// status, never an inferred "Closed". Module absent → no word (a load failure), never a second
// copy of the vocabulary here.
HS.facLifecycleLabel = function (f) {
  var lc = (typeof HS.canonicalLifecycle === 'function') ? HS.canonicalLifecycle(f) : null;
  return lc ? lc.label : '';
};

HS.onReady(async function () {
  // ZIP identity: the legacy URL carries ?zip=; the generated canonical page at
  // /community/<zip>/ has no query string and declares it as <body data-zip>.
  // Neither is an address, a point or a centroid - it is the ZIP geography key.
  // Resolved by the SHARED helper (shell.js::ensureViewedZip), not a page-local rule:
  // ?zip= on the legacy URL, or the canonical document's path-based <body data-zip>,
  // then the established viewed ZIP. This page's reset is now the BACKUP it was always
  // meant to be — Gate 1 fixed the hydrate that made it load-bearing.
  var zip = HS.ensureViewedZip(document.body.dataset.zip);
  // THIS PAGE IS A ZIP PLACE. Declared FIRST, before any await, so the Viewing control
  // names the ZIP from the first paint — a resident who opens this page is looking at a
  // ZIP Code, never at a saved Address that happens to sit inside it (founder, 2026-09-15).
  if (HS.setViewPlaceType) HS.setViewPlaceType('zip');
  var focusScore = new URLSearchParams(location.search).get('focus') === 'score';
  // LEGACY URL COMPATIBILITY: community.html?zip= must never compete with the canonical
  // /community/<zip>/ document. The generated page already ships its own <link rel=canonical>
  // in the initial HTML; only the legacy page needs one added, and it points AWAY from itself.
  // community.html is also permanently noindex, so there is no duplicate-indexing ambiguity.
  if (zip && !document.querySelector('link[rel="canonical"]')) {
    var cl = document.createElement('link');
    cl.rel = 'canonical';
    cl.href = '/community/' + encodeURIComponent(zip) + '/';
    document.head.appendChild(cl);
  }
  var page = document.getElementById('commPage');
  // Progressive enhancement: drop the build-time SSR block once the app has a page to draw
  // into. The SSR block is the crawlable floor, not a second renderer.
  // LOCAL NEWS LIST CAP. Measured 2026-09-07 against production: 1,127 ZIPs carry more
  // than 6 rendered Local News rows and 665 of them lose at least one DISTINCT topic to a
  // cap of 6 (872 topic-cells hidden). The curve: cap 6 -> 665 ZIPs losing a topic,
  // 12 -> 299, 16 -> 77, 20 -> 30 (37 cells); the busiest ZIP carries 35 rows. 20 recovers
  // ~96% of the hidden topic-cells and still bounds the list. Ordering is UNCHANGED
  // (occurred_at desc, from HS.data.news) - this raises the cap only.
  var LOCAL_NEWS_CAP = 20;
  // The "what we draw on / last refreshed / what isn't covered" lines, shared by the Development
  // section's empty state and the coverage-limited panel. Every word that names a source, a place
  // or a date comes from page data (county-source map, app_community_meta, app_coverage_states
  // .refreshed_at). Returns '' when the module or map is unavailable: it then says nothing.
  async function devNoneBlock(county, state, refreshedAt, attr) {
    if (!(HS.coverageCopy && HS.coverageCopy.developmentNone)) return '';
    try {
      var srcMap = await fetch('lib/generated/county-sources.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
      var dn = HS.coverageCopy.developmentNone({ county: county, state: state, refreshedAt: refreshedAt, map: srcMap });
      return '<div class="quiet" data-dev-none="' + attr + '" style="margin-bottom:10px;font-size:12.5px">'
        + dn.lines.map(function (l) {
            return '<p style="margin:0 0 6px"><b>' + HS.esc(l.label) + ':</b> ' + HS.esc(l.text) + '</p>';
          }).join('') + '</div>';
    } catch (e) { return ''; }
  }
  function dropSsr(){ var s = document.getElementById('hs-ssr'); if (s && s.parentNode) s.parentNode.removeChild(s); }
  // KEEP the build-time block on any branch where the app does NOT re-render the same
  // Alerts populations. A ZIP can carry real Alerts substance while data_quality is
  // 'coverage_coming' (measured 2026-09-04: 529 ZIPs are Alerts-PASS with the
  // development/facility gate FAIL, e.g. 01034 Granville MA at 5 local-news items), and
  // those branches render coverage copy only. Dropping the SSR there would delete real
  // content the crawler was just shown — hydration corrupting the build-time contract.
  function keepSsrAbove(){ var s = document.getElementById('hs-ssr'); if (s) s.setAttribute('data-hydrated','kept'); }
  // ROBOTS IS BUILD-TIME AUTHORITATIVE (Alerts SEO unit). scripts/gen_zip_pages.py writes
  // the robots directive into the INITIAL HTML from Rule F. JavaScript must never move it:
  // a crawler that does not execute JS must see the same decision as one that does, and a
  // page must not be able to promote itself client-side.

  // ZIP COVERAGE (lib/zip-coverage.json, founder 2026-10-03). A ZIP with no Census-drawn area
  // (PO-box, single-organization and similar ZIPs) has no ZIP-wide map and no ZIP-wide
  // development records, so this page draws the coverage panel in their place and never the map,
  // the development cards, the count tiles or the community score. Government notices, meetings
  // and local news stay: they come from the governments and publishers that cover the ZIP, not
  // from a boundary. shell.js has already stopped a retired ZIP and the map pages, so this only
  // ever sees specialized_zip / verification_pending.
  //
  // Both hosts draw the page here. The generated document's #hs-ssr block (the crawlable floor,
  // with the same panel and sections) is dropped once this renders, exactly as the standard page
  // does - but its nearby-ZIPs section is carried over, because the panel's "Search nearby ZIPs"
  // link lands on it and the legacy route has no sibling list of its own.
  var covHit = (HS.zipCoverageFor && HS.zipCoverageDoc)
    ? HS.zipCoverageFor({ coverage: HS.zipCoverageDoc, urlZip: zip }) : null;
  if (covHit && covHit.mode !== 'standard') {
    page.setAttribute('data-zip-coverage', covHit.mode);
    var covNearbyEl = document.getElementById('zip-nearby');
    var covNearby = covNearbyEl ? covNearbyEl.outerHTML
      : '<nav class="zsib" id="zip-nearby" aria-label="Search nearby ZIPs"><h2>Search nearby ZIPs</h2>'
        + '<p><a href="/#homeSearch">Search another ZIP code or an address</a></p></nav>';
    var covMeetings = [], covChanges = [], covNews = [];
    try { covMeetings = await HS.data.meetings(zip, null); } catch (e) { covMeetings = []; }
    try { covChanges = await HS.data.changes(zip, null); } catch (e) { covChanges = []; }
    try { covNews = await HS.data.news(zip, null); } catch (e) { covNews = []; }
    var covNotices = covChanges.filter(function(x){
      return /planning|government|civic/i.test(x.category) && !/^Public meeting/.test(x.title||'');
    });
    var covQuiet = function(t){ return '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">' + t + '</div>'; };
    // Same dated-sources and coverage-gap lines as the standard page's empty Development section
    // (founder-approved 2026-11-27). Read here because this branch returns before meta/cov load.
    var covDevNone = '';
    try {
      var covMeta = await HS.data.community(zip);
      var covState = await HS.data.coverageState(zip);
      covDevNone = await devNoneBlock(covMeta && covMeta.county, covMeta && covMeta.state, covState && covState.refreshed_at, 'coverage-limited');
    } catch (e) { covDevNone = ''; }
    dropSsr();
    page.innerHTML =
      '<div class="ph"><div class="eyebrow">Activity</div><h1>' + HS.esc(zip) + '</h1>'
      + HS.zipCoveragePanelHTML(covHit) + covDevNone + '</div>'
      + '<div class="groupHead"><span class="gd" style="background:var(--violet)"></span> Government &amp; civic <span class="gc">— '
        + covMeetings.length + (covMeetings.recent ? ' recent' : ' upcoming') + ' · ' + covNotices.length + (covNotices.length===1?' notice':' notices') + '</span></div>'
      + (covNotices.length
          ? covNotices.slice(0,5).map(function(n){ return HS.tpl.miniCardLink(n, n.category, HS.tpl.recordHref(n)); }).join('')
          : covQuiet('No government notices on file for this ZIP yet.'))
      + (covMeetings.length ? '' : covQuiet('No upcoming public meetings on file for this ZIP yet.'))
      + localNewsSection(covNews)
      + covNearby;
    return;
  }

  // DATA-QUALITY GATE: only render the full page when the ZIP has real, sourced data.
  var status = await HS.data.coverageStatus(zip);   // 'pass' | 'coverage_coming' | null
  var meta = status ? await HS.data.community(zip) : null;
  // TOOL vs PLACE. The sidebar says which TOOL; the Viewing control says which PLACE.
  // The ZIP hub lights Explore (data-nav="explore"), which names a SECTION, never a place, so
  // the Viewing control is the only thing naming where the resident is — and "ZIP 84301" is a code,
  // not a place. Name it from the community's OWN metadata ("Bear River City · 84301"),
  // never a hard-coded city, and fall back to the bare ZIP when metadata is absent.
  // Set BEFORE the coverage branches below so the honest-empty page is identified too.
  // The Place TYPE was already declared at the top of this function, so the control names
  // this ZIP even before the metadata lands and even when the resident has a saved Address
  // inside it; this call only upgrades "ZIP 78617" to the Place's own name. Geography gate
  // unchanged (see shell.js::paintTopbar).
  // "Del Valle (78617)" already carries the ZIP, so appending it again read
  // "Del Valle (78617) · 78617". Name the Place once, exactly as its chip does.
  if (meta && meta.name && HS.setViewLabel) {
    HS.setViewLabel(String(meta.name).indexOf(String(zip)) >= 0
      ? meta.name
      : (meta.name + ' · ' + zip));
  }
  // Phase 2 coverage-state (ADDITIVE, fail-soft): truthful state copy only — the
  // layout gate above stays keyed on data_quality, so rendering behavior is unchanged.
  var cov = status ? await HS.data.coverageState(zip) : null;
  // What the EPA facility count may claim (docs/zip-facility-inventory.sql): read once, used by the strip and by the
  // empty-page sentence. null = could not be read; never treated as a complete count.
  var facInv = (status && HS.data.facilityInventory) ? await HS.data.facilityInventory(zip) : null;
  var facInvState = facInv && facInv.state;
  if (cov && cov.coverage_state) page.setAttribute('data-coverage-state', cov.coverage_state);
  var covBanner = '';
  // CORE-EMPTY + OVERLAY-RECORDS IS A COMPOSITION OF TWO PLANES, not one enum value
  // (EPA/regulatory decoupling, Unit 2). `facilities_only` used to be that composition
  // collapsed into the CORE coverage enum, which made a core state readable only by
  // consulting EPA. Both spellings are accepted deliberately: the pre-split value while
  // production still computes it, the composed pair after the view migration. Same
  // pages, same words, correct on either side of the apply — which is what lets this
  // code merge before the migration is applied.
  function facilitiesOnly(c) {
    return c.coverage_state === 'facilities_only'
        || (c.coverage_state === 'honestly_empty' && c.regulatory_overlay_state === 'overlay_records');
  }
  if (cov) {
    if (facilitiesOnly(cov)) {
      covBanner = '<div class="quiet" style="margin:10px 0 2px">Local government meeting and permit feeds for this area are still being wired.</div>';
    } else if (cov.coverage_state === 'stale_data' || cov.coverage_state === 'temporarily_unavailable' || cov.coverage_state === 'failed_ingest') {
      var covDays = cov.refreshed_at ? Math.max(1, Math.round((Date.now() - new Date(cov.refreshed_at).getTime()) / 86400000)) : null;
      covBanner = '<div class="quiet" style="margin:10px 0 2px">' + (covDays ? 'Records on this page were last verified ' + covDays + ' day' + (covDays > 1 ? 's' : '') + ' ago. ' : '') + 'An automatic refresh is scheduled — nothing shown here is ever fabricated.</div>';
    }
  }

  // The development/facility flag (app_community_meta.indexable) still governs the
  // map/development page. It no longer governs THIS page: community indexability is the
  // Alerts decision, made at build time. Page-purpose separation.

  if (!status) {
    keepSsrAbove();
    page.innerHTML = '<div class="ph"><div class="eyebrow">Activity</div><h1>' + HS.esc(zip) + ' isn\'t covered yet</h1>'
      + '<p>We\'re not tracking this ZIP yet — request it and we\'ll email you when it goes live.</p>'
      + '<button class="inlinebtn" style="margin-top:12px" onclick="HS.openLoc()">Request this zip code →</button></div>';
    return;
  }
  // Fail-soft: a Local News read must never block the coverage-state page from rendering.
  function localNewsSection(items){
    return '<div class="groupHead"><span class="gd" style="background:var(--blue)"></span> Local news <span class="gc">— '
      + items.length + (items.length===1?' item':' items') + '</span></div>'
      + (items.length
          ? items.slice(0,LOCAL_NEWS_CAP).map(function(n){ return HS.tpl.miniCardLink(n, n.category, HS.tpl.recordHref(n)); }).join('')
          : '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">No qualifying local news on file for this ZIP yet.</div>');
  }
  if (status !== 'pass') {
    var newsLate = [];
    try { newsLate = await HS.data.news(zip); } catch (e) { newsLate = []; }
    // The county-equivalent's own name (borough, parish, independent city), decided once in
    // gov-notice-copy.js. A bare '+ County' told Baltimore city pages they were Baltimore County.
    var place0 = meta && meta.county && HS.govNoticeCopy ? HS.govNoticeCopy.placeName(meta.county, meta.state) : null;
    var county0 = place0 ? HS.esc(place0) : 'the county';
    keepSsrAbove();
    page.innerHTML = '<div class="ph"><div class="eyebrow">Activity</div><h1>' + HS.esc(zip) + (meta && meta.name ? ' · ' + HS.esc(HS.placeOnly(meta.name, zip)) : '') + (meta && meta.state ? ', ' + HS.esc(meta.state) : '') + '</h1>'
      // The honest-empty copy claims BOTH planes came back empty, so after the split it
      // may only render when the overlay agrees. `overlay_records` cannot reach this
      // branch today (any facility makes data_quality 'pass'), and `overlay_unknown`
      // means the EPA read could not be trusted — claiming "we found no records" there
      // would state an absence we did not verify.
      // (2026-11-09) "we checked the EPA facility registry and found nothing" also needs a COMPLETE boundary
      // inventory of zero: a radius-era zero, a failed read or an unread inventory never verified the whole ZIP.
      + (cov && cov.coverage_state === 'honestly_empty'
             && facInvState === 'complete' && Number(facInv.member_count) === 0
             && (cov.regulatory_overlay_state === undefined
                 || cov.regulatory_overlay_state === 'overlay_empty'
                 || cov.regulatory_overlay_state === 'overlay_unsupported')
          ? '<p>We checked every supported public source for this area — government registries, permit feeds, and the EPA facility registry — and found no qualifying records yet. That check is real and repeats automatically; the moment a record appears it will show here, linked to its official source.</p></div>'
          : '<p>Coverage for this ZIP is being wired. We show a zip code only when it has real, sourced records — no placeholder cards. '
            + 'The government meeting and permit feeds for this area are on the way.</p></div>')
      + '<div class="quiet" style="margin-top:6px"><b>Coverage coming.</b> We never show made-up activity. When ' + county0 + ' meeting and permit feeds are wired for '
      + HS.esc(zip) + ', this page fills with real records — each linked to its official source.'
      + '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">'
      + '<button class="inlinebtn" onclick="HS.openLoc()">◉ Notify me when it\'s live →</button>'
      + '<a class="inlinebtn" href="' + HS.esc(HS.navHref('development-map.html', zip)) + '" data-znav="development-map.html" style="text-decoration:none">View Development Map →</a>'
      + '</div></div>'
      // LOCAL NEWS ON A NON-PASS ZIP. app_community_meta.data_quality gates the
      // development/facilities LAYOUT, not the Local News pipeline: local news is
      // materialized into app_changes for any community with qualifying supply, whatever
      // that ZIP's civic coverage state. The generated /community/<zip>/ page already
      // shows this list from its SSR block, but community.html carries no #hs-ssr, so on
      // the dynamic route these ZIPs rendered NO local news at all. Measured 2026-09-07:
      // 177 registry ZIPs have data_quality <> 'pass' AND Local News rows in app_changes.
      // ONE list, no topic buckets, appended UNDER the civic copy above. Development and
      // Facilities stay unrendered - this does not promote the ZIP to 'pass'.
      // ONE section, and the build-time block is never deleted. The generated
      // /community/<zip>/ document already renders this list in its #hs-ssr block, which
      // keepSsrAbove() preserves for the crawler; rendering it again here would duplicate
      // it. community.html carries no #hs-ssr, so that route showed nothing at all — this
      // fills exactly that case and leaves the generated document byte-identical.
      + (document.getElementById('hs-ssr') ? '' : localNewsSection(newsLate));
    return;
  }

  var c = meta;
  var following = HS.isFollowingCommunity(zip);
  // Never measure real public records from the FICTIONAL demo home — even on its own
  // ZIP (78617). Only a real saved property produces distance labels here.
  var home = HS.state.activeProperty;
  if (home && home.sample) home = null;
  // The build's project index (lib/project-page-link.js) carries each project's Last updated day; a
  // failed or missing index just means no date is shown (never a guessed one).
  var __ppReady = (HS.projectPages ? HS.projectPages.load(zip).catch(function(){ return null; }) : Promise.resolve(null));
  // DEVELOPMENT only (guardrail #3), and the SAME set Map 1 draws for this ZIP: the
  // authoritative records plus the national data-centre plane's members, each of which is
  // labelled a third-party listing (lib/data.js zipDevelopment, 2026-11-12).
  var projects = await (HS.data.zipDevelopment ? HS.data.zipDevelopment(zip, home) : HS.data.projects(zip, home));
  // The index is NOT awaited here (it must never delay the page). Each card carries an empty hidden slot keyed by
  // its record; the day is filled in below once the index lands, and a record the index has no day for stays blank.
  if (Array.isArray(projects)) projects.forEach(function(p){ p.lu_key = p.source_key || p.id; });
  // ── AN ABSENCE IS A CLAIM, SO IT NEEDS THE READ'S OWN VERDICT — NEVER rows.length ──────
  //
  // `public.app_projects_for_zip` answers a ZIP whose whole-ZIP geography is not established
  // with a DELIBERATE envelope — {unavailable:true, zip_geography_status, projects:null} —
  // rather than with an empty array. That producer is fail-closed and honest. This page was
  // not: it read only `projects.length`, so a refused read and a measured zero were the same
  // thing, and the verified-absence sentence below rendered over both.
  //
  // Measured 2026-09-22 against the indexed geography state (no RPC scan): 709 of 12,722
  // canonical ZIPs take that branch — 706 `not_measured`, 3 `unknown` — of which 18 are in
  // Utah. On 84011 the page printed "No permit or planning records on file for this ZIP yet"
  // while the source held 60 development rows nobody had asked it for.
  //
  // FOUR STATES, and the difference between the middle two is the whole point:
  //   VERIFIED DATA      complete read, rows > 0        -> cards
  //   VERIFIED ZERO      complete read, rows === 0      -> the absence sentence (unchanged)
  //   KNOWN UNAVAILABLE  the producer refused, and said why (not_measured)
  //   READ FAILURE       transport failed / shape not understood (unavailable)
  //
  // `outcome` is NOT decided here. lib/zip-authoritative.js owns the status vocabulary and
  // its interpretation for BOTH producers of this geography truth, and lib/data.js carries
  // its verdict through on the array. A second classifier on this page would be exactly the
  // rival definition that module's header forbids.
  //
  // FAIL CLOSED, and note the shape: the test is for the VALUE 'complete', never for the
  // absence of a failure. A bundle cached before this shipped, a reader that forgets to
  // carry the field, or a page served without zip-authoritative.js all yield undefined —
  // which is not permission to state an absence.
  var devOutcome = (projects && projects.outcome) || 'unavailable';
  var devReadComplete = projects.complete === true && devOutcome === 'complete';
  // The words come from the one owner too (see its header) — this page appends no invitation
  // because, unlike Map 1, it has no address box to offer. If the library is absent the note
  // is empty and the section renders no sentence at all: saying nothing is honest, saying
  // "no records on file" would not be.
  var devUnreadNote = devReadComplete ? ''
    : (HS.zipAuthUnmeasuredFact ? HS.zipAuthUnmeasuredFact(devOutcome, zip, projects && projects.reason) : '');
  // THE DEVELOPMENT SECTION'S DESIGNED EMPTY STATE (founder-approved 2026-11-27). Every word that
  // names a source, a place or a date comes from page data: the generated county-source map,
  // app_community_meta.county/state and app_coverage_states.refreshed_at. Nothing is typed per
  // ZIP. It states what we draw on and what the page holds, never that a named source "was
  // checked and found nothing" (lib/coverage-copy.js rule 3). No map = it names no source.
  var devNoneHTML = !projects.length
    ? await devNoneBlock(meta && meta.county, meta && meta.state, cov && cov.refreshed_at, devReadComplete ? 'zero' : 'unread')
    : '';
  var facilities = await HS.data.facilities(zip, home);  // regulatory inventory — count tile only
  var changes = await HS.data.changes(zip, home);
  var meetings = await HS.data.meetings(zip, home);
  // ⚠️ A MEETING LAST TUESDAY IS NOT "UPCOMING". HS.data.meetings falls back to the last
  // 30 days when a county has nothing future-dated (it posts agendas 1-2 days ahead
  // rather than a year at a time - see lib/data.js for the measurement), and sets
  // `.recent` to say which set this is. Filling the tile while still calling the
  // meetings upcoming would be a false statement about a public body, which is worse
  // than the empty tile it replaces. Every label below is derived from ONE flag so they
  // cannot drift apart; test/meetings-recent-fallback.test.mjs fails if any of them
  // hard-codes the upcoming wording.
  var mtgRecent  = !!meetings.recent;
  var mtgWord    = mtgRecent ? 'recent' : 'upcoming';
  var mtgTile    = mtgRecent ? 'Recent meetings' : 'Public meetings';
  // The sentence says only what the records show: which set this is and where it comes from.
  // It used to claim "development and environment items on the agendas", which nothing checks
  // (Tillamook County's own pages say the agenda is not published yet, 2026-11-12).
  var mtgSowhat  = mtgRecent
    ? 'Recent public meetings, from each government\'s own meeting calendar.'
    : 'Upcoming public meetings, from each government\'s own meeting calendar.';
  // Each listed meeting shows its date, its Cancelled badge and its own record link. The card
  // used to name only the first two (97149: both cancelled, no dates, one link).
  var MTG_LIST_MAX = 6;
  var mtgRowHTML = function (m) {
    var when = m.starts_at ? HS.fmtDate(m.starts_at, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Denver' }) : '';
    var href = HS.tpl.recordHref(m);
    var name = HS.esc((m.government ? m.government + ': ' : '') + (m.body || m.title || ''));
    return '<li class="mtg-row" style="margin:0 0 6px">'
      + (href ? '<a href="' + HS.esc(href) + '" target="_blank" rel="noopener noreferrer">' + name + '</a>' : name)
      + (m.cancelled === true ? ' ' + HS.tpl.cancelledBadge(m) : '')
      + (when ? ' <span class="quiet">· ' + HS.esc(when) + '</span>' : '')
      + '</li>';
  };
  // LOCAL NEWS — read and RENDERED here (Alerts SEO unit). It was fetched by alerts.html
  // only, so a ZIP could qualify for indexing on local news this page never displayed
  // (the d4392d7 mismatch). Measured 2026-09-04: 701 of the 7,256 Rule F passers qualify
  // ONLY via local news. Same read as the Local News tab — one materialized pipeline.
  var news = [];
  try { news = await HS.data.news(zip, home); } catch (e) { news = []; }
  // WATER RIGHTS FILINGS (founder decision 2026-10-28): their own section, on every ZIP page.
  // One reader (docs/state-water-rights.sql) answers every page; lib/water-rights.js renders it.
  // A missing module or a failed read renders the section's own "could not be read" line.
  var waterRights = null;
  if (HS.waterRights) { try { waterRights = await HS.waterRights.load(zip); } catch (e) { waterRights = null; } }
  HS.shareUrlOverride = HS_CONFIG.BASE_URL + '/community.html?zip=' + zip;

  var active = projects.filter(function(p){return p.status==='Active'||p.status==='Approved'||p.status==='Operating';});
  // ── BROWSING CATEGORY INCLUDES DECIDED APPLICATIONS (2026-09-20 contract) ──────────
  // 'Decided' is what public.app_refresh_zip writes for a record whose source stated a
  // decision. It used to fall through BOTH lists, so a denied application reached the top
  // cards only when the page had nothing else at all — i.e. it effectively vanished from
  // the page a resident searches. It belongs in the Proposed browsing category, which is
  // where someone looks for "was anything ever proposed here", and it is excluded from
  // every ACTIVE count by HS.isActiveUndecided below.
  var proposed = projects.filter(function(p){
    return p.status==='Proposed' || p.status==='Decided';
  });
  // Top cards: proposed + active first; if a county's records carry other real statuses
  // (Operating / On file), fall back to the full list rather than hiding them.
  var topProjects = proposed.concat(active); if (!topProjects.length) topProjects = projects;
  // Three cards fit here. Data-centre listings sit after the official records, so a plain slice
  // never showed one; pickTopCards gives the first listing a slot (2026-11-14).
  var topCards = HS.tpl.pickTopCards(topProjects, 3);
  var listingsNotShown = Math.max(0, projects.filter(HS.tpl.isThirdPartyListing).length
    - topCards.shown.filter(HS.tpl.isThirdPartyListing).length);
  // ENVIRONMENT & UTILITIES IS NOT DRAWN UNTIL AN AUTHORITATIVE ENVIRONMENT OUTCOME EXISTS
  // (2026-09-22). This page used to filter changes() by a category pattern and, on an empty
  // result, tell the resident the ZIP had no environment or utility notices on file. No
  // producer has ever written such a category: production app_changes carries exactly
  // Government & civic 97,593 · Local News 62,171 · Planning & zoning 16,748 (sum 176,512),
  // and 0 rows / 0 ZIPs matched the old pattern — the label existed only in the Phase-1
  // prototype seed. So that absence was never measured; it was an empty filter over a value
  // nothing emits, shown as a verified zero on every page. There is no Environment coverage
  // state either (app_coverage_states covers the Development plane and the EPA overlay only),
  // so no count, no absence sentence and no "not measured" line can be backed by anything
  // today, and the section is simply not drawn. Same rule as the Development repair (#1307):
  // absence is a positive fact and needs a complete authoritative read behind it.
  // The section comes back by wiring a real Environment outcome (subject membership plus
  // coverage) into this page — never by a category pattern, a keyword match, or a switch.
  // EPA facilities, water-district notices, utility-looking Development records and
  // environmental Local News keep their own sections; none of them is re-routed here.
  // Planning & zoning + civic NOTICES (jurisdiction-wide public records — agendas, hearing
  // notices). Meetings render from meetings(); exclude their app_changes mirrors.
  var notices = changes.filter(function(x){
    return /planning|government|civic/i.test(x.category) && !/^Public meeting/.test(x.title||'');
  });
  // WHICH NOTICES ARE LISTED, AND IN WHAT ORDER (same rule as scripts/gen_zip_pages.py gn_for_display;
  // test/gov-notices-display.test.mjs holds the two together). A notice is left out only when the same
  // item (same record link AND same title) is already under Upcoming public meetings, or when its case
  // is held as unverified. A future date is an event date, never a publication date: notices dated in
  // the next 30 days come first (soonest first), then already-dated ones (newest first), then anything
  // further out (soonest first), so a future hearing stays reachable at any distance.
  var GN_HELD_CASES = ["851-25-000549-plng", "851-25-000548-plng"]; // = jurisdiction-registry.json county_cases[].hold_cases (parity-tested)
  var gnTitleKey = function(t){ return String(t||'').trim().toLowerCase().replace(/\s+/g, ' '); };
  var gnMtgKeys = {};
  meetings.forEach(function(m){ gnMtgKeys[(m.source_url||'') + '|' + gnTitleKey(m.title)] = 1; });
  var gnToday = new Date().toISOString().slice(0,10);
  var gnHorizon = new Date(Date.now() + 30*864e5).toISOString().slice(0,10);
  var gnDate = function(x){ return String(x.occurred_at||x.date||'').slice(0,10); };
  var gnElig = notices.filter(function(x){
    var blob = ((x.title||'') + ' ' + (x.source_ref||'')).toLowerCase();
    if (GN_HELD_CASES.some(function(h){ return blob.indexOf(h) >= 0; })) return false;
    return !gnMtgKeys[(x.source_ref||'') + '|' + gnTitleKey(x.title)];
  });
  var gnAsc = function(a,b){ return gnDate(a) < gnDate(b) ? -1 : gnDate(a) > gnDate(b) ? 1 : 0; };
  var gnNear = gnElig.filter(function(x){ return gnDate(x) > gnToday && gnDate(x) <= gnHorizon; }).sort(gnAsc);
  var gnPast = gnElig.filter(function(x){ return gnDate(x) <= gnToday; }).sort(function(a,b){ return gnAsc(b,a); });
  var gnFar = gnElig.filter(function(x){ return gnDate(x) > gnHorizon; }).sort(gnAsc);
  notices = gnNear.concat(gnPast, gnFar);
  // GOVERNMENT NOTICES — always render a determinate state, never a bare count with
  // nothing under it. Before this, a ZIP with 0 notices rendered the heading and then the
  // empty string, so "no source is wired for this county" and "nothing was posted this
  // week" were indistinguishable on 6,491 of 12,722 canonical pages (measured 2026-09-04).
  // The map is only fetched when the section is actually empty — a page with notices pays
  // nothing. Fail closed: an unreadable map yields the no-source-identified copy, which
  // names no source and promises nothing (lib/gov-notice-copy.js ban 5).
  var govNoticeState = null;
  if (!notices.length) {
    var gnMap = await fetch('lib/generated/gov-notice-coverage.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    govNoticeState = HS.govNoticeCopy.build({
      zip: zip, county: c.county, state: c.state,
      noticeCount: notices.length, map: gnMap
    });
  }
  // TRUE totals come from the meta score labels (uncapped engine counts); the
  // materialized lists are capped, so caption them "latest N shown" when smaller.
  function metaCount(key, floor){
    var s = c.component_scores && c.component_scores[key];
    var v = s && parseInt(s.label, 10);
    return (typeof v === 'number' && !isNaN(v) && v >= floor) ? v : floor;
  }
  // The stored label counts app_projects only; national listings are added on top so the
  // tile counts every record the list (and Map 1) holds.
  var natlCount = (projects.national && projects.national.count) || 0;
  var authCount = typeof projects.authoritative_count === 'number' ? projects.authoritative_count : projects.length - natlCount;
  // The tile counts what the list holds: the ZIP's polygon/geometry members (N5) plus national listings.
  // The stored component-score label is built from radius candidates and is not read here.
  var devTotal = authCount + natlCount;
  var facTotal = metaCount('regulated facilities', facilities.length);
  // THE COUNT TILE MUST NOT ASSERT A NUMBER WHEN THE EPA READ FAILED.
  // Map 1 already shows an em-dash on development_reports.facilities_unavailable
  // (development-map.html). This strip used the materializer's component score alone,
  // so overlay_unknown (refused read, no stored markers) rendered as
  // "0 Regulated facilities" — a claim we cannot support. Same flag as the map:
  // server-side, never inferred from a zero. Fail-soft: a missing coverage row
  // keeps the number.
  var facUnknown = !!(cov && (cov.facilities_unavailable === true
                            || cov.regulatory_overlay_state === 'overlay_unknown'));
  // EPA did not answer, but a stored count above zero was confirmed on the day the facility
  // clock holds (development_reports.facilities_refreshed_at, carried by app_coverage_states):
  // show it with that date. One decision with Map 1: HS.facilityCount (lib/templates.js).
  var facState = (facUnknown && HS.facilityCount)
    ? HS.facilityCount({ unavailable: true, count: facTotal, confirmedAt: cov.facilities_refreshed_at })
    : null;
  var facDated = !!(facState && facState.mode === 'dated');
  var facTile = facDated ? facTotal : (facUnknown ? '\u2014' : facTotal);
  var facLabel = facDated ? ('Regulated facilities · last confirmed ' + facState.confirmedOn)
                          : 'Regulated facilities';
  // (2026-11-09) THE COUNT SAYS WHAT IT IS. The strip used the materializer's facility count, which counts the stored
  // list around the ZIP (radius-era lists included facilities outside it) and never knew whether that list was complete.
  // It now shows the in-ZIP member count with the state the database decided, through the presenter Map 1 uses.
  // An unread inventory is shown as unavailable, never as a total.
  var facPres = HS.facilityInventory ? HS.facilityInventory(facInv, null) : null;
  if (facPres) { facTile = facPres.tile; facLabel = 'Regulated facilities' + facPres.suffix; }

  // WHAT'S CHANGING CARRIES NO STANDALONE REGULATORY-INVENTORY SECTION (founder decision,
  // 2026-09-25). The approved hierarchy is Development & growth · Government & civic · Local
  // news. EPA/ECHO/FRS registry presence establishes regulatory INVENTORY, not that a
  // real-world change occurred, so a static "Regulated facilities nearby" list does not belong
  // in this column. Regulatory is an independent attribute/overlay — Map 1's Regulatory Records
  // control and purple R are where it lives, and they are untouched. The facilities read above
  // still feeds the `facTotal` count tile in the summary strip, unless the EPA
  // read failed — then the tile is an em-dash (`facTile`), never a guessed zero.

  // A-022 — TODAY'S ZIP-HEALTH VISUALIZATION, AUTHENTICATED-ONLY, ON THIS EXISTING ROUTE.
  //
  // The frozen architecture MOVES today.html's "Your vitals" here: score ring, component
  // bars, value outlook and growth pressure, with their meaning, calculations and source
  // data preserved. It renders ONLY for a signed-in visitor, so the anonymous/public PS-001
  // output is byte-for-byte what it was before this block existed - an empty string
  // concatenates to nothing.
  //
  // THREE THINGS THIS IS NOT, each of which was a real way to get it wrong:
  //   * it is NOT the public Community score tile + pulse (FM-081). Those are a separate,
  //     PROTECTED, anonymous-visible surface and they stay exactly where they are, rendered
  //     for everyone. This block sits beside them; it never replaces, merges or hides them.
  //   * it is NOT a Dashboard module. A-001 locks the Portfolio Strip to four PORTFOLIO
  //     metrics and excludes ZIP-health by name.
  //   * it is NOT a new route or page. Same /community/<zip>/ document, same runtime.
  //
  // `!sess.demo` is load-bearing, not defensive: ?demo=1 manufactures a session for local
  // preview, and a fabricated persona must never be shown a resident's ZIP-health reading.
  // Same exclusion HS.requireAuth already applies to every write path.
  var sess = HS.state.session;
  var authedZipHealth = (sess && !sess.demo)
    ? '<div class="block" id="zip-health-authed">'
      + '<h2 class="bt">ZIP health</h2>'
      + '<div style="display:flex;align-items:center;gap:15px;margin-bottom:12px">'
      + HS.tpl.scoreRing(c.community_score)
      + '<div><div style="font-size:13px;color:var(--ink-2)">Community score</div>'
      + '<div style="font-size:13px;color:var(--green);font-weight:700">'
      + (c.growth_pressure ? 'Growth pressure: ' + HS.esc(c.growth_pressure) : '') + '</div></div></div>'
      + (c.value_trend != null
          ? '<div class="vital"><span class="vl">Value outlook · 12 mo</span><span class="vv" style="color:var(--green)">' + HS.trend(c.value_trend) + '</span></div>'
          : '')
      + '<div class="vital"><span class="vl">Growth pressure</span><span class="vv"' + (c.growth_pressure==='High'?' style="color:var(--amber)"':'') + '>' + HS.esc(c.growth_pressure||'Tracking') + '</span></div>'
      + '<div class="scorebars">' + HS.tpl.scoreBars(c.component_scores) + '</div>'
      + '<p style="font-size:11px;color:var(--ink-3);margin:8px 0 0">Based on the public data sources we track for this area.</p>'
      + '</div>'
    : '';

  // ── THE ZIP CONTEXT MAP — Map 1, embedded, small, shown to EVERY visitor ───────────────
  //
  // PLACE MAPS ARE MAP 1. There is ONE implementation of the development map and this is
  // not a second one: the iframe loads development-map.html itself, chrome-stripped, so the
  // pins, the type/status/regulatory rows and the writers behind them (HS.setCategoryFilter,
  // the stage writer, HS.regulatoryVisible) are Map 1's own. The widget that used to live
  // here — HS.buildLive with a boundary and items: [] — drew an outline with no type, no
  // status and no regulatory layer, which is why it is gone rather than kept alongside.
  //
  // Same origin, so no postMessage contract and no third document. The embed carries the
  // ZIP and nothing else; Map 1 resolves it exactly as it does for a resident who navigates
  // there.
  //
  // ⚖️ SHOWN SIGNED IN OR NOT (founder, 2026-10-02: "a map should be on this page … at the
  // top and small but you can click on View Development Map … to expand to full map
  // development page"). This reverses the 2026-09-10 A-022 posture that kept the map for
  // signed-in visitors only (#1141 closed). ZIP health below keeps that gate; the map does
  // not. Nothing new is exposed: development-map.html is itself public, and development.html
  // already shows this same embed to signed-out visitors. The ZIP OUTLINE still needs a
  // session — public.app_zcta_boundary is not granted to anon (docs/app-zcta-boundary.sql),
  // and paintEmbedZipBoundary draws nothing when the read is refused — so a signed-out
  // visitor sees the pins and controls without the outline. Changing that grant is a
  // separate database decision.
  //
  // SIZE AND LINK MATCH THE DEVELOPMENT PAGE'S PREVIEW (development.html #devMapPreview):
  // clamp(300px,42vw,400px), then "View full Development Map →" on the PARENT. A link
  // inside the frame would navigate the frame, so the link is a sibling, never a child.
  // Map 1's embed CSS fits a frame this size: the filter panel scrolls inside its own box
  // and the map keeps its 160px minimum (test/place-context-map-fits-frame.browser.test.mjs).
  //
  // Heading binds to THIS ZIP — the same `zip` the iframe carries (ensureViewedZip
  // at the top of this runtime). Kind is 'zip' because this host is always ZIP-area.
  // Do not substitute myZip, a followed ZIP, or an address inside the ZIP.
  var placeHeading = HS.placeChangingHeading('zip', zip);
  var zipContextMap =
    '<div class="block" id="zipContext">'
      + (placeHeading ? '<h2 class="bt" id="zipPlaceHeading">' + HS.esc(placeHeading) + '</h2>' : '')
      + '<iframe id="zipMapFrame" title="Development across ZIP ' + HS.esc(zip) + '" '
        + 'loading="lazy" '
        + 'style="width:100%;height:clamp(300px,42vw,400px);border:1px solid var(--line);'
        + 'border-radius:12px;display:block" '
        + 'src="development-map.html?embed=1&amp;zip=' + encodeURIComponent(zip) + '"></iframe>'
      + '<a class="inlinebtn" id="zipMapFull" href="' + HS.esc(HS.navHref('development-map.html', zip)) + '" '
        + 'data-znav="development-map.html" style="text-decoration:none;margin-top:10px">View full Development Map →</a>'
    + '</div>';

  dropSsr();
  page.innerHTML =
    '<div class="ph"><div class="eyebrow">Activity</div><h1>' + HS.esc(zip) + ' · ' + HS.esc(HS.placeOnly(c.name, zip)) + ', ' + HS.esc(c.state) + '</h1>'
    + '<p>What\'s changing across your zip code — aggregated from the same feeds that power your alerts.</p>'
    + covBanner
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">'
    + '<button class="inlinebtn' + (following ? ' following' : '') + '" id="commFollowBtn" data-zip="' + HS.esc(zip) + '" data-name="' + HS.esc(c.name||'') + '" data-state="' + HS.esc(c.state||'') + '" onclick="HS.toggleFollowCommunityBtn(this)">' + (following ? '✓ Following' : '＋ Follow this zip code') + '</button>'
    + '<a class="inlinebtn" href="' + HS.esc(HS.navHref('development-map.html', zip)) + '" data-znav="development-map.html" style="text-decoration:none">View Development Map →</a>'
    + '<button class="inlinebtn" onclick="HS.openModal(\'shareModal\')">◍ Invite your neighbors</button>'
    + '</div>'
    + '<div style="margin-top:14px"><div class="bt" style="font-size:13px;color:var(--ink-2);margin-bottom:6px">Your zip codes</div><div id="commStrip">' + HS.communitiesStripHTML() + '</div></div></div>'
    + zipContextMap
    + '<div class="strip" id="zip-score-strip">'
    + HS.tpl.statTile(c.community_score, 'Community score', 'g')
    + HS.tpl.statTile(devReadComplete ? devTotal : '\u2014', 'Development projects', '')
    + HS.tpl.statTile(meetings.length, mtgTile, 'accent')
    + HS.tpl.statTile(facTile, facLabel, '')
    + '</div>'
    + '<div class="lensnav">'
    + '<button class="lenscard on"><span class="q">What\'s changing</span><span class="d">Live · built on existing feeds</span></button>'
    + '<button type="button" class="lenscard" style="opacity:.55;cursor:pointer" onclick="HS.openPremiumModal({source:\'ZIP Community Profile\'})"><span class="q">Demographics</span><span class="d">Premium · Coming soon</span></button>'
    + '<button type="button" class="lenscard" style="opacity:.55;cursor:pointer" onclick="HS.openPremiumModal({source:\'ZIP Community Profile\'})"><span class="q">Economy &amp; Market</span><span class="d">Premium · Coming soon</span></button>'
    + '</div>'
    + '<div class="cols"><div>'
    // "latest N shown" is a statement ABOUT THIS READ — that the list under the heading is
    // the newest slice of a larger set. On a refused read the list is not a slice of
    // anything, and the clause would render "· latest 0 shown" beside a stored count,
    // asserting we looked and chose to show none. When the read is not complete (a ZIP with
    // no Census area, or a failed read) the count is not shown at all, in the heading or the tile:
    // `devTotal` is the materializer's stored count, and a number printed beside "we can't show
    // development records for this ZIP" contradicts it (58 of 70 Washington no-boundary pages did).
    + '<div class="groupHead" style="margin-top:0"><span class="gd traffic"></span> Development &amp; growth' + (devReadComplete ? ' <span class="gc">— ' + devTotal + (devTotal===1?' record':' records') + (devTotal > projects.length ? ' · latest ' + projects.length + ' shown' : '') + '</span>' : '') + '</div>'
    + (projects.length ? topCards.shown.map(function(p){
        var ph = HS.tpl.recordHref(p);
        return '<' + (ph ? 'a class="card mini clickable card-link" href="' + HS.esc(ph) + '" target="_blank" rel="noopener noreferrer"' : 'div class="card mini"') + ' style="border-left-color:' + HS.barColor(p) + ';margin-bottom:10px' + (ph ? ';display:block;text-decoration:none;color:inherit' : '') + '">'
          + '<span class="lens">' + HS.esc(HS.tpl.browsingStatusLabel(p)) + HS.devTypeBadge(p) + ' · ' + HS.esc(p.dist||'') + '</span><h3>' + HS.esc(p.name) + '</h3>'
          + HS.tpl.devImpactBlock(p)
          + HS.tpl.lastUpdatedLine(p)
          + '<p class="sowhat"><b>' + (p.sowhat_factual ? 'On the record:' : 'How it impacts you:') + '</b> ' + HS.esc(p.sowhat||'') + '</p>'
          + HS.tpl.linkNote(p, ph)
          + '</' + (ph ? 'a' : 'div') + '>';
      }).join('')
      + (listingsNotShown ? '<p class="quiet" data-listings-not-shown="' + listingsNotShown + '" style="font-size:12.5px;margin:0 0 10px">'
          + listingsNotShown + ' more data-center ' + (listingsNotShown === 1 ? 'listing' : 'listings') + ' from third-party sources '
          + (listingsNotShown === 1 ? 'is' : 'are') + ' on the map and in the <a href="/development.html?zip=' + HS.esc(zip) + '">full development list</a>.</p>' : '')
      // THE CORE INVARIANT, as one expression: absence is reachable IF AND ONLY IF the
      // authoritative read succeeded, is complete, and returned nothing. Every other path —
      // refused, not measured, transport failure, library absent — states what is true of
      // the READ instead, and never that the ZIP is empty.
      : devReadComplete
        ? '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">No permit or planning records on file for this ZIP yet.</div>' + devNoneHTML
        : (devUnreadNote ? '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">' + HS.esc(devUnreadNote) + '</div>' : '') + devNoneHTML)
    // WATER RIGHTS sits directly under Development & growth (founder, 2026-10-28), as its own
    // section, not a fourth What's Changing group (those stay exactly three).
    // SOURCE FRESHNESS (founder, 2026-11-01): for each development source read for this ZIP, its
    // newest record date, last completed read, and this ZIP's own read status. Filled after render;
    // stays empty if the read fails (never a guessed date).
    + '<div id="dev-source-freshness"></div>'
    + (HS.waterRights ? HS.waterRights.sectionHTML(waterRights) : '')
    + '<div class="groupHead"><span class="gd" style="background:var(--violet)"></span> Government &amp; civic <span class="gc">— ' + meetings.length + ' ' + mtgWord + ' · ' + notices.length + (notices.length===1?' notice':' notices') + '</span></div>'
    + (meetings.length ? '<div class="card mini" data-mtg-list="' + Math.min(meetings.length, MTG_LIST_MAX) + '" style="border-left-color:var(--violet)"><span class="lens">Civic</span>'
      + '<ul class="mtg-list" style="list-style:none;padding:0;margin:6px 0 4px">' + meetings.slice(0, MTG_LIST_MAX).map(mtgRowHTML).join('') + '</ul>'
      + (meetings.length > MTG_LIST_MAX ? '<p class="quiet" style="font-size:12.5px;margin:0 0 4px">' + (meetings.length - MTG_LIST_MAX) + ' more ' + mtgWord + ' meeting' + (meetings.length - MTG_LIST_MAX === 1 ? '' : 's') + ', each on its government\'s own calendar.</p>' : '')
      + '<p class="sowhat">' + HS.esc(mtgSowhat) + '</p></div>'
      : '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">No upcoming public meetings on file for this ZIP yet.</div>')
    + HS.tpl.lastMetHTML(meetings.lastMet)
    + (notices.length
        ? notices.slice(0,2).map(function(n){ return HS.tpl.miniCardLink(n, n.category, HS.tpl.recordHref(n)); }).join('')
          + (notices.length > 2 ? '<details class="zall" data-gn-all="' + notices.length + '"><summary>Show all ' + notices.length + ' notices</summary><ul style="margin:6px 0 10px;padding-left:18px">'
              + notices.slice(2).map(function(n){ var h = HS.tpl.recordHref(n); var d = gnDate(n);
                  return '<li>' + (h ? '<a href="' + HS.esc(h) + '" rel="nofollow noopener">' + HS.esc(n.title) + '</a>' : HS.esc(n.title)) + (d ? ' <time>' + HS.esc(d) + '</time>' : '') + '</li>'; }).join('')
              + '</ul></details>' : '')
        : (govNoticeState
            ? '<div class="quiet" style="margin-bottom:10px;font-size:12.5px"><b>'
              + HS.esc(govNoticeState.label) + '.</b> ' + HS.esc(govNoticeState.text) + '</div>'
            : ''))
    // LOCAL NEWS renders here, in the same column as the other Alerts tiles, from the same
    // materialized app_changes pipeline. Rule F counts it, so the page shows it.
    + '<div class="groupHead"><span class="gd" style="background:var(--blue)"></span> Local news <span class="gc">— ' + news.length + (news.length===1?' item':' items') + '</span></div>'
    + (news.length ? news.slice(0,LOCAL_NEWS_CAP).map(function(n){ return HS.tpl.miniCardLink(n, n.category, HS.tpl.recordHref(n)); }).join('')
        : '<div class="quiet" style="margin-bottom:10px;font-size:12.5px">No qualifying local news on file for this ZIP yet.</div>')
    + '</div><div>'
    + authedZipHealth
    + '<div class="block"><h2 class="bt">Community pulse</h2>'
    // Every pulse value is DERIVED from records (materializer) or reads "Tracking" — never hardcoded.
    + '<div class="vital"><span class="vl">Development activity</span><span class="vv"' + (c.growth_pressure==='High'?' style="color:var(--amber)"':'') + '>' + HS.esc(c.growth_pressure||'Tracking') + '</span></div>'
    + '<div class="vital"><span class="vl">Civic activity</span><span class="vv">' + HS.esc(c.civic_activity||'Tracking') + '</span></div>'
    + '<div class="vital"><span class="vl">Value trend · 12 mo</span><span class="vv">' + HS.trend(c.value_trend) + '</span></div></div>'
    // The three Premium CTAs on this page bind their own acquisition SOURCE so a ZIP
    // lead is self-describing in Acquisition beside a property one (Fix 15). ZIP is
    // deliberately NOT bound: HS.submitWaitlist still derives it with
    // zipFromLocation, which reads ?zip= / /community/NNNNN/ and nothing else. The
    // page-level `zip` above comes from HS.ensureViewedZip, which falls back to
    // HS_CONFIG.DEFAULT_ZIP — a sample — so binding it would stamp 78617 on signups
    // that state no ZIP. Nothing else about this card moves.
    + '<div class="p2"><div class="p2h">Community Profile · Premium</div>'
    + '<div class="p2sub">Coming soon</div>'
    + '<div class="p2sub">The "what\'s changing" view is live now. A demographic and market profile is on the way with Premium.</div>'
    + '<div class="p2i"><div style="flex:1"><div class="t">Population &amp; demographics</div><div class="d">Community DNA radar, household mix</div></div></div>'
    + '<div class="p2i"><div style="flex:1"><div class="t">Median home value &amp; market</div><div class="d">Prices, growth outlook</div></div></div>'
    + '<button type="button" class="inlinebtn" style="margin-top:12px" onclick="HS.openPremiumModal({source:\'ZIP Community Profile\'})">Get Premium access →</button></div>'
    + '</div></div>';

  __ppReady.then(function(){
    if (!HS.projectPages || !HS.tpl) return;
    Array.prototype.forEach.call(page.querySelectorAll('[data-lupk]'), function(el){
      var d = HS.projectPages.updatedFor({ zip_project_ref: el.getAttribute('data-lupk') });
      var t = d ? HS.tpl.lastUpdated(d) : '';
      if (t) { el.textContent = t; el.removeAttribute('hidden'); }
    });
  });

  if (HS.mountSourceFreshness) {
    HS.mountSourceFreshness(document.getElementById('dev-source-freshness'),
      { zip: zip, ids: HS.sourceFreshnessIds(projects), title: 'About the development sources for this ZIP' });
  }

  if (focusScore) {
    var el = document.getElementById('zip-score-strip');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});
