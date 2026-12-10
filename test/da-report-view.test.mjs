// THE DEVELOPMENT ACTIVITY REPORT VIEW — behaviour (Development Activity plan, Order I; the full layout is step 3 of
// docs/development-activity-build-steps-100526.md).
//
// lib/da-report-view.js turns the national engine's response into the customer report. This file proves the VIEW against the engine's
// TRUE output: every response below is produced by the real request handler (supabase/functions/get-development-activity-report/
// handler.ts, driven by test/lib/da-report-view-world.mjs), which runs the real assemble() (_shared/national-report.ts) over rows shaped
// like production's. Nothing about the response shape is hand-made. The view is then loaded the way a page would load it (a script
// that attaches to window.HS).
//
// What is proven: the 100526 section order (ruling 3); the hero is a change claim only where the ledger proved one, and a measured zero
// over the report's own records otherwise; every card carries its stage or lifecycle as text plus a shape; Type and Stage filters,
// Things to Review, the map and the action bar show what the engine supplied and nothing else; nothing internal reaches the page; a
// zero-record report never claims there was no activity; escaping, link safety, and the address appearing as text only.
// Run: node test/da-report-view.test.mjs
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d !== undefined ? '  [' + JSON.stringify(d) + ']' : '')); } };

// ---- the view, loaded as a page loads it ------------------------------------------------------------------------------------------
const sandbox = { window: {} };
runInNewContext(readFileSync(join(root, 'lib/da-report-view.js'), 'utf8'), sandbox);
const V = sandbox.window.HS.daReportView;

// ---- the engine: every response comes from its real handler (test/lib/da-report-view-world.mjs), and assemble() is called directly once, to compare
const M = await import('../supabase/functions/_shared/national-report.ts');
import { categoryCoverage } from '../supabase/functions/_shared/coverage-categories.ts';
import { NOW, FAM_A, FAM_B, NO_FAMILY, ATTRIBUTION_AB, ADDRESS, row, proj, RICH, COLD, wire, clone } from './lib/da-report-view-world.mjs';
/** The view of a response. A throw is returned as a marker so the check that looked at it fails BY NAME instead of the whole suite crashing. */
let threw = 0;
const view = (r, subject = ADDRESS) => { try { return V.html(r, { subject }); } catch (e) { threw++; return '[[the view threw: ' + String((e && e.message) || e) + ']]'; } };

