// TAB 12 QUEUE ORDER — subscriber ZIPs first, drafts next, approved last (founder, 2026-11-11).
// Run: node test/bluesky-queue-order.test.mjs
//
// Three halves: the grouping library (run), the page's own renderer (extracted from
// acquisition.html and run with stubs), and the SQL reader (shape pins).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m); } };

// ── 1 · THE LIBRARY ──────────────────────────────────────────────────────────────
const ctx = { globalThis: null, Date, console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(rd('../lib/acq-bluesky-queue-order.js'), ctx);
const HS = ctx.HS;

const rows = [
  { id: 'a1', content_family: 'MAPS', zip: '11111', status: 'approved', scheduled_slot: '2026-11-12T16:30:00Z', created_at: '2026-11-01T00:00:00Z' },
  { id: 'a2', content_family: 'MAPS', zip: '22222', status: 'approved', scheduled_slot: '2026-11-11T16:30:00Z', created_at: '2026-11-02T00:00:00Z' },
  { id: 'd1', content_family: 'MAPS', zip: '33333', status: 'draft', scheduled_slot: null, created_at: '2026-11-09T00:00:00Z' },
  { id: 'd2', content_family: 'MAPS', zip: '33333', status: 'draft', scheduled_slot: null, created_at: '2026-11-11T08:00:00Z' },
  { id: 's1', content_family: 'MAPS', zip: '64166', status: 'draft', scheduled_slot: null, created_at: '2026-11-10T00:00:00Z' },
  { id: 's2', content_family: 'MAPS', zip: '64166', status: 'draft', scheduled_slot: null, created_at: '2026-11-11T09:00:00Z' },
  { id: 's3', content_family: 'MAPS', zip: '85083', status: 'approved', scheduled_slot: '2026-11-13T16:30:00Z', created_at: '2026-11-03T00:00:00Z' },
  { id: 'x1', content_family: 'ALERTS', zip: '64166', status: 'draft', scheduled_slot: null, created_at: '2026-11-11T10:00:00Z' },
];
const g = HS.bskyQueueGroups(rows, ['64166', '85083', '99999']);
const ids = (a) => a.map((p) => p.id).join(',');
ok(ids(g.subscriber) === 's2,s1,s3', 'subscriber group: that ZIP\'s drafts newest first, then its approved posts');
ok(ids(g.review) === 'x1,d2,d1', 'every other draft, newest first');
ok(ids(g.approved) === 'a2,a1', 'other approved posts by posting time, soonest first');
ok(g.subscriber.length + g.review.length + g.approved.length === rows.length, 'every row is in exactly one group');
ok(!g.subscriber.some((p) => p.content_family !== 'MAPS'), 'an ALERTS post on a subscriber ZIP is not a subscriber map post');
// QoL ranking inside To review (2026-11-16): highest stored score first, unscored last, ties newest first.
const qrows = [
  { id: 'u1', content_family: 'MAPS', zip: '10001', status: 'draft', created_at: '2026-11-11T12:00:00Z' },
  { id: 'q40', content_family: 'MAPS', zip: '10002', status: 'draft', created_at: '2026-11-01T00:00:00Z', evidence: { qol_score: { score: 40 } } },
  { id: 'q80', content_family: 'MAPS', zip: '10003', status: 'draft', created_at: '2026-11-02T00:00:00Z', evidence: { qol_score: { score: 80 } } },
  { id: 'q80n', content_family: 'MAPS', zip: '10004', status: 'draft', created_at: '2026-11-05T00:00:00Z', evidence: { qol_score: { score: 80 } } },
  { id: 'sub', content_family: 'MAPS', zip: '64166', status: 'draft', created_at: '2026-11-01T00:00:00Z', evidence: { qol_score: { score: 5 } } },
];
const gq = HS.bskyQueueGroups(qrows, ['64166']);
ok(ids(gq.review) === 'q80n,q80,q40,u1', 'To review: highest QoL score first, ties newest first, unscored last');
ok(ids(gq.subscriber) === 'sub', 'a low-scoring subscriber-ZIP post is still on top');
ok(HS.bskyQolScore({ evidence: { qol_score: { score: 'x' } } }) === null && HS.bskyQolScore({}) === null, 'a missing or malformed score reads as unscored');
// Map first (2026-12-03): a draft whose map is captured outranks a higher-scored draft still waiting for it.
HS.mapsCaptureState = (p) => (p.evidence && p.evidence.mapped ? 'REAL_MAP_VISUAL' : 'WAITING');
const mrows = [
  { id: 'nm90', content_family: 'MAPS', zip: '10005', status: 'draft', created_at: '2026-11-11T00:00:00Z', evidence: { qol_score: { score: 90 } } },
  { id: 'm40', content_family: 'MAPS', zip: '10006', status: 'draft', created_at: '2026-11-01T00:00:00Z', evidence: { mapped: 1, qol_score: { score: 40 } } },
  { id: 'm70', content_family: 'MAPS', zip: '10007', status: 'draft', created_at: '2026-11-02T00:00:00Z', evidence: { mapped: 1, qol_score: { score: 70 } } },
  { id: 'sm5', content_family: 'MAPS', zip: '64166', status: 'draft', created_at: '2026-11-01T00:00:00Z', evidence: { qol_score: { score: 99 } } },
  { id: 'sM5', content_family: 'MAPS', zip: '64166', status: 'draft', created_at: '2026-11-01T00:00:00Z', evidence: { mapped: 1, qol_score: { score: 5 } } },
];
const gm = HS.bskyQueueGroups(mrows, ['64166']);
ok(ids(gm.review) === 'm70,m40,nm90', 'To review: drafts with a map first, then highest score');
ok(ids(gm.subscriber) === 'sM5,sm5', 'subscriber ZIP drafts: map first, then score');
delete HS.mapsCaptureState;
const g0 = HS.bskyQueueGroups(rows, []);
ok(g0.subscriber.length === 0 && ids(g0.approved) === 'a2,a1,s3', 'no subscriber ZIPs: nothing is promoted');

const st = HS.bskySubscriberZipStatus(
  [{ zip: '64166', subscribers: 1, last_published_at: null }, { zip: '85083', subscribers: 1, last_published_at: '2026-11-10T16:30:00Z' },
   { zip: '99999', subscribers: 2, last_published_at: null }], rows);
ok(st.length === 3 && st[0].drafts === 2 && st[0].approved === 0, '64166: 2 drafts to review (the ALERTS row is not counted)');
ok(st[1].drafts === 0 && st[1].approved === 1 && st[1].next_slot === '2026-11-13T16:30:00Z', '85083: 1 approved, with its posting time');
ok(st[2].drafts === 0 && st[2].approved === 0 && st[2].subscribers === 2, 'a subscriber ZIP with nothing queued is still listed');

// ── 2 · THE PAGE'S RENDERER, extracted and run ───────────────────────────────────
const PAGE = rd('../acquisition.html');
const a = PAGE.indexOf('  function bskyGroupHead(');
const b = PAGE.indexOf('  function bskyNavBtn(');
ok(a > 0 && b > a, 'the renderer region is where the test expects it');
const run = (family, sub, visible, open) => {
  const c = { HS, Date, isNaN, String };
  vm.createContext(c);
  vm.runInContext(
    'var _bskyFamily=' + JSON.stringify(family) + ', _bskyApprovedOpen=' + (open ? 'true' : 'false') + ';' +
    'function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;");}' +
    'function fmtSlot(t){return "SLOT("+t+")";}' +
    'function blueskyRow(p){return "[[" + p.id + "]]";}' +
    'var window={HS:HS};' + PAGE.slice(a, b) +
    ';var OUT=bskyQueueHtml(VIS, ALL, SUB, "EMPTY");', Object.assign(c, { VIS: visible, ALL: rows, SUB: sub }));
  return c.OUT;
};
const SUB = { zips: [{ zip: '64166', subscribers: 1, last_published_at: null }, { zip: '85083', subscribers: 1, last_published_at: '2026-11-10T16:30:00Z' }], error: '' };
const out = run('all', SUB, rows, false);
const pos = (s) => out.indexOf(s);
ok(pos('Subscriber ZIPs') >= 0 && pos('Subscriber ZIPs') < pos('[[s2]]') && pos('[[s2]]') < pos('To review')
  && pos('To review') < pos('[[d2]]') && pos('[[d2]]') < pos('Approved and scheduled') && pos('Approved and scheduled') < pos('[[a2]]'),
  'page order: Subscriber ZIPs, then To review, then Approved and scheduled');
ok(pos('[[a2]]') > pos('[[d1]]') && pos('[[a1]]') > pos('[[s1]]'), 'no approved post is listed above a draft');
ok(/<details id="bsky-approved" style/.test(out) && /<details id="bsky-approved" open/.test(run('all', SUB, rows, true)),
  'Approved is folded by default and stays open once opened');
ok(/data-sub-zip="64166"[^]*?2 drafts to review/.test(out) && /data-sub-zip="85083"[^]*?1 approved, next posts SLOT/.test(out),
  'each subscriber ZIP has its own status line');
ok(/no post published yet, so no email has gone out/.test(out), 'a ZIP with no published post says no email has gone out');
ok((out.match(/\[\[/g) || []).length === rows.length, 'every visible post is drawn exactly once');
const errOut = run('all', { zips: [], error: 'boom' }, rows, false);
ok(/could not be read \(boom\)/.test(errOut) && /NOT separated/.test(errOut) && !/No ZIP has a/.test(errOut),
  'a failed subscriber read is shown, never read as "no subscribers"');
ok(/No ZIP has a subscriber yet/.test(run('all', { zips: [], error: '' }, rows, false)), 'no subscribers: says so');
ok(!/Subscriber ZIPs/.test(run('ALERTS', SUB, rows.filter((p) => p.content_family !== 'MAPS'), false)), 'the ALERTS view has no subscriber section');
ok(/EMPTY/.test(run('all', SUB, [], false)), 'an empty queue keeps its message');

// ── 3 · PAGE WIRING ───────────────────────────────────────────────────────────────
ok(/rpc\('hs_bsky_subscriber_zips'\)/.test(PAGE), 'the page asks the database which ZIPs have a subscriber');
ok(/body\.innerHTML=bskyQueueHtml\(visible, rows, sub, emptyMsg\);/.test(PAGE), 'the queue is drawn by the grouped renderer');
ok(!/body\.innerHTML=visible\.length\?visible\.map\(blueskyRow\)/.test(PAGE), 'the old flat list (approved first) is gone');
ok(/lib\/acq-bluesky-queue-order\.js\?v=[0-9a-f]{8}/.test(PAGE), 'the library is loaded with a content key');

// ── 4 · THE SQL READER ───────────────────────────────────────────────────────────
const SQL = rd('../docs/bluesky-subscriber-zips.sql').split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');
ok(/dashboard_admins/.test(SQL) && /raise exception 'not authorized'/.test(SQL), 'admin-only');
ok(/from public\.alert_subscription_state s/.test(SQL) && /s\.subscribed and not public\.bsky_maps_known_test_identity\(s\.user_id\)/.test(SQL), 'reads the resolver for ANY alert type; test sign-ups are not subscribers');
const OUT = SQL.slice(SQL.indexOf('select coalesce(jsonb_agg'), SQL.indexOf('into r'));
ok(!/user_id/.test(OUT), 'returns no user id');
ok(SQL.indexOf("raise exception 'not authorized'") < SQL.indexOf('s.email'), 'the admin check comes before anything that reads an email address');
ok(/revoke all on function public\.hs_bsky_subscriber_zips\(\) from public, anon;/.test(SQL)
  && /grant execute on function public\.hs_bsky_subscriber_zips\(\) to authenticated;/.test(SQL), 'anon cannot call it');
ok(!/\b(insert|update|delete)\b/i.test(SQL), 'it writes nothing');

// ── SUBSCRIBER-FIRST BY SOURCE GROUP (founder, 2026-12-05) ──────────────────────────
// A low-QOL subscriber post must sort above a 100-QOL national post.
const mixedSG = [
  { id: 'nat100', content_family: 'MAPS', zip: '10001', status: 'draft', source_group: 'national', created_at: '2026-12-05T00:00:00Z', evidence: { qol_score: { score: 100 } } },
  { id: 'nat90', content_family: 'MAPS', zip: '10002', status: 'draft', source_group: 'national', created_at: '2026-12-04T00:00:00Z', evidence: { qol_score: { score: 90 } } },
  { id: 'sub30', content_family: 'MAPS', zip: '20001', status: 'draft', source_group: 'subscriber', created_at: '2026-12-01T00:00:00Z', evidence: { qol_score: { score: 30 } } },
  { id: 'fz50', content_family: 'MAPS', zip: '20002', status: 'draft', source_group: 'founder_zip', created_at: '2026-12-01T00:00:00Z', evidence: { qol_score: { score: 50 } } },
  { id: 'subNone', content_family: 'MAPS', zip: '20003', status: 'draft', source_group: 'subscriber', created_at: '2026-12-02T00:00:00Z' },
  { id: 'natApproved', content_family: 'MAPS', zip: '10003', status: 'approved', source_group: 'national', scheduled_slot: '2026-12-06T16:30:00Z', created_at: '2026-12-01T00:00:00Z' },
];
const gSG = HS.bskyQueueGroups(mixedSG, []);
ok(ids(gSG.subscriber) === 'fz50,sub30,subNone', 'tagged subscriber and founder-ZIP posts form the top group, QOL highest first, unscored last');
ok(ids(gSG.review) === 'nat100,nat90', 'national posts come after, in their own QOL order');
ok(gSG.review.indexOf(mixedSG[0]) > -1 && gSG.subscriber.indexOf(mixedSG[2]) > -1
  && [...gSG.subscriber, ...gSG.review].indexOf(mixedSG[2]) < [...gSG.subscriber, ...gSG.review].indexOf(mixedSG[0]),
  'REGRESSION: a QOL-30 subscriber post sorts above a QOL-100 national post');
ok(ids(gSG.approved) === 'natApproved', 'an approved national post stays in the approved group');
// An untagged post keeps today's behavior (ZIP-subscriber fallback); a national-tagged post in a real-subscriber ZIP is still a subscriber post.
const gz = HS.bskyQueueGroups([
  { id: 'u', content_family: 'MAPS', zip: '64166', status: 'draft', source_group: null, created_at: '2026-12-01T00:00:00Z' },
  { id: 'nz', content_family: 'MAPS', zip: '64166', status: 'draft', source_group: 'national', created_at: '2026-12-02T00:00:00Z' },
], ['64166']);
ok(ids(gz.subscriber) === 'nz,u', 'untagged and national-tagged posts in a real-subscriber ZIP are never demoted');
// CAP: the queue view applies no cap. Subscriber posts must survive any number of national posts.
const big = [];
for (let i = 0; i < 1500; i++) big.push({ id: 'n' + i, content_family: 'MAPS', zip: '1' + String(i).padStart(4, '0'), status: 'draft', source_group: 'national', created_at: '2026-12-05T00:00:00Z', evidence: { qol_score: { score: 100 } } });
big.push({ id: 'subLow', content_family: 'MAPS', zip: '20001', status: 'draft', source_group: 'subscriber', created_at: '2026-11-01T00:00:00Z', evidence: { qol_score: { score: 1 } } });
const gb = HS.bskyQueueGroups(big, []);
ok(gb.subscriber.length + gb.review.length + gb.approved.length === big.length, 'CAP: no post is dropped, however long the queue');
const flat = [...gb.subscriber, ...gb.review];
ok(flat.slice(0, 1)[0].id === 'subLow' && flat.slice(0, 300).some((p) => p.id === 'subLow'), 'CAP: a subscriber post stays inside the first 300 of 1,501 (cap is applied after grouping)');
// The read itself must carry no row cap that would cut subscriber posts before grouping.
const ACQ = rd('../acquisition.html');
const rb = ACQ.indexOf('refreshBluesky');
ok(rb > -1, 'acquisition.html has refreshBluesky');
const rbBody = ACQ.slice(rb, rb + 4000);
ok(!/\.limit\(|\.range\(/.test(rbBody.slice(0, rbBody.indexOf('bskyQueueGroups') > 0 ? rbBody.indexOf('bskyQueueGroups') : 4000)), 'the queue read has no .limit()/.range() ahead of the grouping');

console.log('\n' + (n - bad) + '/' + n + ' passed');
process.exit(bad ? 1 : 0);