// ---- reading the output (it is HTML we generate: simple, non-nesting sections) ------------------------------------------------------------
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const textOf = (h) => decode(h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const sections = (h) => [...h.matchAll(/<section class="da-rv-sec da-rv-sec--(\w+)([^"]*)" aria-label="([^"]*)">([\s\S]*?)<\/section>/g)].map((m) => ({ key: m[1], cls: m[2], label: decode(m[3]), html: m[4] }));
const keysOf = (h) => sections(h).map((s) => s.key).join(',');
const cardsOf = (h) => [...h.matchAll(/<article class="da-rv-card"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => m[1]);
const cardTitle = (c) => decode((/<h3 class="da-rv-title">([\s\S]*?)<\/h3>/.exec(c) || [, ''])[1]);
const sec = (h, key) => sections(h).find((s) => s.key === key);
const attrs = (h) => [...h.matchAll(/\s([a-zA-Z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]);
const metricsOf = (s) => [...s.html.matchAll(/<div class="da-rv-metric"><b>(\d+)<\/b><span>([^<]*)<\/span><\/div>/g)].map((m) => decode(m[2]) + '=' + m[1]);
const stripShapes = (h) => h.replace(/<svg class="da-rv-shape"[\s\S]*?<\/svg>/g, '');

const W = await wire(RICH);
const WCOLD = await wire(COLD);
const WNONE = await wire(NO_FAMILY(RICH));
const WINT = await wire(RICH, { view: 'internal' });
const html = view(W), htmlCold = view(WCOLD), htmlNone = view(WNONE), htmlInt = view(WINT);
// The internal review page asks for the lifecycle line (opts.showLifecycle); customer renderers do not. These are the pins on what the line says WHEN it is shown.
const viewLife = (r) => V.html(r, { subject: ADDRESS, showLifecycle: true });
const htmlLife = viewLife(W);

// ---- 0. the fixtures ARE the engine's output --------------------------------------------------------------------------------------------
try {
  ok(W.status === 'OK' && W.report.product === 'HOMESIGNAL DEVELOPMENT ACTIVITY' && Array.isArray(W.report.projects), '0a the response is the real handler\'s: status OK, the engine\'s product name, a projects array');
  const direct = M.assemble({ now: NOW, view: 'customer', zip_supported: true, radius_mi: 0.5, attribution: ATTRIBUTION_AB,
    subject: { address: ADDRESS, matched_address: '742 EVERGREEN TER, SPRINGFIELD, OR, 97477', lat: 44.04612, lng: -122.98123, zip: '97477' },
    rows: RICH.rows, projects: RICH.projects, ledger: RICH.ledger, events: RICH.events, health: [], category_coverage: categoryCoverage([], []) });
  ok(JSON.stringify(W.report) === JSON.stringify(direct.intelligence), '0b the wire report equals assemble() called directly on the same inputs, byte for byte');
  const asObject = { status: 'OK', coverage_state: direct.coverage_state, report: direct.intelligence, render: direct.renderOnly, stored: false, report_id: null, storable: false, storage_blockers: [] };
  ok(view(asObject) === html, '0c the view of the wire response equals the view of assemble()\'s own object');
  ok(W.report.sections.what_changed_recently.join() === 'k-approved,k-first', '0d engine: two records carry a detected change, newest first', W.report.sections.what_changed_recently);
  ok(W.report.sections.recent_official_activity.join() === 'k-op,k-decided,k-unk,k-proposed', '0e engine: four more carry a recent publisher event, newest first', W.report.sections.recent_official_activity);
  ok(W.report.sections.by_lifecycle.approved.join() === 'k-approved,k-old-appr' && W.report.sections.by_lifecycle.proposed.join() === 'k-decided,k-first,k-proposed,k-sched'
    && W.report.sections.by_lifecycle.operating.join() === 'k-op' && W.report.sections.by_lifecycle.unknown.join() === 'k-unk',
    '0f engine: the four lifecycle buckets (Decided is proposed; an operating record with no event is absent)', W.report.sections.by_lifecycle);
  ok(WNONE.report.projects.length === 0 && WNONE.coverage_state === 'LIMITED_COVERAGE', '0g a world whose records carry no source family gives an empty customer report: LIMITED_COVERAGE, zero records');
  ok([html, htmlCold, htmlNone, htmlInt].every((h) => h.startsWith('<article class="da-rv')), '0i the view renders every one of these responses without throwing', [html, htmlCold, htmlNone, htmlInt].map((h) => h.slice(0, 40)));
  ok(WINT.report.projects.length === 8 && WINT.report.projects.every((p) => !('rights' in p)) && WINT.storage_blockers.includes('INTERNAL_VIEW'),
    '0h the internal view carries the records, none with a rights label, with INTERNAL_VIEW among its blockers (the strings the view must never print)');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- helpers for the single-table layout (2026-10-09, final layout pass) ---------------------------------------------------------------------------
const rowsOf = (h) => [...h.matchAll(/<tr role="row"([^>]*)>([\s\S]*?)<\/tr>/g)].filter((m) => /<th scope="row"/.test(m[2])).map((m) => {
  const cells = [...m[2].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((c) => c[2]);
  return { attrs: m[1], html: m[2], cells, name: decode((/<span class="da-rv-name">([\s\S]*?)<\/span>/.exec(m[2]) || [, ''])[1]) };
});
// A record's supporting evidence is the fourth cell of ITS OWN row (2026-10-12: there is no second evidence list). evOf reads that cell, so every assertion about "the
// evidence for record X" is an assertion about the cell in X's row, and a cell that drifted into another row would be caught by the name it is read under.
const evOf = (h) => rowsOf(h).map((r) => ({ attrs: r.attrs, html: (/<div class="da-rv-evbody">([\s\S]*)<\/div>\s*$/.exec(r.cells[3] || '') || [, ''])[1], name: r.name }));
const rowNamed = (h, n) => rowsOf(h).find((r) => r.name === n);

// ---- 1. the layout: header, briefing, ONE three-column table, the map, change history, evidence ---------------------------------------------------
try {
  // national-6 (2026-11-02): the "Most significant nearby changes" overview leads, before the briefing and the filters
  ok(keysOf(html) === 'overview,filters,map,records,history,evidence', '1a the sections, in order: the overview, then the filters with the map right under them (founder, 2026-11-01), the records table, Change History, Official evidence & coverage', keysOf(html));
  ok(sections(html).map((s) => s.label).join(' | ') === 'Most significant nearby changes | Type and stage | Development Activity Map | Nearby Development | Change History | Official evidence & coverage', '1b the section titles', sections(html).map((s) => s.label));
  ok(keysOf(htmlNone) === 'outcome,evidence', '1c an empty report renders only its outcome and Official evidence & coverage', keysOf(htmlNone));
  ok(keysOf(htmlCold) === 'overview,filters,map,records,history,evidence', '1d the cold start (no ledger) has the same layout', keysOf(htmlCold));
  const idx = (t) => html.indexOf(t);
  const order = ['<header class="da-rv-head">', 'data-da-briefing', 'aria-label="Type and stage"', 'aria-label="Development Activity Map"', '<table class="da-rv-table"', 'aria-label="Change History"', 'aria-label="Official evidence &amp; coverage"', 'aria-label="Report actions"'];
  ok(order.every((t, i) => idx(t) > 0 && (i === 0 || idx(t) > idx(order[i - 1]))), '1e header, briefing, filters, map, table, history, evidence, actions: read off the markup positions', order.map(idx));
  ok(!/What Changed Around|Recent Official Activity|Things to Review With Your Client|Approved \/ Coming<\/h2>|Proposed \/ Under Review<\/h2>/.test(html) && (html.match(/<table\b/g) || []).length === 1,
    '1f the duplicated summaries are gone: no What Changed / Recent Activity / Things to Review / per-stage card sections, and exactly ONE table');
  ok(!/<article class="da-rv-card"/.test(html), '1g there are no record cards');
  const all = textOf(html) + ' ' + textOf(htmlCold) + ' ' + textOf(htmlNone);
  ok(!/What Exists Today|Exists Today|Nearby Places|Neighborhood Map|Surroundings Map/i.test(all), '1h no inventory-style label anywhere (ruling 3)');
  ok(html.startsWith('<article class="da-rv') && html.indexOf('<header') < html.indexOf('<section'), '1i the property / address header comes before every section');
  ok(/Compare property/.test(html), '1j the action bar is still present');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 2. the table: Development | Stage | Quality-of-Life Impact | Supporting Evidence, one row per record, each record once --------------------------------------------
try {
  const heads = [...html.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  ok(heads.join('|') === 'Development|Stage|Quality-of-Life Impact|Supporting Evidence', '2a exactly four columns, in this order', heads);
  const rows = rowsOf(html);
  ok(rows.length === 8 && W.report.projects.length === 8 && rows.every((r) => r.cells.length === 4), '2b one row per record, each with exactly four cells (8 records)', rows.map((r) => r.cells.length));
  ok(new Set(rows.map((r) => r.name)).size === 8 && rows.map((r) => r.name).sort().join() === W.report.projects.map((p) => p.name).sort().join(), '2c each record is in the table once, by the engine\'s own name');
  const men = rowNamed(html, 'Menchaca Apartments');
  const dev = textOf(men.cells[0]);
  // national-6 (2026-11-02): the cell adds the record's own address and labels whose category is whose (Jody type, Agency category)
  ok(/^Development: Menchaca Apartments 005 King k-approved Jody type: Residential · Agency category: New Construction 0\.2 mi north · Map 1$/.test(dev) && !/Official source|<a\b/.test(men.cells[0]), '2d the Development cell: name, Type, distance and direction, map number, and NO source link (the link moved to Supporting Evidence)', dev);
  // national-6 (2026-11-02): "Approved" (no prediction), with the note that approval is not a construction permit
  ok(/Stage: Approved Source agency status: Advertised Approval is not a construction permit or a start of work\./.test(textOf(men.cells[1])), '2e the Stage cell: HomeSignal\'s stage, then the publisher\'s own stage under its own label', textOf(men.cells[1]));
  // national-6 (2026-11-02): the impact note says what THIS record documents (relevance basis new construction) and what it does not state; no generic warning
  // founder (2026-11-03, partner-sample review; supersedes 2026-11-02): the note is the record's own scope only, with no Type sentence after it
  ok(/The record documents new construction\. Construction activity at the site is possible once work starts\. The official record does not specify a construction schedule or potential impacts on nearby properties\.$/.test(textOf(men.cells[2])), '2f the impact cell is the record-specific note only, qualified (no Type sentence)', textOf(men.cells[2]));
  // the evidence is the fourth cell of the record's own row: one per record, no second list, no details block, no evidence card anywhere else
  ok(evOf(html).length === 8 && new Set(evOf(html).map((e) => e.name)).size === 8 && evOf(html).every((e) => e.html.length > 0), '2g one supporting-evidence cell per record, in that record\'s own row');
  ok(!/<details|<summary|da-rv-evrec|da-rv-evlist|da-rv-evtitle|Supporting evidence for each record/.test(html) && /Supporting Evidence/.test(html), '2g2 the separate expandable evidence section is gone: no details, no summary, no evidence cards or list, no duplicate evidence in the markup');
  const ev = evOf(html).find((e) => e.name === 'Menchaca Apartments').html;
  ok(!/The record documents|Quality-of-Life|0\.2 mi/.test(textOf(ev)), '2h the evidence entry repeats neither the impact text nor the distance (they are in the row)', textOf(ev));
  ok(/Official record:<\/span> Issued · Sep 24, 2026/.test(ev) && !/Jody lifecycle|HomeSignal lifecycle|Status in HomeSignal/.test(ev) && /Data: WSDOT/.test(ev), '2i it keeps the evidence the row does not: filing/issue date and the source attribution (the Approved bucket is not repeated: the stage "Approved / Coming" already says it; the agency\'s own word is in the Stage cell)');
  // ---- 2i2. WHOSE WORD IS WHOSE: the Stage column is HomeSignal's stage; the agency's own word is labelled the source agency's; HomeSignal's own bucket is not printed beside it ----
  // (`app_projects.stage` holds the agency's word and `app_projects.status` only HomeSignal's four buckets: measured on production 2026-10-11, see the note in the view.
  // Build-steps 491 took the lifecycle line out of the customer view because beside the agency's word it read as a contradiction; "Status in HomeSignal's record" was the same bucket.)
  {
    const one = async (x, opts) => { // one record, in a world of its own, through the real handler and the real view
      const w = await wire({ rows: [row('k-x', 0.2, FAM_A)], projects: [proj('k-x', FAM_A, { name: 'Case X', ...x })], ledger: [], events: [], health: [] });
      return { w, html: opts ? V.html(w, { subject: ADDRESS, ...opts }) : view(w) };
    };
    const ev1 = (h) => (evOf(h)[0] ? evOf(h)[0].html : '');
    const cell = (h) => textOf(rowsOf(h)[0].cells[1]);
    const OLD = /Status in HomeSignal|Agency stage:/;
    // (a) the Brigham City shape: HomeSignal's stage is Permitted / Under Construction, its bucket is Approved, the agency's own word is Under Construction
    const a = await one({ status: 'Approved', stage: 'Under Construction', date_kind: 'filed', submitted_at: '2024-08-26' });
    ok(a.w.report.projects[0].stage.key === 'permitted' && a.w.report.projects[0].publisher_status === 'Approved' && a.w.report.projects[0].publisher_stage === 'Under Construction', '2i2a the record is stage Permitted, HomeSignal bucket Approved, agency word Under Construction (the shape that read as a contradiction)');
    // national-6 (2026-11-02): the per-record label is the agency's own "Under construction", so the agency's identical word is not printed a second time
    ok(/^Stage: Under construction /.test(cell(a.html)) && !/Source agency status/.test(cell(a.html)) && !/Permitted \/ Under Construction/.test(cell(a.html)), '2i2b the Stage cell shows the stage the agency\'s word supports ("Under construction"), and an identical agency word is not repeated', cell(a.html));
    ok(!/Approved/.test(textOf(ev1(a.html))) && !OLD.test(a.html), '2i2c the evidence card no longer prints HomeSignal\'s Approved bucket beside the stage, and neither old wording ("Status in HomeSignal\'s record", "Agency stage:") is on the page', textOf(ev1(a.html)));
    // (b) a Decided record: HomeSignal's stage says so, the agency's own word (Denied) is kept
    const bd = await one({ status: 'Decided', stage: 'Denied', date_kind: 'decided', submitted_at: '2026-09-20' });
    ok(/Decided \(denied or withdrawn\)/.test(cell(bd.html)) && /Source agency status: Denied/.test(cell(bd.html)) && /Outcome:/.test(textOf(ev1(bd.html))), '2i2d a Decided record keeps the agency\'s word (Denied) and its Outcome line', cell(bd.html));
    // (c) a DISAGREEMENT is never dropped: the agency says construction, HomeSignal's bucket is Proposed, so the stage reads Proposed and the agency's word stays beside it
    const c = await one({ status: 'Proposed', stage: 'Construction' });
    ok(c.w.report.projects[0].stage.key === 'proposed' && /Proposed \/ Under review/.test(cell(c.html)) && /Source agency status: Construction/.test(cell(c.html)), '2i2e an agency word that disagrees with HomeSignal\'s stage is shown beside it, never suppressed', cell(c.html));
    // (d) the agency's word is the original source evidence: hidden ONLY when it is exactly the words HomeSignal's own stage already prints
    // national-6 (2026-11-02): the approved stage now reads "Approved", so that is the word that must not be printed twice, and a longer agency word is still shown
    const d1 = await one({ status: 'Approved', stage: 'Approved' });
    ok(!/Source agency status/.test(cell(d1.html)), '2i2f an agency word that is exactly HomeSignal\'s stage wording (ignoring case and punctuation) is not printed twice');
    const d2 = await one({ status: 'Approved', stage: 'Approved - Coming' });
    ok(/Source agency status: Approved - Coming/.test(cell(d2.html)), '2i2g an agency word that is only PART of HomeSignal\'s wording is still shown (it is evidence, not a repeat)');
    // (e) the internal view, which asks for the lifecycle line, still prints HomeSignal's lifecycle, once
    const f = V.html(a.w, { subject: ADDRESS, showLifecycle: true });
    ok((ev1(f).match(/Jody lifecycle/g) || []).length === 1, '2i2h the internal view still prints Jody\'s lifecycle, exactly once', textOf(ev1(f)));
    // (f) nothing stated, nothing invented
    const g = await one({ status: 'Approved', stage: null });
    ok(!/Source agency status/.test(g.html) && !/undefined|null/.test(cell(g.html)), '2i2i no agency word: no line, and no placeholder text', cell(g.html));
    // (g) the response keeps both original values whether or not the page prints them
    ok(a.w.report.projects[0].publisher_status === 'Approved' && bd.w.report.projects[0].publisher_stage === 'Denied' && d2.w.report.projects[0].publisher_stage === 'Approved - Coming', '2i2j the engine\'s response still carries the original agency word and bucket for every record');
    // (h) the decision reads only the record's own words: no date, source, county or place
    const code = readFileSync(join(root, 'lib/da-report-view.js'), 'utf8');
    const fns = ['function sameWords(a, b) {', 'function shownStageText(p, k) {'].map((h) => { const i = code.indexOf(h); return i < 0 ? '' : code.slice(i, code.indexOf('\n', code.indexOf('}', i + h.length)) + 1); }).join('\n');
    ok(fns.length > 100 && !/record_date|submitted_at|source_family|registry|zip|county|brigham|utah/i.test(fns), '2i2k the decision uses only the record\'s own words: no date, source, county or place', fns.length);
  }
  const nums = rows.map((r) => (/Map (\d+)/.exec(r.cells[0]) || [])[1]).filter(Boolean);
  ok(nums.join() === '1,2,3,4,5,6' && evOf(html).every((e) => !/Map \d+/.test(e.html)), '2j the Map numbers live in the Development cell (and match the map); the evidence cell does not repeat them', nums);
  // ---- 2k. the evidence belongs to ITS record: read off the row, compared with the engine's own record, for every record ----
  {
    const byName = Object.fromEntries(W.report.projects.map((p) => [p.name, p]));
    const wrong = rowsOf(html).filter((r) => {
      const p = byName[r.name], c = r.cells[3], href = (/href="([^"]*)"/.exec(c) || [])[1];
      // national-4: the source's credit line, else the publishing agency and dataset the engine took from the source registry
      const att = p.source && (p.source.attribution || (p.source.agency ? p.source.agency + (p.source.feed_ref ? ' (' + p.source.feed_ref + ').' : '.') : null));
      return !p || href !== (p.source && p.source.url).replace(/&/g, '&amp;') || (att ? !c.includes('<p class="da-rv-attr">' + att.replace(/&/g, '&amp;')) : /da-rv-attr/.test(c)) || !c.includes('for ' + p.name.replace(/&/g, '&amp;') + ' (opens in a new tab)');
    }).map((r) => r.name);
    ok(wrong.length === 0, '2k2 in every row the Supporting Evidence link, attribution and link label are THAT record\'s own (engine url, attribution, name), never a neighbour\'s', wrong);
    const pub = rowsOf(html).filter((r) => { const p = byName[r.name]; return p.publisher_event && p.publisher_event.date; });
    ok(pub.length > 0 && pub.every((r) => { const p = byName[r.name]; return r.cells[3].includes(p.publisher_event.label); }), '2k3 a record\'s official event label is in its own evidence cell (' + pub.length + ' records carry one)');
    // the two concepts stay two: an official-record line and a HomeSignal-detected line are separate lines, and a record with only a publisher date is never shown as a detected change
    const onlyPub = rowsOf(html).filter((r) => { const p = byName[r.name]; return p.publisher_event && !(p.homesignal_detected_changes || []).length; });
    ok(onlyPub.length > 0 && onlyPub.every((r) => /Official record:/.test(r.cells[3]) && !/Jody detected/.test(r.cells[3])), '2k4 an official-record date never becomes a HomeSignal-detected change: records with a publisher event and no detected change show only "Official record"', onlyPub.length);
    const det = rowsOf(html).filter((r) => (byName[r.name].homesignal_detected_changes || []).length);
    ok(det.length > 0 && det.every((r) => /Jody detected:/.test(r.cells[3])), '2k5 a record with a ledger-detected change shows it as its own "Jody detected" line', det.length);
    // internal-only lifecycle data stays on the internal page: the customer view's evidence cells never carry it, the review view carries it only in the evidence cell
    ok(!/Jody lifecycle|Ledger first read/.test(html) && rowsOf(viewLife(W)).every((r) => /Jody lifecycle:/.test(r.cells[3]) && !/Jody lifecycle/.test(r.cells.slice(0, 3).join('')) && !/Ledger first read/.test(r.cells.slice(0, 3).join(''))), '2k6 the internal lifecycle line is absent from the customer view and, on the internal page, appears only inside the Supporting Evidence cell');
    // missing evidence is handled safely: nothing invented, the cell still exists, a record with no link has no link
    const bare = clone(W);
    const bp = bare.report.projects.find((p) => p.project_id === 'k-unk');
    delete bp.publisher_event; delete bp.record_date; bp.homesignal_detected_changes = []; bp.source = {};
    const hb2 = view(bare), rb = rowsOf(hb2).find((r) => r.name === bp.name);
    ok(rb && rb.cells.length === 4 && /No supporting evidence supplied for this record\./.test(textOf(rb.cells[3])) && !/<a\b/.test(rb.cells[3]) && !/Official record|Jody detected|da-rv-attr/.test(rb.cells[3]) && rowsOf(hb2).length === 8, '2k7 a record with no event, no change, no attribution and no source still has its four cells; the evidence cell says plainly that none was supplied and invents nothing');
    // a saved report from before newer fields existed renders as it always did: no record_date, no verify, no render block
    const old = clone(W);
    old.render = undefined; old.report.projects.forEach((p) => { delete p.record_date; delete p.homesignal_observation; });
    let ho; try { ho = view(old); } catch (e) { ho = ''; }
    ok(rowsOf(ho).length === 8 && rowsOf(ho).every((r) => r.cells.length === 4 && /<a class="da-rv-link"/.test(r.cells[3])) && !/the view threw/.test(ho), '2k8 an older saved response (no record_date, no render block) renders four cells per row with every link, without migration');
  }
  const mapNums = [...html.matchAll(/<svg class="da-rv-plot[\s\S]*?<\/svg>/g)].map((m) => [...m[0].matchAll(/>(\d+)<\/text>/g)].map((x) => x[1])).flat();
  ok(mapNums.length >= 6 && ['1', '2', '3', '4', '5', '6'].every((n) => mapNums.includes(n)), '2k the numbered markers on the map are the same numbers', mapNums);
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 3. Stage: the engine's stages only, the publisher's own stage beside it, and a stale record says so ------------------------------------------
try {
  const label = (n) => decode((/<span class="da-rv-lifetext">([^<]*)<\/span>/.exec(rowNamed(html, n).cells[1]) || [, ''])[1]);
  // national-6 (2026-11-02): the view's own stage words: Approved; Proposed / Under review; Completed (agency record) for an operating record
  ok(label('Menchaca Apartments') === 'Approved' && label('Riverside Retail Center') === 'Proposed / Under review' && label('Oak Grove Townhomes') === 'Decided (denied or withdrawn)'
    && label('Highway 99 Widening') === 'Completed (agency record)' && label('Fire Station 12') === 'Stage not stated', '3a each Stage cell carries the engine\'s own stage (or lifecycle, or "Stage not stated"): nothing re-derived');
  const allLabels = rowsOf(html).map((r) => label(r.name));
  ok(allLabels.every((l) => ['Approved', 'Proposed / Under review', 'Decided (denied or withdrawn)', 'Permit issued', 'Under construction', 'Completed (agency record)', 'Stage not stated'].includes(l)), '3b no new lifecycle value is invented', allLabels);
  const old = rowNamed(html, 'Willow Creek Plat'), fresh = rowNamed(html, 'Menchaca Apartments');
  ok(/data-da-stale/.test(old.cells[1]) && /Verify:<\/b> Issued Jan 10, 2025, over a year old\. Confirm it is still active\./.test(old.cells[1]), '3c a record whose official date is over a year old carries a concise Verify line IN its Stage cell', textOf(old.cells[1]));
  ok(!/data-da-stale|over a year old/.test(rowsOf(html).filter((r) => r.name !== 'Willow Creek Plat').map((r) => r.cells[1]).join('')), '3d and no other row does: a recent record is never marked stale');
  // ---- 3d2. the Verify line follows the engine's freshness verdict (audit 2026-10-11), and a saved report without one still behaves as before ----
  {
    const withRd = (mut) => { const r = clone(W); const p = r.report.projects.find((x) => x.name === 'Willow Creek Plat'); mut(p.record_date); return r; };
    const stale = (r) => { const h = view(r); const c = rowNamed(h, 'Willow Creek Plat').cells[1]; return { c: textOf(c), has: /data-da-stale/.test(c), brief: textOf(h) }; };
    const base = stale(W);
    ok(base.has && /over a year old/.test(base.c) && /records? carr(?:y|ies) (?:an )?official dates?/.test(base.brief), '3d2a the fixture\'s old record is flagged in its row AND counted in the briefing (the baseline, and the positive control, for the checks below)', base.brief);
    const fo = stale(withRd((e) => { e.verify = { rule: 'freshness-1', reason: 'filing_only', latest_official_date: e.date }; }));
    ok(fo.has && /Verify: Issued Jan 10, 2025\. No later official date is available in the source data used for this report\. Confirm it is still active\./.test(fo.c) && !/over a year old/.test(fo.c), '3d2b a filing_only verdict says Jody holds no later official date, and does not call the project old', fo.c);
    const cleared = stale(withRd((e) => { e.verify = null; }));
    ok(!cleared.has && !/over a year old/.test(cleared.c) && !/records? carr(?:y|ies) (?:an )?official dates?/.test(cleared.brief), '3d2c verify: null (a later official date exists) clears the Verify line AND the briefing count, though the date is still over a year old', cleared);
    const plain = stale(withRd((e) => { e.verify = { rule: 'freshness-1', reason: 'old_date', latest_official_date: e.date }; }));
    ok(plain.has && /Issued Jan 10, 2025, over a year old\. Confirm it is still active\./.test(plain.c), '3d2d an old_date verdict keeps the plain wording');
    const unknown = stale(withRd((e) => { e.verify = { rule: 'freshness-9', reason: 'something_new', latest_official_date: e.date }; }));
    ok(unknown.has && /over a year old/.test(unknown.c) && !/No later official date/.test(unknown.c), '3d2e a verdict with a reason this view does not know still warns, in the plain wording (never silent, never a wrong claim)', unknown.c);
    const saved = stale(withRd((e) => { delete e.verify; }));
    ok(saved.has && /over a year old/.test(saved.c), '3d2f a report saved before the rule (no verify field) is judged by the old flag, exactly as before');
    const savedFresh = stale(withRd((e) => { delete e.verify; e.older_than_a_year = false; }));
    ok(!savedFresh.has, '3d2g and a saved report whose flag says it is not old is not flagged');
    for (const bad of [true, 'old', 7, []]) {
      const m = stale(withRd((e) => { e.verify = bad; }));
      ok(m.has && /over a year old/.test(m.c), '3d2h a malformed verify (' + JSON.stringify(bad) + ') is not trusted: the old flag decides, so it can never silence a warning', m.c);
    }
    ok(!/undefined|null|NaN/.test(fo.c + plain.c + unknown.c), '3d2i no placeholder text in any verdict wording');
  }
  const dec = rowNamed(html, 'Oak Grove Townhomes');
  ok(!/Source agency status/.test(dec.cells[1]) && /da-rv-decided/.test(dec.cells[1]), '3e a Decided record shows the Decided stage and no invented publisher stage');
  // the publisher's stage is shown verbatim and escaped; absent when the engine has none
  const two = clone(W); two.report.projects.find((p) => p.project_id === 'k-approved').publisher_stage = '<b>Final</b> review';
  ok(/Source agency status: &lt;b&gt;Final&lt;\/b&gt; review/.test(rowNamed(view(two), 'Menchaca Apartments').cells[1]), '3f the publisher\'s stage is escaped text');
  const none = clone(W); delete none.report.projects.find((p) => p.project_id === 'k-approved').publisher_stage;
  ok(!/Source agency status/.test(rowNamed(view(none), 'Menchaca Apartments').cells[1]), '3g with none stated there is no Agency stage line (nothing is guessed)');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 4. Quality-of-Life Impact: one canonical rule, qualified, no invented measurement ------------------------------------------------------------------
try {
  const qol = (n) => textOf(rowNamed(html, n).cells[2]).replace(/^Quality-of-Life Impact: /, '');
  const kinds = Object.fromEntries(rowsOf(html).map((r) => [r.name, (/data-da-qol="([^"]*)"/.exec(r.html) || [])[1]]));
  // national-6 (2026-11-02): a note is "documented" when it states what the record documents (the engine's relevance basis)
  ok(kinds['Menchaca Apartments'] === 'documented' && kinds['Oak Grove Townhomes'] === 'denied_or_withdrawn' && Object.values(kinds).every(Boolean), '4a every row carries one impact kind, and a Decided record is "denied or withdrawn"', kinds);
  ok(rowsOf(html).every((r) => /does not specify a construction schedule or potential impacts on nearby properties|states no dates|not stated|does not state|Confirm the outcome|not site-verified|no effect is established/i.test(textOf(r.cells[2]))), '4b every impact text is qualified (says what the record does not state, or asks to confirm)', rowsOf(html).map((r) => textOf(r.cells[2])));
  const joined = rowsOf(html).map((r) => textOf(r.cells[2])).join(' ');
  ok(!/\d/.test(joined) && !/property value|home value|price|appreciat|increase in value|score|rating|decibel|minutes|percent|%/i.test(joined), '4c no number, score, rating, measurement or property-value prediction appears in any impact cell', joined.match(/.{15}(\d|value|price|score).{15}/i));
  // national-6 (2026-11-02): the note is keyed by what the record documents (relevance basis), never by stage; a record with no basis gets the scope-only sentence, never a Type warning
  // 2026-11-03: a record the agency completed says so and gets no "while the work is under way"
  const done = V.qolImpact({ type: { key: 'residential' }, relevance: { basis: 'demolition' }, lifecycle: { key: 'operating' } }).text;
  ok(V.qolImpact({ type: { key: 'residential' }, relevance: { basis: 'demolition' }, lifecycle: { key: 'approved' } }).text === V.qolImpact({ type: { key: 'commercial' }, relevance: { basis: 'demolition' }, lifecycle: { key: 'proposed' } }).text
    && /completed or closed/.test(done) && !/under way/.test(done)
    && V.qolImpact({ type: { key: 'commercial' } }).kind === 'unknown' && !/noise|traffic|view/i.test(V.qolImpact({ type: { key: 'commercial' } }).text), '4d the note is keyed by the documented basis only (not the Type; a completed record says so); without a basis no generic warning is attached');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 5b. source links and long text ---------------------------------------------------------------------------------------------------------------
try {
  const links = [...html.matchAll(/<table[\s\S]*?<\/table>/g)][0][0];
  ok(!/https?:\/\//.test(textOf(links)) && !/example\.gov/.test(textOf(links)) && (links.match(/class="da-rv-link"/g) || []).length === 8, '5b-a the table shows a short "Official source" label, never a raw address (8 links, 0 visible URLs)');
  ok(/Official (source|record|agency database)/.test(textOf(links)) && [...links.matchAll(/class="da-rv-link" href="([^"]*)"/g)].every((m) => /^https:\/\/example\.gov\/records\/k-/.test(m[1])), '5b-b each link still points at that record\'s own address');
  ok(!/da-rv-url/.test(html + V.CSS) && !/example\.gov/.test(textOf(html)), '5b-c no raw web address is printed anywhere: every record shows only the short "Official source" link, which stays clickable in a saved PDF');
  const longName = 'The Extraordinarily Long Named Mixed-Use Redevelopment Of The Former Downtown Industrial Warehouse District And Adjacent Waterfront Parcels Along The River Phase 2B';
  const ln = clone(W); ln.report.projects.find((p) => p.project_id === 'k-approved').name = longName;
  ln.report.projects.find((p) => p.project_id === 'k-approved').source.url = 'https://example.gov/' + 'very-long-path-segment/'.repeat(12) + 'record?id=1';
  const hl = view(ln);
  // national-6 (2026-11-02): the row leads with a concise title cut at a whole word, and the full name is kept, whole, as the row's "Documented scope"
  const lr = rowsOf(hl).find((r) => r.name.endsWith('\u2026') && longName.startsWith(r.name.slice(0, -1)));
  ok(lr && lr.name.length <= 141 && /[\s]/.test(longName[lr.name.length - 1] || ' ') && decode(lr.cells[3]).includes('Documented scope:</span> ' + longName) && /overflow-wrap:anywhere|word-break/.test(V.CSS),
    '5b-e a very long name is shown as a concise title cut at a whole word, the full name is kept in Documented scope, and the stylesheet lets long text wrap', lr && lr.name);
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }


// ---- 4. nothing internal reaches the page ----------------------------------------------------------------------------------------------------------
try {
  const FORBIDDEN = [
    'storage_blockers', 'storable', 'INTERNAL_VIEW', 'CONTAINS_UNCLEARED_SOURCE', 'source_family', 'source_families_in_report', FAM_A, FAM_B, 'wsdot-', 'austin-site',
    'change_ready', 'observation_count', 'first_observed_at', 'last_observed_at', 'homesignal_observation', 'content_hash', 'report_id', 'assessment_basis',
    'records_returned_for_this_radius', 'RECORDS_NOT_TRACEABLE', 'AREA_TRUNCATED', 'SOURCE_NOT_FULLY_READ', 'LIMITED_COVERAGE', 'REPORT_READY',
    'CHANGE_READY', 'OUTSIDE_COVERAGE', 'Signed paid pilots', 'Verdict', 'NOT YET', 'distances_mi', 'project_id', 'source_key', 'feature_id', 'record_kind',
    'date_kind', 'submitted_at', 'type_raw', 'publisher_event', 'detected_at', 'event_type', 'rights', 'allowlist', 'audit', 'debug', 'zip_supported',
  ];
  const WORD = [/\bHOLD\b/, /\bCLEARED\b/, /\bhash\b/i, /\bdebug\b/i];
  const trunc = { ...RICH, rows: RICH.rows.map((r, i) => (i === 0 ? { ...r, has_more: true } : r)) };
  const WTRUNC = await wire(trunc);
  const outputs = { customer: html, cold: htmlCold, 'empty customer (no source family)': htmlNone, internal: htmlInt, truncated: view(WTRUNC) };
  ok(WTRUNC.report.coverage.limitations.some((l) => l.code === 'AREA_TRUNCATED'), '4a (control) the truncated fixture really carries the AREA_TRUNCATED limitation, whose code must not print');
  for (const [name, out] of Object.entries(outputs)) {
    const hits = FORBIDDEN.filter((f) => out.includes(f)).concat(WORD.filter((w) => w.test(out)).map(String));
    ok(hits.length === 0, '4b the ' + name + ' output contains none of the ' + (FORBIDDEN.length + WORD.length) + ' internal strings', hits);
  }
  const dirty = html + ' storage_blockers HOLD wsdot-project-delivery-plan-proposed';
  ok(['storage_blockers', 'wsdot'].every((f) => dirty.includes(f)) && WORD[0].test(dirty), '4c (control) the scan is able to see an internal string when one is there');
  ok(htmlInt.includes('Menchaca Apartments') && rowsOf(htmlInt).length >= 8, '4d the internal-view response renders its records like any other, with no internal label (the caller owns any "internal" framing)');
  const risky = /project|source|family|registry|hold|clear|hash|blocker/i;
  ok(attrs(html).every(([k, v]) => !risky.test(k + ' ' + v) || k === 'href'),
    '4e no attribute name or value carries an id, a family, a registry value or a rights word (links excepted)', attrs(html).filter(([k, v]) => risky.test(k + ' ' + v) && k !== 'href').slice(0, 5));
  ok(attrs(html).length > 40, '4e (control) there were attributes to scan (' + attrs(html).length + ')');
  const ALLOWED_ATTRS = new Set(['class', 'aria-label', 'aria-hidden', 'data-lifecycle', 'data-da-qol', 'href', 'target', 'rel', 'viewBox', 'width', 'height', 'focusable', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'cx', 'cy', 'r', 'x', 'y', 'rx', 'd',
    // the 100526 layout: stage badges, the filters, the map, the action bar
    'data-stage', 'data-da-type', 'data-da-stage', 'data-da-filter', 'data-da-ovhost', 'data-da-briefhost', 'data-da-value', 'aria-pressed', 'type', 'role', 'scope', 'transform', 'text-anchor', 'dy', 'aria-disabled', 'hidden']);
  const seen = new Set(Object.values(outputs).flatMap((o) => attrs(o).map(([k]) => k)));
  ok([...seen].every((k) => ALLOWED_ATTRS.has(k)) && seen.has('data-lifecycle') && seen.has('href'), '4e2 the only attribute NAMES that ever appear are the closed set of presentation ones: no id, no data-id, no title, no style, no other data-*', [...seen].filter((k) => !ALLOWED_ATTRS.has(k)));
  ok(!/<(script|iframe|object|embed|form|input|img|select|textarea)\b/i.test(html) && !/\son[a-z]+=/i.test(html), '4f the output has no script, frame, form, input or event-handler attribute');
  const buttons = [...html.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]);
  ok(buttons.length > 0 && buttons.every((b) => /\stype="button"/.test(b)), '4f2 its only controls are type="button" buttons (the filters and the action bar), so nothing submits anywhere', buttons.length);
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 5. coverage: the engine's own words, never "no activity" ------------------------------------------------------------------------------------
try {
  const lim = WNONE.report.coverage.limitations.map((l) => l.text);
  ok(lim.length === 1 && lim[0] === 'Some records near this address are not included because their official source is not identified.', '5a the engine\'s limitation text when records cannot be traced', lim);
  const ev = sec(htmlNone, 'evidence').html;
  ok(ev.includes('<li>' + lim[0] + '</li>'), '5b a LIMITED_COVERAGE report with zero records shows the engine\'s limitation text verbatim');
  const ABSENCE = /\bno ((recent|new|official) )*(development )?activity|\bno (development|projects?|records?|changes?)( were| was)? (found|nearby|in this area|to report)|\bnothing (was |is )?(found|nearby|happening)|\bno development (was )?found|\bnothing to report|\b0 (projects|records)/i;
  ok(ABSENCE.test('No development activity found near this address') && ABSENCE.test('Nothing nearby') && ABSENCE.test('no recent official activity'), '5c (control) the absence pattern matches the claims it is meant to catch');
  ok(!ABSENCE.test(textOf(htmlNone)), '5d the empty report makes no claim that nothing is happening (hard rule 66: no activity is not the same as no coverage)', textOf(htmlNone));
  ok(textOf(htmlNone).includes(V.DISCLOSURE) && textOf(htmlNone).includes(V.SCOPE_LINE) && textOf(htmlNone).includes(V.SCOPE_NOTE), '5e the standard disclosure and both scope lines are on it');
  ok(/da-rv--empty/.test(htmlNone) && !/da-rv--empty/.test(html), '5f an empty report is marked so its limitation text is drawn prominently');
  const nothingNear = await wire({ rows: [], projects: [], ledger: [], events: [], health: [] });
  ok(nothingNear.report.projects.length === 0 && nothingNear.report.coverage.limitations.length === 0, '5g (control) a zero-record, no-limitation report exists in the engine', nothingNear.report.coverage.limitations);
  const hn = view(nothingNear);
  ok(keysOf(hn) === 'outcome,evidence' && sec(hn, 'outcome').label === 'No data ingested' && !ABSENCE.test(textOf(hn)) && !/<ul class="da-rv-lims">/.test(hn),
    '5h it says "No data ingested", renders the scope and disclosure, and makes no statement of absence either (a query that returns nothing is not proof, plan line 1338)', keysOf(hn));

  // ---- the outcome, in the founder's words (ruling R5, 2026-10-02): "No development activity" vs "No data ingested" ----
  const out = sec(htmlNone, 'outcome');
  ok(out && out.label === 'No data ingested' && /<h2 class="da-rv-h2">No data ingested<\/h2>/.test(out.html) && / da-rv-hero/.test(out.cls),
    '5j the shipped state: the empty report leads with "No data ingested"', out && out.label);
  // national-6 (2026-11-02): the customer-visible brand is Jody
  ok(textOf(out.html).includes('Jody cannot yet confirm it receives official development records for this address, so this report cannot say whether there is development nearby. It is not a finding that there is no development.'),
    '5k and says in plain words that it is HomeSignal\'s gap, not a finding about the area', textOf(out.html));
  ok(JSON.stringify(Object.fromEntries(Object.entries(V.OUTCOMES).map(([k, o]) => [k, o.title]))) === JSON.stringify({ NO_DATA_INGESTED: M.ACTIVITY_LABELS.NO_DATA_INGESTED, NO_DEVELOPMENT_ACTIVITY: M.ACTIVITY_LABELS.NO_DEVELOPMENT_ACTIVITY, NO_SIGNIFICANT_CHANGES: M.ACTIVITY_LABELS.NO_SIGNIFICANT_CHANGES }),
    '5l the view\'s three titles are the engine\'s labels, word for word');
  { // activity-outcome-2 (founder 2026-11-02): records read and all left out
    const q = (rj, lim) => { const x = clone(WNONE); x.report.activity = { outcome: 'NO_SIGNIFICANT_CHANGES', label: 'No significant nearby changes found', rule_version: 'activity-outcome-2', records_judged: rj };
      if (lim) x.report.coverage = Object.assign({}, x.report.coverage, { limitations: [{ code: 'SOURCE_NOT_FULLY_READ', text: 'A source was not fully read.' }] }); return textOf(V.html(x, {})); };
    const all = q({ total: 4, routine: 4, undescribed: 0, temporary_ended: 0 });
    ok(/No significant nearby changes found/.test(all) && /Jody checked 4 official records (within [\d.]+ miles? of|near) this property\. All of them describe routine work, such as interior remodels, repairs and office fit-outs\. This is limited to the connected sources listed under Official evidence & coverage\./.test(all)
      && !/No data ingested|Records left out of this report|could still matter/.test(all), '5l2 all routine: the founder\'s wording, with the count, and no "No data ingested"', all.slice(0, 500));
    const mix = q({ total: 4, routine: 2, undescribed: 1, temporary_ended: 1 });
    ok(/2 describe routine work, such as interior remodels, repairs and office fit-outs; 1 does not say what the work is, or when a temporary activity takes place; 1 was a temporary activity that has ended\. This is limited to/.test(mix)
      && /could still matter: check it at its official source\./.test(mix), '5l3 mixed: each kind is counted, and an undescribed record is flagged as possibly mattering', mix.slice(0, 600));
    const bad = q({ total: 4, routine: 3, undescribed: 0, temporary_ended: 0 });
    ok(/None of the records Jody read (within [\d.]+ miles? of|near) this property met this report's criteria for a nearby change\. This is limited to/.test(bad) && !/checked 4/.test(bad), '5l4 counts that do not add up are not printed', bad.slice(0, 400));
    const lim = q({ total: 1, routine: 1, undescribed: 0, temporary_ended: 0 }, true);
    ok(/It describes routine work/.test(lim) && /Not every source was read in full, so this is not a complete answer/.test(lim), '5l5 one record, singular; a limitation says the answer is not complete', lim.slice(0, 500));
    { // the read-failure sentence needs explicit read-failure evidence, never just any limitation
      const SENT = /At least one connected source could not be read in full, so its records may be missing from this report\./;
      const w = (lims, cats) => { const y = clone(WNONE); y.report.activity = { outcome: 'NO_SIGNIFICANT_CHANGES', label: 'No significant nearby changes found', rule_version: 'activity-outcome-2' };
        y.report.coverage = Object.assign({}, y.report.coverage, { limitations: lims });
        if (cats === null) delete y.report.coverage.categories; else y.report.coverage.categories = Object.assign({ rule: 'coverage-categories-2', connected: [], not_connected: [], not_established: [] }, cats);
        return textOf(V.html(y, {})); };
      const FAIL = [{ code: 'SOURCE_NOT_FULLY_READ', text: 'x' }];
      ok(SENT.test(w(FAIL, {})), '5l6a an incomplete source read shows the read-failure sentence');
      ok(!SENT.test(w([], { not_connected: [{ label: 'Building permits' }] })) && /No connected source covers Building permits/.test(w([], { not_connected: [{ label: 'Building permits' }] })), '5l6b missing category coverage alone does not claim a failed read (its own sentence still shows)');
      ok(!SENT.test(w([], { not_established: [{ label: 'Building permits' }] })) && /Coverage is not established for Building permits/.test(w([], { not_established: [{ label: 'Building permits' }] })), '5l6c unknown category coverage alone does not claim a failed read');
      ok(!SENT.test(w([{ code: 'AREA_TRUNCATED', text: 'This area holds more records than one report can carry; the list is incomplete.' }], {})), '5l6d an unrelated limitation alone does not claim a failed read');
      ok(SENT.test(w(FAIL, null)), '5l6e the sentence appears with no category-coverage metadata at all');
      ok(SENT.test(w(FAIL, { not_connected: [{ label: 'Building permits' }] })) && /No connected source covers Building permits\. At least one connected source could not be read/.test(w(FAIL, { not_connected: [{ label: 'Building permits' }] })), '5l6f with category coverage too, the coverage sentences come first and the read-failure sentence follows');
      { // both read-completeness messages decide from the same evidence: BODY ("Not every source was read in full") and CAVEAT (the sentence above)
        const BODY = /Not every source was read in full, so this is not a complete answer/, INC = /Some records near this property are not included in this report, so the list may be incomplete/;
        const both = (t) => ({ body: BODY.test(t), cav: SENT.test(t), inc: INC.test(t) });
        const cases = [
          ['explicit failed read', w(FAIL, {}), { body: true, cav: true, inc: false }],
          ['missing categories only', w([], { not_connected: [{ label: 'Building permits' }] }), { body: false, cav: false, inc: false }],
          ['unknown coverage only', w([], { not_established: [{ label: 'Building permits' }] }), { body: false, cav: false, inc: false }],
          ['an unrelated limitation only', w([{ code: 'SOMETHING_ELSE', text: 'Unrelated.' }], {}), { body: false, cav: false, inc: false }],
          ['no limitations', w([], null), { body: false, cav: false, inc: false }],
          ['truncation (its own explicit limitation)', w([{ code: 'AREA_TRUNCATED', text: 'This area holds more records than one report can carry; the list is incomplete.' }], {}), { body: false, cav: false, inc: true }],
          ['records not loaded', w([{ code: 'RECORDS_NOT_LOADED', text: 'Some records found near this location could not be loaded for this report, so the list may be incomplete.' }], {}), { body: false, cav: false, inc: true }],
          ['failed read and truncation together', w([FAIL[0], { code: 'AREA_TRUNCATED', text: 'x' }], {}), { body: true, cav: true, inc: true }]
        ];
        cases.forEach(([name, text, want]) => ok(JSON.stringify(both(text)) === JSON.stringify(want), '5l7 read-completeness messages: ' + name, both(text)));
        ok(/This area holds more records than one report can carry; the list is incomplete\./.test(w([{ code: 'AREA_TRUNCATED', text: 'This area holds more records than one report can carry; the list is incomplete.' }], {})), '5l7 a truncation limitation is still listed in full under Official evidence & coverage, never hidden');
      }
    }
  }
  const proven = clone(WNONE); proven.report.activity = { outcome: 'NO_DEVELOPMENT_ACTIVITY', label: 'No development activity', rule_version: 'activity-outcome-1' };
  const hp = view(proven), op = sec(hp, 'outcome');
  ok(op && op.label === 'No development activity' && textOf(op.html).startsWith('No development activity Jody\'s official development records for this address are coming in, and they show no development within 0.5 miles of this property.'),
    '5m once the engine can prove it, the empty report says "No development activity" and the radius it covers', op && textOf(op.html));
  const p1 = clone(proven); p1.report.radius_mi = 1;
  ok(/within 1 mile of this property\./.test(textOf(sec(view(p1), 'outcome').html)), '5n one mile is "1 mile"');
  const p2 = clone(proven); delete p2.report.radius_mi;
  ok(/show no development near this property\./.test(textOf(sec(view(p2), 'outcome').html)), '5n with no radius stated it says "near this property" and invents none');
  const labelLies = clone(WNONE); labelLies.report.activity = { outcome: 'NO_DATA_INGESTED', label: 'No development activity', rule_version: 'activity-outcome-1' };
  ok(sec(view(labelLies), 'outcome').label === 'No data ingested', '5o the words come from the outcome CODE, never the label text: a label that disagrees with its code cannot become a claim');
  const shownButSaysEmpty = clone(W); shownButSaysEmpty.report.activity = { outcome: 'NO_DEVELOPMENT_ACTIVITY', label: 'No development activity', rule_version: 'activity-outcome-1' };
  const shownButIngested = clone(W); shownButIngested.report.activity = { outcome: 'NO_DATA_INGESTED', label: 'No data ingested', rule_version: 'activity-outcome-1' };
  ok(!sec(view(shownButSaysEmpty), 'outcome') && !sec(view(shownButIngested), 'outcome') && !sec(html, 'outcome'),
    '5p a report that carries projects never shows an empty-report outcome, whatever the outcome field says');
  const noField = clone(WNONE); delete noField.report.activity;
  const odd = clone(WNONE); odd.report.activity = { outcome: 'NO_ACTIVITY' };
  const notObj = clone(WNONE); notObj.report.activity = 'NO_DEVELOPMENT_ACTIVITY';
  ok([noField, odd, notObj].every((r) => keysOf(view(r)) === 'evidence'), '5q an older response with no outcome, or an outcome the view does not know, shows no outcome block: the view never infers one from an empty list');
  ok(W.report.activity.outcome === 'DEVELOPMENT_SHOWN' && WNONE.report.activity.outcome === 'NO_DATA_INGESTED' && WINT.report.activity.outcome === 'DEVELOPMENT_SHOWN',
    '5r (control) the engine sends the outcome these tests read: development shown when traceable records are shown, "No data ingested" when none can be traced');
  const DIST = /\d\.\d mi\b|Under 0\.1 mi/;
  ok(DIST.test(textOf(html)) && DIST.test(textOf(htmlCold)), '5i (control) with render present, distances are shown');
  const noRender = clone(W); delete noRender.render;
  const emptyRender = clone(W); emptyRender.render = { distances_mi: {} };
  const junkRender = clone(W); junkRender.render = { distances_mi: { 'k-approved': 'near', 'k-first': -1, 'k-proposed': NaN, 'k-decided': null } };
  for (const [name, r] of [['render absent', noRender], ['render with no distances', emptyRender], ['render with unusable distances', junkRender]]) {
    const h = view(r);
    ok(!DIST.test(textOf(h)) && rowsOf(h).length >= 8, '5j ' + name + ': no distance anywhere, and the cards still render');
  }
  ok(/Under 0\.1 mi/.test(textOf(view({ ...clone(W), render: { distances_mi: { 'k-approved': 0.04 } } }))), '5k a distance under a tenth of a mile is shown as such, not as 0.0');
  const wh = await wire({ ...RICH, health: [{ registry_id: FAM_A, fetch_failures_24h: 2, blocked_24h: 0, truncated_24h: 0 }] });
  ok(wh.report.coverage.limitations.some((l) => l.code === 'SOURCE_NOT_FULLY_READ') && /<li>One or more official sources for this area could not be fully read recently\.<\/li>/.test(view(wh)),
    '5l a source that could not be fully read is disclosed in the engine\'s words');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 6. escaping, links, and the address ----------------------------------------------------------------------------------------------------
try {
  const evil = '<script>alert(1)</script>';
  const inj = clone(W);
  const P = (k) => inj.report.projects.find((p) => p.project_id === k);
  P('k-approved').name = evil; P('k-approved').publisher_stage = '"><img src=x onerror=alert(1)>'; P('k-approved').type = { key: 'residential', label: '<b>Residential</b>' };
  P('k-approved').source.attribution = '<i>Data</i> & "co"'; P('k-approved').lifecycle.label = '<u>Approved</u>';
  P('k-approved').homesignal_detected_changes[0].changes[0] = { field: '<f>', from: '<from>', to: evil };
  P('k-approved').publisher_event.label = '<em>Issued</em>';
  inj.report.coverage.limitations.push({ code: 'X', text: '<svg onload=alert(1)>' });
  const hi = V.html(inj, { subject: '742 "Evergreen" <b>Terrace</b>' });
  ok(!/<script|<img|<svg onload|<i>|<u>|<em>|<f>|<from>/.test(stripShapes(hi)), '6a no injected element survives: every publisher, ledger, engine and caller string is escaped');
  ok(hi.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && hi.includes('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;') && hi.includes('&lt;i&gt;Data&lt;/i&gt; &amp; &quot;co&quot;')
    && hi.includes('<span class="da-rv-sub da-rv-sub--type">Jody type: &lt;b&gt;Residential&lt;/b&gt;') && hi.includes('&lt;svg onload=alert(1)&gt;') && hi.includes('742 &quot;Evergreen&quot; &lt;b&gt;Terrace&lt;/b&gt;'), '6b and the text is there, escaped, not dropped');
  ok(attrs(hi).length > 40 && attrs(hi).every(([k]) => !/^on/i.test(k)), '6c no attribute named on* exists in the output');
  const hero = clone(W); hero.report.projects.find((p) => p.project_id === 'k-op').name = evil;
  const hh = view(hero);
  ok(!/<script/.test(hh) && /<span class="da-rv-name">&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/span>/.test(hh),
    '6c2 a hostile name on an operating record row is escaped too');
  const links = clone(W);
  const L = (k, u) => { links.report.projects.find((p) => p.project_id === k).source.url = u; };
  L('k-approved', 'javascript:alert(1)'); L('k-first', 'JAVASCRIPT:alert(1)'); L('k-proposed', 'ftp://example.gov/x'); L('k-decided', 'https://example.gov/a b');
  L('k-old-appr', '//example.com/x'); L('k-op', 'data:text/html,<script>alert(1)</script>'); L('k-unk', 'https://evil.example/"onmouseover="alert(1)'); L('k-sched', 'https://example.gov/ok?x=1&y=2');
  const hl = view(links);
  const hrefs = [...hl.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  ok(hrefs.length > 0 && [...new Set(hrefs)].join() === 'https://example.gov/ok?x=1&amp;y=2', '6d of eight source URLs only the real http(s) one is linked, wherever it is linked (the table row and the card): not javascript:, JAVASCRIPT:, ftp:, a space, protocol-relative, data:, a quote', hrefs);
  ok(!/\sonmouseover=/.test(hl), '6e the quote-carrying URL did not become an attribute');
  const real = [...html.matchAll(/<a class="da-rv-link" href="([^"]*)" target="_blank" rel="noopener noreferrer">/g)];
  const nLinks = [...html.matchAll(/<a\b/g)].length;
  const inTable = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].reduce((a, t) => a + (t[0].match(/<a\b/g) || []).length, 0);
  const linkCells = rowsOf(html).map((r) => r.cells.map((c) => (c.match(/<a\b/g) || []).length));
  ok(real.length === nLinks && inTable === 8 && real.length === inTable && real.every((m) => /^https?:\/\//.test(m[1])), '6f every link on a normal report is http(s), opens in a new tab, with noopener noreferrer, and there is exactly one per record (8 records, 8 links, none outside the table)', [real.length, inTable]);
  ok(linkCells.length === 8 && linkCells.every((c) => c.join() === '0,0,0,1'), '6f2 each record\'s one source link is in its FOURTH cell (Supporting Evidence) and in none of the other three', linkCells);
  ok(/Official (?:source|record|agency database) <span aria-hidden="true">→<\/span><span class="da-rv-sr"> for Menchaca Apartments \(opens in a new tab\)<\/span>/.test(html), '6g a link\'s accessible name carries the record it belongs to');
  const subj = '742 Evergreen Terrace, Springfield, OR 97477';
  const hs = V.html(W, { subject: subj });
  ok(hs.split(subj).length - 1 === 1 && /<p class="da-rv-addr">742 Evergreen Terrace, Springfield, OR 97477<\/p>/.test(hs), '6h the caller\'s address appears exactly once, as the header text');
  ok(attrs(hs).every(([, v]) => !/742|Evergreen|Springfield|97477/i.test(v)) && !/href="[^"]*(742|Evergreen)/i.test(hs), '6i it appears in no attribute value of any kind: not an href, data-*, id, class or aria-label, and in no URL');
  const addrXss = V.html(W, { subject: '"><script>alert(1)</script>' });
  ok(!/<script/.test(addrXss) && /&quot;&gt;&lt;script&gt;/i.test(addrXss), '6j a hostile address string is escaped');
  ok(/<p class="da-rv-addr">Address unavailable<\/p>/.test(V.html(W)) && /Address unavailable/.test(V.html(W, { subject: '   ' })) && /Address unavailable/.test(V.html(W, { subject: 42 })), '6k no address supplied (a purged report): the header says "Address unavailable" and shows nothing else');
  const attr = Object.fromEntries(evOf(html).map((e) => [e.name, /<p class="da-rv-attr">([^<]*)<\/p>/.exec(e.html)?.[1] ?? null]));
  // national-4: a source with no credit line names its publishing agency and dataset (the source registry's), so no record is anonymous
  const riverside = W.report.projects.find((p) => p.name === 'Riverside Retail Center');
  ok(attr['Menchaca Apartments'] === 'Data: WSDOT' && riverside && !riverside.source.attribution && riverside.source.agency
    && attr['Riverside Retail Center'] === riverside.source.agency + ' (' + riverside.source.feed_ref + ').',
    '6l a source\'s required credit line is shown with its record; a source with none shows its registry agency and dataset instead of nothing', attr);
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 7. it shows what the engine gave, in the order it gave it, and changes nothing --------------------------------------------------------------------
try {
  const before = JSON.stringify(W);
  const a = view(W), b = view(W);
  ok(JSON.stringify(W) === before && a === b, '7a the view does not mutate the response and gives the same output twice');
  const rev = clone(W);
  rev.report.sections.recent_official_activity = rev.report.sections.recent_official_activity.slice().reverse();
  rev.report.sections.by_stage.proposed = rev.report.sections.by_stage.proposed.slice().reverse();
  const hr = view(rev);
  const propRows = (h) => rowsOf(h).filter((r) => /data-da-stage="proposed"/.test(r.attrs)).map((r) => r.name).join();
  ok(propRows(html) === 'Oak Grove Townhomes,Lakeline Medical Office,Riverside Retail Center,Planned Bridge Replacement' && propRows(hr) === 'Planned Bridge Replacement,Riverside Retail Center,Lakeline Medical Office,Oak Grove Townhomes', '7b the view sorts nothing: a reversed engine list is a reversed run of rows', [propRows(html), propRows(hr)]);
  const ghost = clone(W);
  ghost.report.sections.by_stage.approved.push('no-such-project', 'k-approved');
  ok(rowsOf(view(ghost)).filter((r) => /data-da-stage="approved"/.test(r.attrs)).length === 2, '7d an id the report does not carry is skipped, and a repeated id is shown once');
  const hist = sec(html, 'history').html;
  const items = hist.split(/<li class="da-rv-hist"[^>]*>/).slice(1);
  ok(items.length === 6 && items.map((i) => decode(/<h3 class="da-rv-title">([\s\S]*?)<\/h3>/.exec(i)[1])).join() === 'Menchaca Apartments,Lakeline Medical Office,Highway 99 Widening,Oak Grove Townhomes,Fire Station 12,Riverside Retail Center',
    '7e Change History lists the records that have a detected change or a publisher event, in the engine\'s order', items.length);
  const men = items[0];
  // national-6 (2026-11-02): lanes read "Recent official activity" (or "Recent filing" for a filing) and "Jody detected"; the ledger's event is "Agency status change"
  ok(/<h4 class="da-rv-h4">Recent official activity<\/h4><p class="da-rv-p">Issued · Sep 24, 2026<\/p>/.test(men) && /<h4 class="da-rv-h4">Jody detected<\/h4>/.test(men), '7f a record with both has two separate, labelled lanes: the official record, and Jody detected');
  ok(textOf(men).includes('Agency status change · detected Sep 27, 2026') && textOf(men).includes('Source agency status: Pending → Advertised') && textOf(men).includes('Jody stage: Proposed / Under review → Approved'),
    '7g the detected change states from and to, in plain field names, in the order the ledger gave them', textOf(men));
  const fst = items[1];
  ok(!/Recent official activity|Recent filing/.test(fst) && /Newly detected record · detected Sep 26, 2026/.test(textOf(fst)) && /Jody stage: not stated → Proposed \/ Under review/.test(textOf(fst)), '7h a record with only a detected change has only that lane, and an unstated prior value reads "not stated"');
  ok(!/Jody detected/.test(items[2]) && /Recent official activity|Recent filing/.test(items[2]), '7i a record with only a publisher event has only the official-record lane');
  const h7j = sec(view(await wire({ rows: [row('q1', 0.4, FAM_A)], projects: [proj('q1', FAM_A, { status: 'Approved', date_kind: 'issued', submitted_at: '2025-02-01' })] })), 'history');
  ok(h7j && !/da-rv-hist/.test(h7j.html) && textOf(h7j.html) === 'Change History Change history begins once Jody has observed these records at least twice.',
    '7j with neither, Change History says when it will start (no ledger observation yet), and lists nothing', h7j && textOf(h7j.html));
  const ready = await wire({ rows: [row('q1', 0.4, FAM_A)], projects: [proj('q1', FAM_A, { status: 'Approved', date_kind: 'issued', submitted_at: '2025-02-01' })], ledger: [{ identity_key: 'q1', registry_id: FAM_A, comparable: true, change_ready: true, observation_count: 2, first_observed_at: '2026-09-20T19:00:00Z', last_observed_at: '2026-09-28T19:30:00Z' }] });
  ok(textOf(sec(view(ready), 'history').html) === 'Change History Jody\u2019s change history for these records starts on Sep 20, 2026. Since then it has recorded no status change for the projects in this report.' && ready.report.coverage.change_ready === true,
    '7j2 once HomeSignal has observed them twice, it says when its history starts and that it recorded no status change since (the ledger\'s own readiness)');
  const unk = clone(W);
  unk.report.projects.find((p) => p.project_id === 'k-first').homesignal_detected_changes[0].event_type = 'brand_new_type';
  unk.report.projects.find((p) => p.project_id === 'k-first').homesignal_detected_changes[0].changes[0].field = 'some_new_field';
  const hu = textOf(view(unk));
  ok(!/brand_new_type|some_new_field/.test(hu) && /Change detected/.test(hu) && /Some new field/.test(hu), '7k an event type outside the ledger\'s vocabulary is never printed raw; an unknown field is shown as plain words');
  ok(/Search radius 0\.5 miles · ZIP 97477/.test(textOf(html)) && /Generated Sep 29, 2026/.test(textOf(html)) && /Recent means the last 90 days before Sep 29, 2026\./.test(textOf(html)),
    '7l the header and the evidence section state the radius, the ZIP, the as-of day and what "recent" means, from the report\'s own fields');
  ok(textOf(html).startsWith('JODY Development Activity 742 Evergreen Terrace'), '7m the eyebrow is JODY Development Activity (founder 2026-10-14, audit F4), then the property');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 8. a response that is not a report ------------------------------------------------------------------------------------------------------------------
try {
  const junk = [undefined, null, 5, 'x', [], {}, { status: 'OK' }, { status: 'OK', report: {} }, { status: 'OK', report: { projects: [], sections: null } }, { status: 'ADDRESS_NOT_RESOLVED', report: null, stored: false },
    { status: 'OUTSIDE_COVERAGE', zip: '99999', report: null, stored: false }, { status: 'error' }];
  let threw = false, outs = [];
  try { outs = junk.map((j) => V.html(j, { subject: ADDRESS })); } catch (e) { threw = String(e); }
  ok(!threw && outs.length === junk.length && outs.every((o) => o === ''), '8a a response that carries no report renders as an empty string and never throws (the caller owns those messages)', threw || outs);
  ok(junk.every((j) => V.renderable(j) === false) && V.renderable(W) === true, '8b renderable() says so, and is true for a real report');
  const sparse = { status: 'OK', report: { as_of: '2026-09-29', projects: [{ project_id: 'a' }, null, 7, { project_id: 5 }], sections: { what_changed_recently: ['a'], recent_official_activity: 'a', by_lifecycle: { approved: ['a'], proposed: null } } } };
  let t2 = false, hs = '';
  try { hs = V.html(sparse, { showLifecycle: true }); } catch (e) { t2 = String(e); }
  ok(!t2 && /Unnamed record/.test(hs) && /Lifecycle unknown/.test(hs) && !/<a\b/.test(hs) && keysOf(hs) === 'filters,records,history,evidence' && rowsOf(hs).length === 1,
    '8c a sparse or malformed report (an older one, with only by_lifecycle) still renders what it can: an unnamed record in Approved, an unknown lifecycle, no link, no claim', t2 || keysOf(hs));
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 9. the words are the plan's, quoted from the plan ------------------------------------------------------------------------------------------------------
try {
  const plan = readFileSync(join(root, 'docs/development-activity-plan-2026-09-30.md'), 'utf8');
  const quote = (needle) => { const l = plan.split('\n').find((x) => x.includes(needle)); return l ? l.replace(/^>\s*/, '').replace(/\*\*/g, '').trim() : null; };
  // national-6 (2026-11-02): the customer-visible brand is Jody; otherwise the plan's sentences, word for word
  const jody = (t) => t && t.replace(/HomeSignal/g, 'Jody');
  ok(V.DISCLOSURE === jody(quote('HomeSignal summarizes selected official public records')), '9a the standard disclosure is the plan\'s sentence, word for word, with the Jody name (plan line 1763)', quote('HomeSignal summarizes selected official public records'));
  ok(V.SCOPE_LINE === jody(quote('Planned, approved, permitted and changing development found in')), '9b the scope line is the plan\'s, with the Jody name (line 1261)');
  ok(V.SCOPE_NOTE === quote('This report focuses on development activity and change.'), '9c the supporting scope note is the plan\'s (line 1265)');
  ok(V.EYEBROW === 'JODY Development Activity' && M.PRODUCT_NAME === 'HOMESIGNAL DEVELOPMENT ACTIVITY', '9d the eyebrow is the Jody name; the engine\'s product identifier is unchanged until the next edge-function deploy (audit F4)');
  // national-7 (2026-11-02): the overview is added; the stage titles no longer predict ("Coming") or pair an issued permit with started work; Minor Building Work is gone; national-6 added occupancy
  ok(JSON.stringify(Object.values(V.TITLES)) === JSON.stringify(['Nearby Development', 'Type and stage', 'Development Activity Map', 'Most significant nearby changes', 'Approved', 'Proposed / Under review', 'Permit issued / Under construction', 'Approved for occupancy', 'Completed (agency record)', 'Stage not stated', 'Change History', 'Official evidence & coverage', 'Report actions']),
    '9e the section titles (the final layout pass, 2026-10-09, replaced the per-stage card sections, What Changed, Recent Official Activity and Things to Review with one table)', Object.values(V.TITLES));
  const p100526 = readFileSync(join(root, 'docs/development-activity-plan-100526.md'), 'utf8');
  // national-6 (2026-11-02): the stage titles were changed on purpose by the universal report corrections; the map and history titles are still the plan's
  ok(['DEVELOPMENT ACTIVITY MAP', 'CHANGE HISTORY', 'PROPOSED / UNDER REVIEW'].every((t) => p100526.includes(t))
    && ['map', 'proposed', 'history'].every((k) => p100526.includes(V.TITLES[k].toUpperCase())) && !/Coming/.test(V.TITLES.approved) && !/Permitted \/ Under Construction/.test(V.TITLES.permitted),
    '9f the map, proposed and history titles are the 100526 plan\'s, in capitals; the approved and permitted titles no longer say "Coming" or "Permitted / Under Construction"');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 10. the briefing --------------------------------------------------------------------------------------------------------------------------------
try {
  const items = (h) => [...(/data-da-briefing>([\s\S]*?)<\/ul>/.exec(h) || [, ''])[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => decode(m[1]));
  const b = items(html);
  // national-6 (2026-11-02): the first line counts RECORDS that document a nearby change, says counts are not developments, and uses the new stage words
  ok(/^As of Sep 29, 2026, 8 official records within 0\.5 miles of this property document a nearby change: /.test(b[0]) && /2 approved/.test(b[0]) && !/coming/.test(b[0]) && /1 with the agency record completed/.test(b[0])
    && /Types: 3 Residential, 2 Commercial/.test(b[0]) && /counts of records, not of separate developments/.test(b[0]), '10a the first line: how many records, the stages and the principal Types', b[0]);
  ok(b.some((l) => /^2 records show a recent change in Jody’s history/.test(l)), '10b the number of recently detected changes', b);
  ok(b.some((l) => /1 record carries an official date more than a year old/.test(l)), '10c the stale-record limitation is in the briefing', b);
  ok(b.length <= 6, '10d the briefing is short (' + b.length + ' lines)');
  const bc = items(htmlCold);
  ok(!bc.some((l) => /recent change in Jody/.test(l)) && bc.some((l) => /none recorded yet/.test(l)), '10e with no ledger it says no change is recorded YET (not that nothing changed)', bc);
  const quiet = await wire({ rows: [row('q1', 0.4, FAM_A)], projects: [proj('q1', FAM_A, { status: 'Approved', date_kind: 'issued', submitted_at: '2026-08-01' })], ledger: [{ identity_key: 'q1', registry_id: FAM_A, comparable: true, change_ready: true, observation_count: 2, first_observed_at: '2026-09-20T00:00:00Z', last_observed_at: '2026-09-28T00:00:00Z', content_hash: 'h' }], events: [], health: [] });
  const bq = items(view(quiet));
  ok(quiet.report.coverage.change_ready === true ? bq.some((l) => /Recent changes: none recorded for this record, which remain on file/.test(l)) : true, '10f a ledger that can measure says "none recorded", about the records on file', bq);
  ok(!/\bzero\b|^0\b/.test(b[0]) && !/class="da-rv-metric"|da-rv-hero/.test(html), '10g there is no oversized zero or hero number: counts live in the briefing text');
  ok(items(htmlNone).length === 0 && !/data-da-briefing/.test(htmlNone), '10h an empty report has no briefing; its outcome block says why (zero records is not "no changes")');
  const caution = (/data-da-caution>([\s\S]*?)<\/p>/.exec(html) || [, ''])[1];
  ok(/not a prediction/.test(decode(caution)), '10i one plain caution follows the briefing');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 11. the header and the address -----------------------------------------------------------------------------------------------------------------
try {
  ok(V.displayAddress('20 N MAIN ST, BRIGHAM CITY, UT 84302') === '20 N Main St, Brigham City, UT 84302' && V.displayAddress('20 n main st, brigham city, ut 84302') === '20 N Main St, Brigham City, UT 84302', '11a an all-capitals or all-lowercase address is re-cased for display (state kept as capitals)');
  ok(V.displayAddress('1 McDonald Dr, Provo, UT 84601') === '1 McDonald Dr, Provo, UT 84601', '11b an address that already has mixed case is NEVER altered');
  ok(V.displayAddress('') === '' || false, '11c an empty address is not invented');
  const hb = V.html(W, { subject: ADDRESS, brokerage: 'Summit Realty', agent: 'Jordan Lee' });
  ok(/Summit Realty · Jordan Lee/.test(textOf(hb)) && /Generated Sep 29, 2026/.test(textOf(hb)) && /Search radius 0\.5 miles · ZIP 97477/.test(textOf(hb)), '11d the header carries brokerage, agent, the generation date and the search radius');
  ok(!/Summit/.test(textOf(html)) && !/da-rv-who/.test(html) && !/da-rv-who/.test(V.html(W, { subject: ADDRESS, brokerage: '  ' })), '11e brokerage and agent are shown only when supplied (nothing invented)');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 12. print, size, and the one shared renderer --------------------------------------------------------------------------------------------------
try {
  const P = V.CSS.slice(V.CSS.indexOf('@media print'));
  ok(/@page\{margin:/.test(P) && /counter\(page\)/.test(P) && /counter\(pages\)/.test(P), '12a print: a real page margin and HomeSignal\'s own footer with "Page N of M"');
  ok(/\.da-rv-table tr\{break-inside:avoid/.test(P.replace(/[,\s]+/g, (x) => (x.includes(',') ? ',' : ' ')).replace(/\.da-rv-evrec,[^{]*\{/, (m) => m)) || /\.da-rv-table tr\{break-inside:avoid/.test(P) || /da-rv-table tr\{break-inside:avoid/.test(P), '12b print: a table row is never split across pages');
  ok(/\.da-rv-h2\{break-after:avoid/.test(P) || /\.da-rv-brieflab,\.da-rv-h2\{break-after:avoid/.test(P), '12c print: a heading is kept with what follows it');
  ok(/thead\{display:table-header-group\}/.test(P), '12d print: the table header repeats on each page');
  ok(/\.da-rv-actions[^{]*\{display:none/.test(P) && /da-rv-sec--filters/.test(P), '12e print: the buttons and the filters are not printed');
  // paper: the evidence is a cell of its own row, so it prints with its record; there is no collapsed block left to open, and no rule that targets one
  ok(!/da-rv-detail|da-rv-sum|da-rv-evrec|da-rv-evlist|da-rv-evtitle/.test(V.CSS) && !/da-rv-detail|da-rv-sum/.test(readFileSync(join(root, 'lib/da-report-view.js'), 'utf8').replace(/\/\/[^\n]*/g, '')), '12e2 print: no collapsed evidence block, summary or evidence-card rule survives in the stylesheet or the script: the evidence prints in the record\'s own row');
  ok(/\.da-rv-table\{table-layout:fixed;font-size:11px\}\.da-rv-th--dev\{width:24%\}\.da-rv-th--stage\{width:17%\}\.da-rv-th--qol\{width:27%\}\.da-rv-th--evid\{width:32%\}/.test(P) && !/@container/.test(P), '12e2b print: the table keeps its four columns on paper, with widths set for the page (the on-screen stack is screen-only and cannot reach paper)');
  ok(/\.da-rv-plot--sm\{max-width:2\.4in\}\.da-rv-plot--lg\{max-width:3in\}/.test(P), '12e3 print: the map is large enough to read (2.4in, or 3in with many records), not the 1.8in thumbnail');
  ok(/\.da-rv-td--evid \.da-rv-line/.test(P) && /\.da-rv-histlist\{grid-template-columns:repeat\(2,/.test(P), '12e4 print: the evidence cell and change history are compact, so a record and its evidence fit the room left on a page');
  ok(/html,body\{background:#fff!important\}/.test(P), '12f print: the page background is white (no grey block on a short last page)');
  ok(/Headers and footers/.test(V.PDF_HINT), '12g the Download PDF hint tells the person which browser setting to switch off');
  // one renderer: every page that shows a report loads this file and the layout lives nowhere else
  const pages = ['development-activity-reports.html', 'development-activity-review.html', 'shared-report.html'];
  ok(pages.every((f) => /lib\/da-report-view\.js\?v=[0-9a-f]{8}/.test(readFileSync(join(root, f), 'utf8'))), '12h the reports page, the founder review page and the shared-report page all load the one renderer');
  ok(!/da-rv-table|Quality-of-Life Impact/.test(pages.map((f) => readFileSync(join(root, f), 'utf8')).join('')), '12i none of them carries its own copy of the table');
  // many records: every one is a row, the same one table
  const many = { rows: [], projects: [], ledger: [], events: [], health: [] };
  for (let i = 0; i < 40; i++) { many.rows.push(row('m' + i, 0.05 + i * 0.011, i % 2 ? FAM_A : FAM_B)); many.projects.push(proj('m' + i, i % 2 ? FAM_A : FAM_B, { name: 'Project ' + i, status: ['Approved', 'Proposed', 'Under Construction'][i % 3], date_kind: 'filed', submitted_at: '2026-0' + (1 + (i % 8)) + '-10' })); }
  const hm = view(await wire(many));
  ok(rowsOf(hm).length === 40 && (hm.match(/<table\b/g) || []).length === 1 && evOf(hm).length === 40, '12j a 40-record report: one table with 40 rows and 40 evidence entries', rowsOf(hm).length);
  // saved reports: rendering is a pure function of the stored response. No network, no state, no credit.
  const guard = { window: {}, fetch: () => { throw new Error('the view must not fetch'); }, XMLHttpRequest: function () { throw new Error('the view must not use XHR'); } };
  runInNewContext(readFileSync(join(root, 'lib/da-report-view.js'), 'utf8'), guard);
  const stored = JSON.parse(JSON.stringify(W));
  ok(guard.window.HS.daReportView.html(stored, { subject: ADDRESS }) === html && JSON.stringify(stored) === JSON.stringify(W), '12k a saved report renders to the same markup from its stored response alone: no fetch, no regeneration, nothing written');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

// ---- 13. missing fields -----------------------------------------------------------------------------------------------------------------------------
try {
  const bare = clone(W);
  const p = bare.report.projects.find((q) => q.project_id === 'k-approved');
  p.type = null; p.publisher_stage = null; p.source = null; p.name = '';
  let hb = '', thrown = false;
  try { hb = V.html(bare, { subject: ADDRESS }); } catch (e) { thrown = true; }
  ok(!thrown && rowsOf(hb).length === 8, '13a a record with no Type, publisher stage, source link or name still renders as a row');
  const r0 = rowsOf(hb).find((r) => /Unnamed record/.test(r.name));
  // national-6 (2026-11-02): the agency's own category line may still print (it is the agency's word); no Jody Type is invented
  ok(r0 && !/<a\b/.test(r0.cells[0]) && !/Source agency status/.test(r0.cells[1]) && !/Jody type/.test(r0.cells[0]), '13b with nothing to link there is no link, no Agency stage, and no invented Type', r0 && r0.cells[0]);
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }


// ---- 14. the map, the chips, the lifecycle shapes and the small controls (kept from the 100526 layout, re-pinned for the one-table layout) -----------------
try {
  const PERMIT = { rows: [row('u1', 0.12, FAM_A), row('u2', 0.18, FAM_A, { marker_lat: 44.04612 - 0.18 / 69.05 }), row('u3', 0.32, FAM_B), row('u4', 0.45, FAM_B), row('u5', 0.05, FAM_A)],
    projects: [proj('u1', FAM_A, { name: 'SR-13 (Main St) & 100 North', type: 'Utility', status: 'Approved', stage: 'Under Construction', date_kind: 'filed', submitted_at: '2024-08-26' }),
      proj('u2', FAM_A, { name: 'SR-13 (Main St) & 100 South', type: 'Utility', status: 'Approved', stage: 'Under Construction', date_kind: 'filed', submitted_at: '2024-08-26' }),
      proj('u3', FAM_B, { name: 'Townhome plat', type: 'Residential', status: 'Approved', stage: 'Recorded', date_kind: 'filed', submitted_at: '2024-01-01' }),
      proj('u4', FAM_B, { name: 'Rezone request', type: 'Commercial', status: 'Proposed', stage: null, date_kind: 'filed', submitted_at: '2024-01-01' }),
      proj('u5', FAM_A, { name: 'Closed-out paving', type: 'Utility', status: 'Operating', stage: 'Close Out', date_kind: 'filed', submitted_at: '2023-01-26' })],
    ledger: [], events: [], health: [] };
  const WP = await wire(PERMIT);
  const hp = V.html(WP, { subject: '20 N Main St, Brigham City, UT 84302' });
  const mp = sec(hp, 'map').html;
  const marks = [...mp.matchAll(/<g class="da-rv-mk da-rv-mk--(\w+)" data-da-type="(\w+)" data-da-stage="(\w+)"(?: data-da-sub="\w+")? transform="translate\(([\d.]+) ([\d.]+)\)"><title>([^<]*)<\/title>[\s\S]*?<text[^>]*>(\d+)<\/text><\/g>/g)]
    .map((m) => ({ k: m[1], x: Number(m[4]), y: Number(m[5]), title: decode(m[6]), n: m[7] }));
  ok(marks.length === 4 && marks.map((m) => m.n).join() === '1,2,3,4', '14a the map marks every staged record with a number, in the order of the table', marks.map((m) => m.n + ':' + m.title));
  const byN = Object.fromEntries(marks.map((m) => [m.title.replace(/^\d+: /, '').split(' · ')[0], m]));
  ok(byN['SR-13 (Main St) & 100 North'].y < 180 && byN['SR-13 (Main St) & 100 South'].y > 180 && Math.abs(byN['SR-13 (Main St) & 100 North'].y - (180 - 0.12 / 0.5 * 150)) < 1,
    '14b north is up and distance is to scale: 0.12 mi north sits 36 of 150 units above the property, and the southern record sits below it', byN['SR-13 (Main St) & 100 North']);
  const tableNums = rowsOf(hp).map((r) => r.name + '=' + ((/Map (\d+)/.exec(r.cells[0]) || [])[1] || '')).filter((x) => !x.endsWith('='));
  ok(tableNums.length === 4 && tableNums.every((c) => { const [t, n] = c.split('='); return byN[t] && byN[t].n === n; }), '14c each table row\'s "Map n" is the number of its marker', tableNums);
  ok(/Only tracked development activity is shown\./.test(mp) && /The numbers match the Map numbers in the table\./.test(mp) && /<circle cx="180" cy="180" r="150" class="da-rv-ring"\/>/.test(mp) && /0\.5 mi<\/text>/.test(mp), '14d the map says what it is, draws the 0.5-mile radius, and says its numbers match the table');
  ok(!/https?:|tile|basemap|<image\b|xlink/i.test(mp), '14e no street map, tile or external image on the map');
  ok(marks.filter((m) => m.k === 'permitted').length === 2 && /<rect/.test(/da-rv-mk--permitted[\s\S]*?<\/g>/.exec(mp)[0]) && !/<rect/.test(/da-rv-mk--approved[\s\S]*?<\/g>/.exec(mp)[0]), '14f a permitted record is a square on the map and an approved one is not');
  const noDir = clone(WP); noDir.render.bearings_deg = {};
  ok(!sec(V.html(noDir, {}), 'map') && rowsOf(V.html(noDir, {})).length >= 4, '14g with no directions in the response the map is left out (never drawn from a guess) and the table still lists every record');
  ok(['N', 'E', 'S', 'W'].every((l) => new RegExp('class="da-rv-ringlab">' + l + '</text>').test(mp)), '14h the map carries all four compass letters');
  { const oneDir = clone(WP), ids = Object.keys(oneDir.render.bearings_deg), gone = ids[0]; delete oneDir.render.bearings_deg[gone];
    const ho = V.html(oneDir, {});
    const nums = rowsOf(ho).map((r) => (/Map (\d+)/.exec(r.cells[0]) || [])[1]).filter(Boolean);
    ok(nums.length === ids.length - 1 && nums.every((n, i) => n === String(i + 1)), '14g2 a record with no direction gets no Map number, and the other numbers stay 1..n with no gap', nums); }
  // chips: counts are the rows each chip leaves; All is pressed
  const chips = [...sec(hp, 'filters').html.matchAll(/data-da-filter="(\w+)" data-da-value="(\w+)" aria-pressed="(\w+)">([^<]*?) <span class="da-rv-chipn">(\d+)<\/span>/g)].map((m) => m[1] + ':' + m[2] + ':' + m[3] + ':' + decode(m[4]) + ':' + m[5]);
  ok(chips.join('|') === 'type:all:true:All:4|type:residential:false:Residential:1|type:commercial:false:Commercial:1|type:infrastructure:false:Roads & infrastructure:2|stage:all:true:All:4|stage:approved:false:Approved:1|stage:proposed:false:Proposed / Under review:1|stage:under_construction:false:Under construction:2',
    '14i the chips: All is pressed on both rows, each Type and Stage chip counts the records it leaves (the quiet closed-out record is not in the report, so there is no Operating chip)', chips);
  const stageN = Object.fromEntries(chips.filter((c) => c.startsWith('stage:')).map((c) => { const f = c.split(':'); return [f[1], Number(f[4])]; }));
  // 2026-11-03: an issued permit and work under way are separate chips (the row's data-da-sub)
  const rowsByStage = (k) => rowsOf(hp).filter((r) => new RegExp('data-da-(stage|sub)="' + k + '"').test(r.attrs)).length;
  ok(['approved', 'proposed', 'under_construction'].every((k) => stageN[k] === rowsByStage(k)) && stageN.all === rowsOf(hp).length, '14j each Stage chip count equals the number of table rows with that stage', [stageN, rowsOf(hp).length]);
  const typeN = Object.fromEntries(chips.filter((c) => c.startsWith('type:')).map((c) => { const f = c.split(':'); return [f[1], Number(f[4])]; }));
  ok(Object.keys(typeN).filter((k) => k !== 'all').every((k) => typeN[k] === rowsOf(hp).filter((r) => new RegExp('data-da-type="' + k + '"').test(r.attrs)).length) && typeN.all === 4, '14k each Type chip count equals the number of rows of that Type');
  ok(/The filters change what is shown in the table, on the map and in the PDF\. They do not change the saved report\./.test(textOf(sec(hp, 'filters').html)), '14l the filters say they change what is shown (PDF included), never the saved report');
  ok(/Showing all 4 records\./.test(textOf(sec(hp, 'filters').html)), '14l2 the filters say what they show, in words that print: "Showing all 4 records." before any is pressed');
  // Change History badges (national-5, 2026-11-02): a staged record shows the SAME stage words its card shows, so one record never reads two ways;
  // a record with no stage keeps its lifecycle badge. Each key is one drawing; proposed is hollow and dashed.
  const shapes = {}, stageShapes = {};
  for (const m of html.matchAll(/data-lifecycle="(\w+)"><svg class="da-rv-shape"[^>]*>(.*?)<\/svg>/g)) (shapes[m[1]] = shapes[m[1]] || new Set()).add(m[2]);
  for (const m of html.matchAll(/data-stage="(\w+)"><svg class="da-rv-shape"[^>]*>(.*?)<\/svg>/g)) (stageShapes[m[1]] = stageShapes[m[1]] || new Set()).add(m[2]);
  const one = Object.values(shapes).concat(Object.values(stageShapes)).map((x) => [...x]);
  // national-6 (2026-11-02): a record with no stage now reads "Stage not stated" in Change History (as in its row), with no lifecycle shape
  ok(Object.keys(shapes).sort().join() === 'operating' && ['approved', 'proposed'].every((k) => stageShapes[k]) && one.every((x) => x.length === 1)
    && new Set([...shapes.operating, ...stageShapes.approved, ...stageShapes.proposed]).size === 3
    && /data-lifecycle="none"><span class="da-rv-lifetext">Stage not stated<\/span>/.test(sec(html, 'history').html), '14m every badge key is one drawing, three keys are three drawings, and a record with no stage reads "Stage not stated"', [Object.keys(shapes), Object.keys(stageShapes)]);
  // national-6 (2026-11-02): the one remaining lifecycle badge (an operating record in Change History) keeps its words beside its shape
  ok(/data-lifecycle="operating"><svg class="da-rv-shape"[^>]*>.*?<\/svg><span class="da-rv-lifetext">Completed \(agency record\)<\/span>/.test(sec(html, 'history').html), '14m2 an operating record in Change History reads "Completed (agency record)" beside its shape');
  ok(/stroke-dasharray/.test([...stageShapes.proposed][0]) && /fill="none"/.test([...stageShapes.proposed][0]) && !/fill="none"/.test([...stageShapes.approved][0]), '14n Proposed is a dashed hollow outline and Approved is solid');
  const histLabel = (t) => decode((new RegExp('<h3 class="da-rv-title">' + t + '</h3><span class="da-rv-(?:life|stage)[^>]*><svg[^>]*>.*?</svg><span class="da-rv-lifetext">([^<]*)</span>').exec(sec(html, 'history').html) || [, ''])[1]);
  const cardStage = (t) => decode((new RegExp('<span class="da-rv-name">' + t + '</span>[\\s\\S]*?<span class="da-rv-lifetext">([^<]*)</span>').exec(html) || [, ''])[1]);
  ok(histLabel('Menchaca Apartments') !== '' && histLabel('Menchaca Apartments') === cardStage('Menchaca Apartments') && histLabel('Lakeline Medical Office') === 'Proposed / Under review' && !/coming/i.test(histLabel('Lakeline Medical Office')),
    '14o Change History states the same stage words as the record\'s card: Proposed is never called "coming"', [histLabel('Menchaca Apartments'), cardStage('Menchaca Apartments'), histLabel('Lakeline Medical Office')]);
  // the evidence entry's dates
  const evMen = evOf(html).find((e) => e.name === 'Menchaca Apartments').html;
  ok(/Jody detected:<\/span> Agency status change · Sep 27, 2026/.test(evMen) && !/Jody detected:<\/span>[^<]*Sep 24, 2026/.test(evMen), '14p the detected-change date is the date Jody detected it (not the publisher\'s event date)');
  const lifeEv = evOf(htmlLife).find((e) => e.name === 'Lakeline Medical Office').html;
  ok(/Jody lifecycle:<\/span> Proposed/.test(lifeEv) && /Ledger first read:<\/span> [A-Z][a-z]{2} \d{1,2}, \d{4}/.test(lifeEv) && !/Ledger first read:<\/span> Mar 1, 2026/.test(lifeEv), '14q the internal view\'s ledger first-read day is the ledger\'s own, not the publisher\'s filing date', textOf(lifeEv));
  // the action bar: only with records; its switched-off buttons say "Available soon"
  ok(!/Report actions/.test(htmlNone) && /Available soon/.test(html) && !/Coming soon/.test(html), '14r an empty report has no action bar, and the switched-off actions say "Available soon"');
  ok(!/>Compare property/.test(htmlNone), '14s no actions on an empty report');
} catch (e) { ok(false, 'a block threw: ' + String((e && e.message) || e) + ' @' + ((e.stack||'').match(/test.da-report-view.test.mjs:(\d+)/)||[])[1]); }

ok(threw === 0, 'Z the view did not throw on any response in any check above (a throw is returned as a marker, so a check that expects an absence cannot pass on it)', threw);

console.log('\n' + (n - bad) + ' passed, ' + bad + ' failed of ' + n);
process.exit(bad ? 1 : 0);
