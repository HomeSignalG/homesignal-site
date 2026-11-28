// THE CUSTOMER PAGE (development-activity-reports.html), driven in a real browser — build step 5c of
// docs/development-activity-build-steps-100526.md.
//
// CI has no invited account, so this suite stands in for what is outside the page: the supabase-js sign-in (a stub served at the CDN
// URL, so no request leaves the machine) and the two functions. Both functions are answered by their REAL request handlers, run here
// on every request the page makes, with a small fake ledger behind them (a count of used reports, and the reports already made, by
// key). So the page's own requests are validated by the real code: the trial function's gate and actions, and the report function's
// gate, its idempotency-key check and its one credit rule. What it proves:
//   * the invite link: the token is read from the fragment and removed from the address bar; signing in joins the trial once; the
//     per-tab invite slot is emptied; the panel says how many free reports are left;
//   * a report: one request, with the person's token, the customer view and a random v4 key; a charged report says so and the count
//     drops; a "No data ingested" report says it used nothing and the count stays;
//   * a lost answer: pressing again for the same address resends the SAME key and is not charged twice; a new address gets a new key;
//   * a used-up trial, no trial, an unusable invite, an admin: each in plain words, and "Make report" only for the two kinds of
//     caller the report function serves; an admin's request carries no key;
//   * it fits a 390 px screen; nothing else is fetched; no page error;
//   * build step 5e: an OWNER of an active trial sees "Invite an agent" and nobody else does; the link comes from the trial function's
//     real invite action, is shown once in a read-only box and copied; a refusal and a lost answer are said in plain words and show no
//     link; signing out, the trial ending and a different person signing in each take the card and its link away.
// Run: node test/development-activity-reports.browser.test.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from './lib/serve-page.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { RICH, NO_FAMILY, ATTRIBUTION_AB, NOW, wire, clone } from './lib/da-report-view-world.mjs';
import { LAUNCH_TEST_LOCATION, OTHER_PROPERTY, addressNo, geocodeStandIn } from './lib/launch-test-location.mjs';

const RH = await import('../supabase/functions/get-development-activity-report/handler.ts');
const TH = await import('../supabase/functions/development-activity-trial/handler.ts');
const E = await import('../supabase/functions/_shared/evaluation-reads.ts');
const MH = await import('../supabase/functions/manage-shared-report/handler.ts');   // build step 8: the agent's share-link function
const SR = await import('../supabase/functions/_shared/share-reads.ts');
const WH = await import('../supabase/functions/manage-property-watch/handler.ts');  // build step 9: the agent's Watch function
const WR = await import('../supabase/functions/_shared/watch-reads.ts');
const RP = await import('../supabase/functions/_shared/report-snapshot.ts');
const BH = await import('../supabase/functions/manage-billing/handler.ts');          // build step 11: the Billing function

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, total = 0;
const ok = (c, name, detail) => {
  total++;
  console.log((c ? 'PASS' : 'FAIL') + ' — ' + name);
  if (!c) { fails++; if (detail !== undefined) console.log('           detail: ' + JSON.stringify(detail).slice(0, 600)); }
};

const PAGE = '/development-activity-reports.html';
const SB = 'https://qwnnmljucajnexpxdgxr.supabase.co/functions/v1/';
const REPORT_FN = SB + 'get-development-activity-report', TRIAL_FN = SB + 'development-activity-trial', MANAGE_FN = SB + 'manage-shared-report', WATCH_FN = SB + 'manage-property-watch', BILLING_FN = SB + 'manage-billing';
const PADDLE_JS = 'https://cdn.paddle.com/paddle/v2/paddle.js';   // Paddle.js stand-in: records what the page asked it to open; nothing is charged
const PRO_PRICE = 'pri_01m7d6kede6hqr2kh9b78mb25j';
// the launch test location: Brigham City, UT 84302 (test/lib/launch-test-location.mjs; founder, 2026-10-04)
const ADDRESS = LAUNCH_TEST_LOCATION.address, OTHER = OTHER_PROPERTY;
const TOKEN = 'hse1_' + '0123456789abcdef'.repeat(4);
const UID = 'a1111111-1111-4111-8111-111111111111';
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// supabase-js stand-in. window.__sb.session is the signed-in session, or null; verifyOtp signs in and tells every listener. Like the real
// library, subscribing reports the current session once more (INITIAL_SESSION), so the page hears of one session twice on load.
const SESSION_OF = (name) => "{ access_token: 'user-token', user: { id: '" + UID + "', email: 'agent@example.test', user_metadata: " + (name ? "{ full_name: " + JSON.stringify(name) + " }" : '{}') + ' } }';
const SB_STUB = (signedIn, name) => { const SESSION = SESSION_OF(name); return `
window.__sb = { session: ${signedIn ? SESSION : 'null'}, listeners: [], otp: [], updates: [], updateFails: false };
window.supabase = { createClient: function () { return { auth: {
  getSession: function () { return Promise.resolve({ data: { session: window.__sb.session } }); },
  onAuthStateChange: function (cb) { window.__sb.listeners.push(cb); setTimeout(function () { cb('INITIAL_SESSION', window.__sb.session); }, 0);
    return { data: { subscription: { unsubscribe: function () {} } } }; },
  signInWithOtp: function (a) { window.__sb.otp.push(a); return Promise.resolve({ error: null }); },
  verifyOtp: function () { window.__sb.session = ${SESSION};
    window.__sb.listeners.forEach(function (cb) { cb('SIGNED_IN', window.__sb.session); }); return Promise.resolve({ error: null }); },
  // build step 7: the agent's own name is saved to their sign-in account (user_metadata.full_name); the world's header follows what was saved
  updateUser: function (a) { window.__sb.updates.push(a);
    if (window.__sb.updateFails) return Promise.resolve({ data: null, error: { message: 'nope' } });
    // updateHold: the server's answer is on its way and arrives only when the test lets it (after another person has signed in)
    if (window.__sb.updateHold) return new Promise(function (res) { window.__sb.releaseUpdate = function () { res({ data: null, error: null }); }; });
    var u = window.__sb.session.user; u.user_metadata = Object.assign({}, u.user_metadata, a.data);
    if (window.__hsNameSaved) window.__hsNameSaved(a.data.full_name);
    window.__sb.listeners.forEach(function (cb) { cb('USER_UPDATED', window.__sb.session); });
    return Promise.resolve({ data: { user: u }, error: null }); },
  signOut: function () { window.__sb.session = null; window.__sb.listeners.forEach(function (cb) { cb('SIGNED_OUT', null); }); return Promise.resolve({}); }
} }; } };`; };

/** The world behind both functions for one page: the trial's state and a fake ledger. */
const MINT_TOKEN = 'hse1_' + 'fedcba9876543210'.repeat(4);
const TEAM_M1 = 'c0000000-0000-4000-8000-000000000001', TEAM_M2 = 'c0000000-0000-4000-8000-000000000003', TEAM_I1 = 'c0000000-0000-4000-8000-000000000002';
function world({ trial = 'active', used = 0, admin = false, untraceable = false, redeem = 'ok', role = 'agent', mint = 'ok', plan = 'none', paidUsed = 0, configured = true, signup = 'ok', individual = false } = {}) {
  // build step 11: `plan` is the state the database would answer for this brokerage (none, paid, past_due, canceled, ...), `paidUsed` the reports used this month
  const w = { signup, individual, signedUp: [], used, trial, admin, untraceable, redeem, role, mint, plan, paidUsed, configured, rate: null, checkoutMade: 0, checkoutFails: false, billingFails: false, billingGone: false, made: new Map(), redeemed: 0, minted: 0, header: { brokerage: 'Acme Realty', agent: null }, headerFails: false,
    shares: [], shareSeq: 0, shareFails: false, shareLimit: false,
    watches: [], watchSeq: 0, watchFails: false, watchLimit: false, watchNotKept: false, watchListFails: false,
    // the owner's team (audit item D): what the database would list, and what the page asked it to change
    team: { members: [{ ref: TEAM_M1, label: 'a***@example.test', joined_at: '2026-10-03T12:00:00+00:00' }, { ref: TEAM_M2, label: 'j***@brokerage.test', joined_at: '2026-10-05T12:00:00+00:00' }],
            invites: [{ ref: TEAM_I1, created_at: '2026-10-04T12:00:00+00:00', expires_at: '2026-10-18T12:00:00+00:00' }] }, teamFails: false, teamRefuse: false, teamRemoved: [], teamWithdrawn: [] };
  const state = () => (w.trial === null ? null : { status: w.used >= 10 ? 'complete' : w.trial, credits_used: w.used, credits_remaining: w.noFree ? 0 : 10 - w.used, expired: false });
  const gate = { authenticate: async (t) => (t === 'user-token' ? { email: 'agent@example.test', id: UID } : null), isAdmin: async () => w.admin };
  w.trialHandler = TH.makeHandler({
    ...gate,
    trialOf: async () => state(),
    redeemInvite: async (token) => {
      if (w.redeem === 'unusable' || token !== TOKEN) throw new E.InviteUnusable('x');
      w.redeemed++; if (w.trial === null) w.trial = 'active';
      return { role: w.role, replayed: w.redeemed > 1 };
    },
    roleOf: async () => (w.trial === null ? null : w.role),
    accountTypeOf: async () => (w.trial === null ? null : (w.individual ? 'individual' : 'brokerage')),
    // Order L2: the database makes the account, owner membership and evaluation in one transaction; here the world records the name it was given
    signupIndividual: async (_u, name) => {
      if (w.signup === 'refuse') throw new E.SignupRefused('x');
      if (w.signup === 'member') throw new E.AlreadyAMember('x');
      if (w.signup === 'down') throw new TH.DataUnavailable('x');
      const again = w.trial !== null && w.individual;
      w.signedUp.push(name); w.trial = 'active'; w.role = 'owner'; w.individual = true; if (!again) w.used = 0;
      return { replayed: again };
    },
    // the database's own check at the moment of minting: an active owner of this brokerage, for an agent invite
    inviteAgent: async () => {
      if (w.mint === 'refuse' || w.role !== 'owner' || w.trial !== 'active') throw new E.NotEntitled('x');
      w.minted++;
      return { invite_link: E.inviteLink(MINT_TOKEN), invite_expires_at: '2026-10-16T12:00:00.123456+00:00' };
    },
    createTrial: async () => { throw new Error('the customer page never creates a trial'); },
    teamOf: async () => { if (w.teamFails) throw new TH.DataUnavailable('x'); if (w.role !== 'owner') throw new E.NotEntitled('x'); return JSON.parse(JSON.stringify(w.team)); },
    removeMember: async (_u, ref) => {
      if (w.teamFails) throw new TH.DataUnavailable('x'); if (w.teamRefuse || w.role !== 'owner') throw new E.NotEntitled('x');
      const i = w.team.members.findIndex((m) => m.ref === ref); if (i < 0) return false;
      w.team.members.splice(i, 1); w.teamRemoved.push(ref); return true;
    },
    withdrawInvite: async (_u, ref) => {
      if (w.teamFails) throw new TH.DataUnavailable('x'); if (w.teamRefuse || w.role !== 'owner') throw new E.NotEntitled('x');
      const i = w.team.invites.findIndex((m) => m.ref === ref); if (i < 0) return false;
      w.team.invites.splice(i, 1); w.teamWithdrawn.push(ref); return true;
    },
    now: () => NOW,
  });
  // build step 8: the agent's share-link function, on the REAL handler and the real link form. The store behind it is the world's: a link is
  // made only for a report this brokerage made, a report holds at most 25, and revoking one that is already revoked is a quiet no-op.
  const ownReport = (id) => [...w.made.values()].some((m) => m.id === id);
  w.manageHandler = MH.makeHandler({
    ...gate,
    createShare: async (_u, reportId) => {
      if (w.shareFails) throw new RH.DataUnavailable('x');
      if (!ownReport(reportId)) throw new SR.ShareNotFound('x');
      if (w.shareLimit) throw new SR.ShareLimitReached('x');
      w.shareSeq++;
      const token = String(w.shareSeq).padStart(43, 'S');
      const row = { share_id: 'd0000000-0000-4000-8000-' + String(w.shareSeq).padStart(12, '0'), report_id: reportId, created_at: '2026-10-03T12:00:0' + (w.shareSeq % 10) + '+00:00',
        expires_at: '2027-04-03T12:00:00+00:00', revoked_at: null, status: 'ACTIVE', token };
      w.shares.push(row);
      return { share_id: row.share_id, expires_at: row.expires_at, link: SR.shareLink(token) };
    },
    listShares: async (_u, reportId) => {
      if (w.shareFails) throw new RH.DataUnavailable('x');
      return w.shares.filter((r) => r.report_id === reportId).slice().reverse().map(({ token: _t, report_id: _r, ...pub }) => pub);
    },
    revokeShare: async (_u, shareId) => {
      const row = w.shares.find((r) => r.share_id === shareId);
      if (!row) throw new SR.ShareNotFound('x');
      if (row.status === 'REVOKED') return false;
      row.status = 'REVOKED'; row.revoked_at = '2026-10-03T13:00:00+00:00'; return true;
    },
  });
  // build step 9: the agent's Watch function, on the REAL handler. The store behind it is the world's: a watch is made only for a report this
  // brokerage made, starting one twice is a no-op, a brokerage holds a limited number, and the property can have been purged.
  const reportRow = (id) => { let n = 0; for (const [key, m] of w.made.entries()) { n++; if (m.id === id) return { number: n, ctx: 'ctx-' + key, address: m.address }; } return null; };
  w.watchHandler = WH.makeHandler({
    ...gate,
    startWatch: async (_u, reportId) => {
      if (w.watchFails) throw new RH.DataUnavailable('x');
      if (!ownReport(reportId)) throw new WR.WatchNotFound('x');
      const have = w.watches.find((x) => x.report_id === reportId);
      if (have) return { watch_id: have.watch_id, started: false, created_at: have.created_at };
      if (w.watchNotKept) throw new WR.PropertyNotKept('x');
      if (w.watchLimit) throw new WR.WatchLimitReached('x');
      w.watchSeq++;
      const row = { watch_id: 'e0000000-0000-4000-8000-' + String(w.watchSeq).padStart(12, '0'), report_id: reportId, created_at: '2026-10-03T12:00:00+00:00',
        last_run_at: null, last_outcome: null, next_due_at: '2026-10-03T12:00:00+00:00' };
      w.watches.push(row);
      return { watch_id: row.watch_id, started: true, created_at: row.created_at };
    },
    watchesOf: async () => {
      if (w.watchFails || w.watchListFails) throw new RH.DataUnavailable('x');
      return w.watches.slice().reverse().map((x) => { const r = reportRow(x.report_id); return { ...x, number: r ? r.number : null, generated_at: '2026-10-02T12:00:00+00:00', private_context_id: r ? r.ctx : null }; });
    },
    stopWatch: async (_u, watchId) => {
      if (w.watchFails) throw new RH.DataUnavailable('x');
      const i = w.watches.findIndex((x) => x.watch_id === watchId);
      if (i < 0) throw new WR.WatchNotFound('x');
      w.watches.splice(i, 1);
    },
    addressOf: async (ctx) => { const m = ctx && w.made.get(ctx.slice(4)); return m ? m.address : null; },
  });
  const credit = () => ({ ordinal: w.used, credits_used: w.used, credits_remaining: 10 - w.used, evaluation_status: w.used >= 10 ? 'complete' : 'active', allotment: 'trial', period_ends_at: null });
  const PAID_END = '2026-11-04T12:00:00+00:00';
  const paidCredit = () => ({ ordinal: 10 + w.paidUsed, credits_used: w.paidUsed, credits_remaining: 100 - w.paidUsed, evaluation_status: 'paid', allotment: 'paid', period_ends_at: PAID_END });
  // the plan, as public.billing_usage answers it for this brokerage (null when the person belongs to none)
  const usage = () => (w.trial === null ? null : { brokerage_id: 'b0b0b0b0-1111-4222-8333-444444444444', role: w.role, state: w.plan, credit_limit: 100,
    credits_used: w.plan === 'paid' ? w.paidUsed : 0, credits_remaining: w.plan === 'paid' ? 100 - w.paidUsed : 0, period_ends_at: w.plan === 'paid' ? PAID_END : null });
  const summary = () => { const u = usage(); return u === null ? null : { brokerage_id: u.brokerage_id, role: u.role, state: u.state, plan_key: u.state === 'paid' ? 'professional' : null, plan_label: null,
    kind: u.state === 'paid' ? 'recurring' : null, credit_limit: u.credit_limit, credits_used: u.credits_used, credits_remaining: u.credits_remaining,
    next_reset_at: u.period_ends_at, access_ends_at: null, renews_at: u.period_ends_at, cancel_effective_at: null, access_months: null, complimentary: w.complimentary === true }; };
  w.billingHandler = BH.makeHandler({
    ...gate,
    summaryOf: async () => { if (w.billingFails) throw new RH.DataUnavailable('x'); return summary(); },
    configured: () => w.configured, apiConfigured: () => true, checkoutEnabled: () => true,
    paddleEnvironment: () => 'production', environmentMode: async () => 'production', gateArmed: async () => true,
    termsAccept: async (u, version) => { w.termsAsked = (w.termsAsked || []).concat([version]); return version === (w.termsCurrent || '2026-11-27') ? 'ACCEPTED' : 'VERSION_STALE'; },
    partnerStart: async () => ({ outcome: 'LINK_INVALID', enrollment_id: null, brokerage_id: null }), sha256: async (t) => 'h'.repeat(8) + t.length,
    makeSession: async (brokerageId, plan2) => { if (w.checkoutFails) throw new BH.CheckoutUnavailable('x'); w.checkoutMade++; return { environment: 'production', clientToken: 'live_' + 'a'.repeat(30), priceId: PRO_PRICE, customData: { brokerage_id: brokerageId, plan: plan2, bind: '0'.repeat(64) } }; },
    // the account's single checkout slot (audit item D): held for ten minutes by whoever claimed it; nothing of a checkout is kept
    checkoutClaim: async () => (w.checkoutBusy ? { outcome: 'BUSY' } : { outcome: 'CLAIMED' }),
    checkoutRelease: async () => undefined,
    managementUrls: async () => ({ update_payment_method: 'https://customer-portal.paddle.com/update', cancel: 'https://customer-portal.paddle.com/cancel' }),
  });
  w.reportHandler = RH.makeHandler({
    ...gate, now: () => NOW, attribution: ATTRIBUTION_AB,
    geocode: async (a) => geocodeStandIn(a),
    // the report rate limit (docs/report-rate-limit.sql): the database's answer, a refusal when the test sets `w.rate`
    rateClaim: async () => (w.rate ? { allowed: false, ...w.rate } : { allowed: true }),
    zipSupported: async () => true,
    radius: async () => (w.untraceable ? NO_FAMILY(RICH) : RICH).rows, hydrate: async () => (w.untraceable ? NO_FAMILY(RICH) : RICH).projects, ledger: async () => RICH.ledger ?? [], events: async () => RICH.events ?? [], health: async () => [], jurisdictions: async () => [],
    trialOf: async () => state(),
    planOf: async () => { if (w.billingFails) throw new RH.DataUnavailable('x'); return usage(); },
    issue: async (_u, key, intelligence, privateContext) => {
      const prior = w.made.get(key);
      if (prior) return { replayed: true, report_id: prior.id, generated_at: NOW.toISOString(), private_context_id: 'ctx-' + key, credit: prior.paid ? paidCredit() : credit() };
      // the database's one issuing entry: the month's allotment when the plan is paid, otherwise the free evaluation's
      const paid = w.plan === 'paid';
      if (!paid && w.noFree) throw new RP.PaidPlanRequired('x');   // no free plan: the database's EV013 for an unpaid account with no promised free reports
      if (paid) w.paidUsed++; else w.used++;
      const id = (paid ? 'c1000000' : 'c0000000') + '-0000-4000-8000-' + String(paid ? w.paidUsed : w.used).padStart(12, '0');
      w.made.set(key, { id, paid, address: w.lastAddress, label: (privateContext && privateContext.label) || null, report: intelligence });
      return { replayed: false, report_id: id, content_hash: 'h', report_version: 'v', generated_at: NOW.toISOString(), private_context_id: 'ctx-' + key, report: intelligence, credit: paid ? paidCredit() : credit() };
    },
    contextMatches: async (ctx, address) => { const m = w.made.get(ctx.slice(4)); return m && m.address === address ? 'match' : 'mismatch'; },
    storedReport: async (id) => { for (const m of w.made.values()) if (m.id === id) return JSON.stringify(m.report); return null; },
    // saved reports (build step 6): the stored reports of this brokerage, newest first; the database shows nothing without standing
    savedReports: async () => {
      if (w.trial !== 'active' && w.used < 10) return [];
      const rows = [...w.made.entries()].map(([key, m], i) => ({ report_id: m.id, number: i + 1, generated_at: w.generatedAt || '2026-10-02T12:00:00+00:00', private_context_id: 'ctx-' + key }));
      return w.listFails ? (() => { throw new RH.DataUnavailable('x'); })() : rows.reverse();
    },
    openSavedReport: async (_u, id) => {
      if (w.trial !== 'active' && w.used < 10) return null;
      let n = 0;
      for (const [key, m] of w.made.entries()) { n++; if (m.id === id) return { report_id: m.id, number: n, generated_at: w.generatedAt || '2026-10-02T12:00:00+00:00', private_context_id: 'ctx-' + key, body: JSON.stringify(m.report) }; }
      return null;
    },
    subjectOf: async (ctx) => { const m = ctx && w.made.get(ctx.slice(4)); return { address: m ? m.address : null, label: m ? E.cleanDisplayName(m.label, 80) : null }; },
    // build step 7: the viewer's own header, read when a report is shown
    headerOf: async () => { if (w.headerFails) throw new RH.DataUnavailable('x'); return w.header; },
  });
  return w;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  const p = normalize(join(root, decodeURIComponent(url)));
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  // Read BEFORE writing any header. The old form sent `writeHead(200)` first and awaited the file inside `.end(...)`, so a request
  // for a file that does not exist (a favicon, a prefetch) threw AFTER the 200 head was out, and the catch's `writeHead(404)` then
  // raised ERR_HTTP_HEADERS_SENT and killed the whole test process - a crash that only fires when such a request races the run.
  let body;
  try { body = await readFile(p); } catch { res.writeHead(404).end('not found'); return; }
  // The deployed page is the SOURCE page after the brand overlay, which widens its escaped HomeSignal origin pattern to accept both hosts
  // (brand_stage.py ESC_ORIGIN_RE). Apply exactly that one rule here, because the invite link the server builds now names the Jody origin.
  if (extname(p) === '.html') body = Buffer.from(String(body).split('https:\\/\\/homesignal\\.net').join('https:\\/\\/(?:homesignal\\.net|jodytracks\\.com)'));
  res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();

/** Opens the page on a world. `lose` (a function of the report request body): the server handles that call, but its answer never
 *  reaches the page, the case where a retry could otherwise be charged twice. */
async function open({ compare = true, w = world(), signedIn = true, hash = '', width = 1280, height = 900, lose = () => false, loseInvite = () => false, name = '', tz = '', accountClosed = false } = {}) {
  const ctx = await browser.newContext(tz ? { viewport: { width, height }, timezoneId: tz } : { viewport: { width, height } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const page = await ctx.newPage();
  // Saved reports are plain links until the agent chooses "Compare reports"; a test that ticks a row's box is that agent, so it enters the mode first.
  const realCheck = page.check.bind(page);
  page.check = async (sel, o) => { if (/#saved-list/.test(sel) && !(await page.$eval('#saved', (e) => e.classList.contains('cmp-on')))) await page.click('#compare-mode'); return realCheck(sel, o); };
  await page.exposeFunction('__hsNameSaved', (v) => { w.header = { ...w.header, agent: E.cleanDisplayName(v, 80) }; }); // the server reads the saved name from the account
  const errors = [], reports = [], trials = [], foreign = [], saved = [], shareCalls = [], watchCalls = [], billingCalls = [], checkouts = [];
  await page.exposeFunction('__hsPaddleOpen', (o) => { checkouts.push(o); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.route('**/*', async (route) => {
    const r = route.request(), url = r.url();
    // Compare is hidden at launch (COMPARE_AT_LAUNCH = false in the page). The comparison tests below keep proving the engine and its UI by serving the page with the
    // switch ON (open() with compare: true, the default); the launch section (N) opens it exactly as shipped (compare: false).
    if (compare && url.split('?')[0].endsWith(PAGE)) {
      const html = (await readFile(join(root, PAGE.slice(1)), 'utf8')).replace('var COMPARE_AT_LAUNCH = false;', 'var COMPARE_AT_LAUNCH = true;')
        .split('https:\\/\\/homesignal\\.net').join('https:\\/\\/(?:homesignal\\.net|jodytracks\\.com)'); // the brand overlay's origin rule, as above
      if (!html.includes('COMPARE_AT_LAUNCH = true;')) throw new Error('the launch switch is not in the page');
      return route.fulfill({ status: 200, contentType: 'text/html', body: html });
    }
    if (url.startsWith(base)) return route.continue();
    if (url.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: SB_STUB(signedIn, name) });
    if (url === MANAGE_FN) {
      const body = r.postData() ? JSON.parse(r.postData()) : null;
      shareCalls.push({ auth: r.headers().authorization || null, apikey: r.headers().apikey || null, body });
      const res = await w.manageHandler(new Request(url, { method: 'POST', headers: { authorization: r.headers().authorization || '', 'content-type': 'application/json' }, body: r.postData() }));
      return route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
    }
    if (url === BILLING_FN) {
      const body = r.postData() ? JSON.parse(r.postData()) : null;
      billingCalls.push({ auth: r.headers().authorization || null, apikey: r.headers().apikey || null, body });
      if (w.billingGone) return route.abort(); // the answer never reaches the page
      const res = await w.billingHandler(new Request(url, { method: 'POST', headers: { authorization: r.headers().authorization || '', 'content-type': 'application/json' }, body: r.postData() }));
      return route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
    }
    // Paddle.js: the overlay is opened by this script. The stand-in keeps what the page asked it to open (window.__paddleOpens) and charges nobody.
    if (url === PADDLE_JS) { if (w.paddleBlocked) return route.abort(); return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.__paddleOpens=[];window.__paddleInit=null;window.Paddle={Environment:{set:function(){}},Initialize:function(o){window.__paddleInit=o;},Checkout:{open:function(o){window.__paddleOpens.push(o);if(window.__hsPaddleOpen)window.__hsPaddleOpen(JSON.parse(JSON.stringify(o)));}}};' }); }
    if (url === WATCH_FN) {
      const body = r.postData() ? JSON.parse(r.postData()) : null;
      watchCalls.push({ auth: r.headers().authorization || null, apikey: r.headers().apikey || null, body });
      // holdNextWatchList: the server has the list and the answer is on its way; it arrives only when the test lets it (after the person has moved on)
      if (w.holdNextWatchList && body && body.action === 'list') { w.holdNextWatchList = false; await new Promise((res) => { w.releaseWatchList = res; }); }
      const res = await w.watchHandler(new Request(url, { method: 'POST', headers: { authorization: r.headers().authorization || '', 'content-type': 'application/json' }, body: r.postData() }));
      return route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
    }
    if (url === REPORT_FN || url === TRIAL_FN) {
      const body = r.postData() ? JSON.parse(r.postData()) : null;
      const rec = { auth: r.headers().authorization || null, apikey: r.headers().apikey || null, body };
      // a saved-reports read (build step 6) is not a report request: it is kept apart so "one request per report" stays checkable
      (url === REPORT_FN ? (body && body.action ? saved : reports) : trials).push(rec);
      if (url === REPORT_FN) w.lastAddress = body && body.address;
      // holdNextOpen: the server has the saved report and the answer is on its way; it arrives only when the test lets it (after the person has moved on)
      if (url === REPORT_FN && w.holdNextOpen && body && body.action === 'open') { w.holdNextOpen = false; await new Promise((res) => { w.releaseOpen = res; }); }
      const res = await (url === REPORT_FN ? w.reportHandler : w.trialHandler)(new Request(url, { method: 'POST', headers: { authorization: rec.auth || '', 'content-type': 'application/json' }, body: r.postData() }));
      const answer = await res.text();
      if (url === REPORT_FN && !(body && body.action) && lose(body)) return route.abort(); // the server did the work (and charged); only its answer is lost
      if (url === TRIAL_FN && body && body.action === 'invite' && loseInvite(body)) return route.abort(); // the invite was made; its answer is lost
      return route.fulfill({ status: res.status, contentType: 'application/json', body: answer });
    }
    foreign.push(url); return route.abort();
  });
  TRIALS.set(page, trials);
  await page.goto(base + PAGE + hash, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sb && window.__sb.listeners.length > 0);
  // "Account and administration" (Billing, Invite an agent) is a <details> that is CLOSED until wanted, so a control inside it has no box. The
  // checks of those cards are about the cards, so they are read with the section open; the closed default is asserted on its own (Part L, accountClosed).
  if (!accountClosed) await page.evaluate(() => { document.getElementById('account').open = true; });
  return { ctx, page, errors, reports, trials, foreign, saved, shareCalls, watchCalls, billingCalls, checkouts, w };
}
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
// WHAT A PERSON SEES, not what the attribute says. `el.hidden` is only the attribute: a page rule that sets a display (the cards below are display:grid by id)
// beats the browser's own rule for it, so an element can have hidden === true and still be drawn. That is exactly what happened live in Manual Test Part B
// (2026-10-04: Billing, "Invite an agent", "Saved reports" for a signed-out visitor; the Share box under a report that was not saved), and every earlier
// check passed because it read the attribute. So "not shown" is asserted here as: computed display is not none AND the box has a size.
const CARDS = ['#billing', '#team', '#saved', '#compare', '#profile', '#share', '#watch'];
const drawn = (page, sel) => page.$eval(sel, (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; });
const drawnCards = (page) => page.evaluate((sels) => sels.filter((sel) => { const e = document.querySelector(sel), s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && r.width > 0 && r.height > 0; }), CARDS);
const TRIALS = new WeakMap();
const trialsOf = (page) => TRIALS.get(page);
const settled = (page) => page.waitForFunction(() => !/Making the report/.test(document.getElementById('status').textContent) && !/^Sign in/.test(document.getElementById('trial-count').textContent), null, { timeout: 8000 }).catch(() => {});
async function make(page, address = ADDRESS) {
  await page.fill('#addr', address);
  await page.click('#go');
  await page.waitForFunction(() => !/Making the report/.test(document.getElementById('status').textContent) && document.getElementById('status').textContent.trim() !== '', null, { timeout: 8000 }).catch(() => {});
}
const waitCount = (page, re) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById('trial-count').textContent), re.source, { timeout: 8000 }).catch(() => {});

// ---- 1. the invite link: joined once, the token gone from the address bar and the tab ------------------------------------------------
{
  const w = world({ trial: null });
  // the link exactly as the trial function hands it to the admin who created the trial (build step 5d): its path is this page and its
  // fragment is what this page reads, so a change to either half of the invite link fails here
  const link = new URL(E.inviteLink(TOKEN));
  ok(link.origin === 'https://jodytracks.com' && link.pathname === PAGE, '1-0 the invite link the server makes points at this page', link.href);
  const { ctx, page, errors, trials, foreign } = await open({ w, signedIn: false, hash: link.hash });
  ok((await page.evaluate(() => location.hash)) === '' && !(await page.evaluate(() => location.href)).includes('hse1_'), '1a the invite token is removed from the address bar on load');
  ok(/join your brokerage/.test(await text(page, '#trial-count')) && trials.length === 0, '1b signed out, the page asks the person to sign in to join, and calls nothing');
  await page.click('#signin');
  await page.fill('#auth-email', 'agent@example.test');
  await page.click('#auth-submit');
  await page.waitForSelector('#auth-code', { state: 'visible' });
  ok((await page.evaluate(() => window.__sb.otp[0].options.shouldCreateUser)) === true, '1c the sign-in may create an account (an invited person usually has none)');
  await page.fill('#auth-code', '123456');
  await page.click('#auth-submit');
  await waitCount(page, /reports used/);
  ok(trials.length === 1 && trials[0].body.action === 'redeem' && trials[0].body.token === TOKEN && trials[0].auth === 'Bearer user-token',
    '1d after sign-in the page redeems the invite once, with the person\'s own token', trials.map((t) => t.body));
  ok(w.redeemed === 1 && /^0 of 10 reports used$/.test(await text(page, '#trial-count')) && /joined/.test(await text(page, '#trial-sub')),
    '1e the panel says the person joined and has 10 free reports left', [await text(page, '#trial-count'), await text(page, '#trial-sub')]);
  ok((await page.evaluate(() => sessionStorage.getItem('hs-da-invite'))) === null, '1f the per-tab invite slot is emptied once the invite has been used');
  ok(!(await page.$eval('#go', (b) => b.disabled)), '1g "Make report" is offered');
  ok(errors.length === 0 && foreign.length === 0, '1h no page error, and nothing fetched but the page, its libraries, the sign-in stand-in and the two functions', { errors, foreign });
  await ctx.close();
}

// ---- 2. a report that uses a free report, and one that does not -------------------------------------------------------------------------
{
  const w = world({ used: 3 });
  const { ctx, page, errors, reports, foreign } = await open({ w });
  await waitCount(page, /^3 of 10 reports used$/);
  ok(/^3 of 10 reports used$/.test(await text(page, '#trial-count')), '2a signed in, the panel reads the trial: 7 left');
  await page.waitForTimeout(200);
  ok(trialsOf(page).length === 1, '2a2 the trial is read once, though the sign-in library reports the session twice on load (getSession and INITIAL_SESSION)', trialsOf(page).length);
  await make(page);
  ok(reports.length === 1 && reports[0].auth === 'Bearer user-token' && V4.test(reports[0].body.idempotency_key || '')
     && JSON.stringify(Object.keys(reports[0].body).sort()) === '["address","idempotency_key","view"]' && reports[0].body.view === 'customer',
    '2b one request, with the person\'s token, the customer view and a random v4 key, and nothing else', reports.map((r) => r.body));
  ok(w.used === 4 && (await page.$$('#report .da-rv-sec')).length > 0 && /used 1 of your account/.test(await text(page, '#creditnote')),
    '2c a report that shows development is drawn and says it used one free report', await text(page, '#creditnote'));
  ok(/^4 of 10 reports used$/.test(await text(page, '#trial-count')), '2d the panel now says 6 left, from the report function\'s own count');
  // a fresh world with no traceable record: a "No data ingested" report
  await ctx.close();
  const w2 = world({ used: 4, untraceable: true });
  const o2 = await open({ w: w2 });
  await waitCount(o2.page, /^4 of 10 reports used$/);
  await make(o2.page);
  ok(w2.used === 4 && /did not use one of your reports: No data ingested/.test(await text(o2.page, '#creditnote')) && /^4 of 10 reports used$/.test(await text(o2.page, '#trial-count')),
    '2e a "No data ingested" report says it used nothing, and the count stays', [await text(o2.page, '#creditnote'), await text(o2.page, '#trial-count')]);
  // the empty-source state on the launch test location (Brigham City, UT 84302), read off the page the way a person sees it: a plain answer, not a failure
  const hero = await o2.page.$eval('#report .da-rv-sec--outcome', (e) => ({ title: e.querySelector('.da-rv-h2').textContent.trim(), body: e.querySelector('.da-rv-outcome-p').textContent.trim() })).catch(() => null);
  ok(hero && hero.title === 'No data ingested' && /It is not a finding that there is no development\./.test(hero.body) && (await o2.page.$$('#report .da-rv-card')).length === 0,
    '2e2 the report page leads with "No data ingested" and the founder\'s sentence that it is not a finding of no development, and draws no project', hero);
  const st2 = await o2.page.$eval('#status', (e) => ({ text: e.textContent.trim(), cls: e.className }));
  ok(/^Report ready: No data ingested for this address\./.test(st2.text) && !/\b0 official records?\b/.test(st2.text) && st2.cls === '',
    '2e3 the status line says "No data ingested", never "0 official records within 0.5 miles", and is not styled as an error', st2);
  ok(await o2.page.$eval('#report', (e) => !e.hidden) && (await o2.page.$$('#status.err')).length === 0 && !/\b(error|could not|try again|something went wrong)\b/i.test(await text(o2.page, '#report')),
    '2e4 nothing on the page reads or looks like an error: the report is shown, the status is not red, no failure wording', await text(o2.page, '#report'));
  ok(!/\b0 (official )?(records?|projects?)\b/i.test(await text(o2.page, '#report')) && !(await text(o2.page, '#report')).includes('No development activity'),
    '2e5 and it states no measured zero and does not use the other outcome\'s words ("No development activity"): the two founder outcomes are never confused');
  ok(errors.length === 0 && o2.errors.length === 0 && foreign.length === 0 && o2.foreign.length === 0, '2f no page error, nothing foreign fetched', { errors, e2: o2.errors });
  // RENDERED, not the attribute (Manual Test Part B, 2026-10-04). A "No data ingested" report is not saved, so nothing about it can be shared or watched: no Share box and no
  // Watch box is DRAWN under it, while the report itself is (the positive control: this check can see a box that is on screen).
  ok(!(await drawn(o2.page, '#share')) && !(await drawn(o2.page, '#watch')) && (await drawn(o2.page, '#report')) && (await drawn(o2.page, '#rf')),
    '2g after a "No data ingested" report no Share box and no Watch box is drawn, while the report and the form are', { share: await drawn(o2.page, '#share'), watch: await drawn(o2.page, '#watch') });
  await o2.ctx.close();
  // A visitor who is not signed in sees none of the member cards. Billing, "Invite an agent", "Saved reports", Compare, "Your name", Share and Watch are all hidden by the
  // script and each has a display:grid rule of its own, so only the page's [hidden] rule keeps them off the screen.
  const so = await open({ w: world(), signedIn: false });
  const drawnOut = await drawnCards(so.page);
  ok(drawnOut.length === 0 && (await drawn(so.page, '#rf')) && (await drawn(so.page, '#trial')),
    '2h signed out, none of the seven member cards is drawn (Billing, Invite an agent, Saved reports, Compare, Your name, Share, Watch), while the form and the sign-in panel are', drawnOut);
  // the instrument must be able to see the defect: take the page's [hidden] rule out of the live stylesheet (the page as it was before the fix) and the same read must now
  // find all seven drawn. The count of rules removed is asserted, so a mutation that did not apply cannot pass as a kill.
  // The page also keeps its empty wrappers (the account section, the share/watch row) off the screen with `:has()` rules; those are taken out as well, so what is read is the
  // [hidden] rule alone, exactly as before the wrappers existed.
  const removed = await so.page.evaluate(() => { let n = 0; for (const sh of document.styleSheets) { for (let i = sh.cssRules.length - 1; i >= 0; i--) { const t = sh.cssRules[i].selectorText; if (t === '[hidden]') { sh.deleteRule(i); n++; } else if (t && t.includes(':has(')) sh.deleteRule(i); } } return n; });
  const drawnOld = await drawnCards(so.page);
  ok(removed === 1 && JSON.stringify(drawnOld.slice().sort()) === JSON.stringify(CARDS.slice().sort()),
    '2i without the page\'s [hidden] rule the same read finds the hidden cards drawn: this check fails on the old page', { removed, drawnOld });
  ok(so.errors.length === 0 && so.foreign.length === 0, '2j signed out: no page error, nothing foreign fetched', { e: so.errors, f: so.foreign });
  await so.ctx.close();
}

// ---- 3. a lost answer is retried with the same key, and is not charged twice -------------------------------------------------------------
{
  const w = world({ used: 0 });
  let lost = 0;
  const { ctx, page, reports } = await open({ w, lose: () => lost++ === 0 }); // the server charges the first request, but its answer never arrives
  await waitCount(page, /^0 of 10 reports used$/);
  await make(page);
  ok(/could not be reached/.test(await text(page, '#status')) && /will not use a second report/.test(await text(page, '#status')),
    '3a a lost answer says so, and says pressing again will not use a second free report');
  await page.click('#go');
  await page.waitForFunction(() => document.querySelectorAll('#report .da-rv-sec').length > 0, null, { timeout: 8000 }).catch(() => {});
  ok(reports.length === 2 && reports[0].body.idempotency_key === reports[1].body.idempotency_key, '3b pressing again for the same address resends the SAME key', reports.map((r) => r.body.idempotency_key));
  ok(w.used === 1 && /the report you already made for this address/.test(await text(page, '#creditnote')) && /did not use another/.test(await text(page, '#creditnote'))
     && /^1 of 10 reports used$/.test(await text(page, '#trial-count')),
    '3c the server had already charged the first request: the retry gets that same report, says it used no second one, and 9 are left', [w.used, await text(page, '#creditnote')]);
  await make(page, OTHER);
  ok(reports.length === 3 && reports[2].body.idempotency_key !== reports[1].body.idempotency_key && V4.test(reports[2].body.idempotency_key) && w.used === 2,
    '3d a new address gets a new key, and is a new report');
  await make(page, OTHER);
  ok(reports.length === 4 && reports[3].body.idempotency_key !== reports[2].body.idempotency_key && w.used === 3,
    '3e once an answer arrived, asking again is a new report with a new key (the page never reuses a finished key)');
  await ctx.close();
}

// ---- 3x. the report rate limit, in plain words: nothing was made, nothing used, and it says how long to wait ---------------------------------------------------
{
  const cases = [
    [{ retryAfterSeconds: 30, limitedBy: 'user', windowSeconds: 60 }, /^You have asked for a lot of reports in a short time\. Try again in 30 seconds\. This did not use one of your reports\.$/, 'a person\'s own ceiling, 30 seconds'],
    [{ retryAfterSeconds: 1, limitedBy: 'user', windowSeconds: 60 }, /Try again in 1 second\. This did not use one of your reports\.$/, 'one second is singular'],
    [{ retryAfterSeconds: 600, limitedBy: 'brokerage', windowSeconds: 3600 }, /^Your brokerage has asked for a lot of reports in a short time\. Try again in 10 minutes\./, 'the brokerage\'s ceiling, 10 minutes'],
    [{ retryAfterSeconds: 72000, limitedBy: 'user', windowSeconds: 86400 }, /Try again in 20 hours\./, 'the day\'s ceiling, 20 hours'],
  ];
  for (const [rate, re, what] of cases) {
    const w = world({ used: 4 });
    const { ctx, page, reports, errors, foreign } = await open({ w });
    await waitCount(page, /^4 of 10 reports used$/);
    w.rate = rate;
    await make(page);
    const st = await page.$eval('#status', (e) => ({ text: e.textContent.trim(), err: e.classList.contains('err') }));
    ok(re.test(st.text) && st.err, '3x ' + what + ': the page says so in plain words and shows it as a refusal', st);
    ok(w.used === 4 && /^4 of 10 reports used$/.test(await text(page, '#trial-count')), '3x ' + what + ': nothing was used: the brokerage still has 6 free reports left', [w.used, await text(page, '#trial-count')]);
    ok(reports.length === 1 && (await page.$$('#report .da-rv-sec')).length === 0, '3x ' + what + ': one request was sent and no report is drawn', [reports.length, (await page.$$('#report .da-rv-sec')).length]);
    const shown = await text(page, 'main');
    ok(!/\b429\b|rate_limited|retry_after/.test(shown), '3x ' + what + ': no status code, error code or field name is shown to the person', shown.slice(0, 200));
    // Chromium itself logs one console line for any non-2xx answer; that single line is the expected network log, not a page error
    ok(errors.filter((e) => !/Failed to load resource: the server responded with a status of 429/.test(e)).length === 0 && errors.length <= 1 && foreign.length === 0, '3x ' + what + ': no page error and nothing foreign fetched (the one network log Chromium writes for a 429 is expected)', errors);
    await ctx.close();
  }
  // when the window has passed, the very same page makes the report
  const w = world({ used: 4 });
  const { ctx, page } = await open({ w });
  await waitCount(page, /^4 of 10 reports used$/);
  w.rate = { retryAfterSeconds: 5, limitedBy: 'user', windowSeconds: 60 };
  await make(page);
  w.rate = null;
  await page.click('#go');
  await page.waitForFunction(() => document.querySelectorAll('#report .da-rv-sec').length > 0, null, { timeout: 8000 }).catch(() => {});
  ok(w.used === 5 && /^5 of 10 reports used$/.test(await text(page, '#trial-count')), '3x and once the wait is over the same button makes the report: one free report used, 5 left', [w.used]);
  await ctx.close();
}

// ---- 4. who may make reports, in plain words -----------------------------------------------------------------------------------------------
for (const [label, w, count, disabled] of [
  ['a used-up trial', world({ used: 10 }), /10 of 10 reports used/, true],
  ['no trial', world({ trial: null }), /not linked to an account/, true],
  ['a revoked trial', world({ trial: 'revoked' }), /access has ended/, true],
  ['an admin', world({ trial: null, admin: true }), /HomeSignal admin/, false],
]) {
  const { ctx, page, errors } = await open({ w });
  await waitCount(page, count);
  ok(count.test(await text(page, '#trial-count')) && (await page.$eval('#go', (b) => b.disabled)) === disabled,
    '4 ' + label + ': the panel says so, and "Make report" is ' + (disabled ? 'not offered' : 'offered'), await text(page, '#trial-count'));
  ok(errors.length === 0, '4 ' + label + ': no page error', errors);
  await ctx.close();
}
{
  // ---- 4z. NO FREE PLAN (founder, 2026-11-16): an account with no paid plan and no free reports it was promised -------------------------------
  const w = world({ role: 'owner', used: 0 }); w.noFree = true;
  const { ctx, page, reports, errors } = await open({ w });
  await waitCount(page, /paid plan is needed/);
  ok(/A paid plan is needed to make reports/.test(await text(page, '#trial-count')) && /saved reports stay available/.test(await text(page, '#trial-sub')) && (await page.$eval('#go', (b) => b.disabled)),
    '4z1 an unpaid account with no promised free reports is told a paid plan is needed, is told its saved reports stay open, and "Make report" is not offered', [await text(page, '#trial-count'), await text(page, '#trial-sub')]);
  ok(!/free|trial/i.test(await text(page, '#trial-count') + ' ' + await text(page, '#trial-sub')), '4z2 and the panel promises no free report and no trial');
  // forced past the disabled button, the server's refusal (402 payment_required) is said in plain words and nothing is made
  await page.fill('#addr', '100 Main St, Springfield, IL 62701');
  await page.$eval('#go', (b) => { b.disabled = false; });
  await page.click('#go');
  await page.waitForFunction(() => /paid plan is needed/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/A paid plan is needed to make reports/.test(await text(page, '#status')) && !/402|payment_required/.test(await text(page, '#status')) && w.used === 0 && (await page.$$('#report .da-rv-sec')).length === 0,
    '4z3 a report forced past the button is refused by the server (402), the person is told why in plain words, nothing was made or charged', [await text(page, '#status'), w.used]);
  ok(errors.filter((e) => !/402/.test(e)).length === 0, '4z4 no page error', errors);
  await ctx.close();
}
{
  const w = world({ trial: null, admin: true });
  const { ctx, page, reports } = await open({ w });
  await waitCount(page, /HomeSignal admin/);
  await make(page);
  ok(reports.length === 1 && reports[0].body.idempotency_key === undefined && w.used === 0 && /Admin report: no report was used/.test(await text(page, '#creditnote')),
    '4e an admin\'s report carries no key (the report function refuses one), uses nothing, and says so', reports.map((r) => r.body));
  // an inert action (here Watch Property: no data-da-action) is as wide as the live ones (it was half width, 2026-11-01)
  const widths = await page.$$eval('#rail-actions .da-rv-act', (els) => els.map((e) => ({ t: e.textContent, inert: e.getAttribute('aria-disabled') === 'true', w: Math.round(e.getBoundingClientRect().width) })));
  ok(widths.length >= 3 && widths.some((b) => b.inert) && widths.every((b) => b.w === widths[0].w && b.w > 0),
    '4e2 every action in the rail is the same width, an inert one included', widths);
  await ctx.close();
}
{
  const w = world({ trial: null, redeem: 'unusable' });
  const { ctx, page, trials } = await open({ w, hash: '#invite=' + TOKEN });
  await waitCount(page, /not linked to an account/);
  ok(trials.length === 2 && trials[0].body.action === 'redeem' && trials[1].body.action === 'status' && /cannot be used: it may have expired, been used by someone else, or been withdrawn/.test(await text(page, '#trial-sub')),
    '4f an unusable invite: the page says it cannot be used, then shows what the account does have', [trials.map((t) => t.body.action), await text(page, '#trial-sub')]);
  ok((await page.evaluate(() => sessionStorage.getItem('hs-da-invite'))) === null, '4g and forgets the invite');
  await ctx.close();
}
{
  const w = world({ used: 9 });
  const { ctx, page } = await open({ w });
  await waitCount(page, /^9 of 10 reports used$/);
  await make(page);
  ok(w.used === 10 && /10 of 10 reports used/.test(await text(page, '#trial-count')) && (await page.$eval('#go', (b) => b.disabled)) && (await page.$$('#report .da-rv-sec')).length > 0,
    '4h the twentieth report is shown, and the panel then says the trial is complete and stops offering reports');
  await ctx.close();
}

// ---- 5. a phone -------------------------------------------------------------------------------------------------------------------------------
{
  const w = world({ used: 2 });
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await make(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok((await page.$$('#report .da-rv-sec')).length > 0 && wide <= 0, '5a on a 390 px screen the report is drawn and the page does not scroll sideways', wide);
  await ctx.close();
}

// ---- 6. an owner invites an agent (build step 5e) ---------------------------------------------------------------------------------------
const teamShown = (page) => drawn(page, '#team'); // rendered, not the attribute (see `drawn`)
for (const [label, w, count] of [
  ['an agent', world({ role: 'agent' }), /reports used/],
  ['an admin', world({ trial: null, admin: true }), /HomeSignal admin/],
  ['a person with no trial', world({ trial: null, role: 'owner' }), /not part of a trial/],
  ['an owner of a used-up trial', world({ role: 'owner', used: 10 }), /10 of 10 reports used/],
  ['an owner of a revoked trial', world({ role: 'owner', trial: 'revoked' }), /trial has ended/],
]) {
  const { ctx, page, errors } = await open({ w });
  await waitCount(page, count);
  ok(!(await teamShown(page)) && errors.length === 0, '6a ' + label + ' is not offered "Invite an agent"', errors);
  await ctx.close();
}
{
  const w = world({ role: 'owner', used: 2 });
  const { ctx, page, trials, errors, foreign } = await open({ w });
  await waitCount(page, /^2 of 10 reports used$/);
  ok(await teamShown(page) && /Invite an agent/.test(await text(page, '#team-title')) && (await page.$eval('#minted', (e) => e.hidden)),
    '6b an owner of an active trial sees "Invite an agent", with no link yet');
  await page.click('#mint');
  await page.waitForFunction(() => !document.getElementById('minted').hidden || /could not/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const inv = trials.filter((t) => t.body && t.body.action === 'invite');
  ok(inv.length === 1 && JSON.stringify(inv[0].body) === '{"action":"invite"}' && inv[0].auth === 'Bearer user-token' && w.minted === 1,
    '6c one request to the trial function, with the person\'s own token and nothing but the action, and one invite made', inv.map((t) => t.body));
  const shown = await page.$eval('#invite-link', (e) => ({ v: e.value, ro: e.readOnly }));
  ok(shown.v === E.inviteLink(MINT_TOKEN) && shown.ro, '6d the link is the one invite-link form, in a read-only box', shown);
  const note = await text(page, '#invite-note');
  ok(/one agent/.test(note) && /October 16, 2026/.test(note) && /limit on agents/.test(note) && /only this once/.test(note),
    '6e the note says it is for one agent, until when it works, that a full seat limit stops it, and that it is shown once', note);
  await page.click('#copy-invite');
  await page.waitForFunction(() => /Copied|Selected/.test(document.getElementById('copy-invite').textContent), null, { timeout: 4000 }).catch(() => {});
  const copied = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
  ok(/^Copied$/.test(await text(page, '#copy-invite')) && copied === E.inviteLink(MINT_TOKEN), '6f "Copy link" copies exactly the link', [await text(page, '#copy-invite'), copied]);
  await page.click('#mint');
  await page.waitForTimeout(300);
  ok(w.minted === 2 && (await page.$eval('#invite-link', (e) => e.value)) === E.inviteLink(MINT_TOKEN) && /^Copy link$/.test(await text(page, '#copy-invite')),
    '6g a second press makes a second link (one per agent), and the copy button starts over');
  ok((await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage))).indexOf('hse1_') === -1, '6h the link is never stored in the browser');
  await page.evaluate(() => window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)));
  await page.waitForTimeout(200);
  ok(!(await teamShown(page)) && (await page.$eval('#invite-link', (e) => e.value)) === '' && (await page.$eval('#minted', (e) => e.hidden)),
    '6i signing out takes the card away and forgets the link');
  // signed in again as the owner, a link made, and then a DIFFERENT person signs in on the same tab: in the same moment (before the
  // page has asked anything about the new person) the card and the owner's link are gone
  await page.evaluate((s) => { window.__sb.session = s; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', s)); }, { access_token: 'user-token', user: { id: UID, email: 'agent@example.test' } });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => !document.getElementById('team').hidden, null, { timeout: 8000 }).catch(() => {});
  await page.click('#mint');
  await page.waitForFunction(() => !document.getElementById('minted').hidden, null, { timeout: 8000 }).catch(() => {});
  const swap = await page.evaluate(() => {
    const before = document.getElementById('invite-link').value;
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { before, hidden: document.getElementById('team').hidden, after: document.getElementById('invite-link').value };
  });
  ok(swap.before.includes('hse1_') && swap.hidden && swap.after === '', '6q a different person signing in on the tab takes the card and the owner\'s link away at once', swap);
  ok(errors.length === 0 && foreign.length === 0, '6j no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // the person is an owner when the page loads, but the database refuses at the moment of minting (they were made an agent meanwhile)
  const w = world({ role: 'owner' });
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  w.mint = 'refuse';
  await page.click('#mint');
  await page.waitForFunction(() => /owner/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/Only an owner of your brokerage can invite agents/.test(await text(page, '#team-status')) && (await page.$eval('#invite-link', (e) => e.value)) === '' && w.minted === 0,
    '6k the database refusing: plain words, and no link', await text(page, '#team-status'));
  w.mint = 'ok'; w.role = 'agent';
  await page.click('#mint');
  await page.waitForFunction(() => document.getElementById('team').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(!(await teamShown(page)) && w.minted === 0, '6l after a refusal the page reads the trial again, and the card goes away once the person is no longer an owner');
  await ctx.close();
}
{
  const w = world({ role: 'owner' });
  const { ctx, page } = await open({ w, loseInvite: () => true });
  await waitCount(page, /reports used/);
  await page.click('#mint');
  await page.waitForFunction(() => /could not be made/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/could not be made just now\. Try again/.test(await text(page, '#team-status')) && (await page.$eval('#invite-link', (e) => e.value)) === '' && !(await page.$eval('#mint', (b) => b.disabled)),
    '6m a lost answer says to try again, shows no link, and offers the button again (an unseen link simply expires)', await text(page, '#team-status'));
  await ctx.close();
}
{
  const w = world({ role: 'owner', used: 9 });
  const { ctx, page } = await open({ w });
  await waitCount(page, /^9 of 10 reports used$/);
  ok(await teamShown(page), '6n an owner with one report left is offered the card');
  await make(page);
  ok(w.used === 10 && !(await teamShown(page)), '6o using the last free report takes the card away (no agent could make a report)');
  await ctx.close();
}
{
  const w = world({ role: 'owner' });
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await page.click('#mint');
  await page.waitForFunction(() => !document.getElementById('minted').hidden, null, { timeout: 8000 }).catch(() => {});
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(!(await page.$eval('#minted', (e) => e.hidden)) && wide <= 0, '6p on a 390 px screen the link is shown and the page does not scroll sideways', wide);
  await ctx.close();
}

// ---- 7. saved reports (build step 6): the brokerage's stored reports, opened as stored, never charged ---------------------------------
const ADDRESS_2 = addressNo(2);
const savedShown = (page) => page.$eval('#saved', (e) => !e.hidden);
const rowsOf = (page) => page.$$eval('#saved-list .sv-open', (bs) => bs.map((b) => b.textContent.trim()));
const waitRows = (page, k) => page.waitForFunction((c) => document.querySelectorAll('#saved-list .sv-open').length === c, k, { timeout: 8000 }).catch(() => {});
{
  const w = world();
  const { ctx, page, errors, reports, saved, foreign } = await open({ w });
  await waitCount(page, /reports used/);
  ok(await savedShown(page) && (await rowsOf(page)).length === 0 && /No reports saved yet/.test(await text(page, '#saved-status')),
    '7a a trial member with no report yet sees the card and is told none is saved', await text(page, '#saved-status'));
  await make(page, ADDRESS); await make(page, ADDRESS_2);
  await waitRows(page, 2);
  const rows = await rowsOf(page);
  ok(rows.length === 2 && /^Report 2 · /.test(rows[0]) && /^Report 1 · /.test(rows[1]) && rows[0].includes(ADDRESS_2) && rows[1].includes(ADDRESS),
    '7b the list is newest first, each with its number, its address and its date', rows);
  ok(reports.length === 2 && w.used === 2, '7c listing made no report and used no free report', { reports: reports.length, used: w.used });
  const lists = saved.filter((r) => r.body.action === 'list');
  ok(lists.length >= 1 && lists.every((r) => JSON.stringify(r.body) === '{"action":"list"}' && r.auth === 'Bearer user-token'), '7d a list request carries the action and the person\'s own token, nothing else', lists.map((r) => r.body));
  await page.evaluate(() => { document.getElementById('report').textContent = ''; });
  await page.click('#saved-list li:nth-child(2) .sv-open');
  await page.waitForFunction(() => /Saved report 1/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const opens = saved.filter((r) => r.body.action === 'open');
  ok(opens.length === 1 && opens[0].body.report_id === 'c0000000-0000-4000-8000-000000000001' && Object.keys(opens[0].body).sort().join() === 'action,report_id', '7e opening sends the action and the report id only (no address, no key)', opens.map((o) => o.body));
  ok((await page.$eval('#report', (e) => e.textContent.trim().length)) > 100 && !(await page.$eval('#creditnote', (e) => e.hidden)) && /did not use a report/.test(await text(page, '#creditnote')),
    '7f the stored report is shown and the page says opening did not use a free report', await text(page, '#creditnote'));
  ok(w.used === 2 && reports.length === 2 && /Saved report 1/.test(await text(page, '#saved-status')), '7g opening used no free report and made no report request', { used: w.used });
  w.made.forEach((m) => { m.address = null; }); // the private layer has purged the addresses
  await page.evaluate(() => window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)));
  await page.waitForTimeout(200);
  ok(!(await savedShown(page)) && (await rowsOf(page)).length === 0, '7h signing out hides the card and empties the list', await rowsOf(page));
  await page.evaluate((s2) => { window.__sb.session = s2; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', s2)); }, { access_token: 'user-token', user: { id: UID, email: 'agent@example.test' } });
  await waitRows(page, 2);
  const purged = await rowsOf(page);
  ok(purged.length === 2 && purged.every((r) => /address no longer kept/.test(r)), '7i a report whose address has been purged is still listed and opens, saying the address is no longer kept', purged);
  ok((await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage))).indexOf('c0000000') === -1, '7j no report id is kept in the browser');
  ok(errors.length === 0 && foreign.length === 0, '7k no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // a different person on the same tab: the first person's list and report are gone in the same moment
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  await waitRows(page, 1);
  const swap = await page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { hidden: document.getElementById('saved').hidden, rows: document.querySelectorAll('#saved-list .sv-open').length };
  });
  ok(swap.hidden && swap.rows === 0, '7l a different person signing in takes the list away at once', swap);
  await ctx.close();
}
{
  // no standing, no card: a person with no trial, and a trial that has ended
  for (const [label, opts] of [['no trial', { trial: null }], ['an ended trial', { trial: 'revoked' }]]) {
    const { ctx, page, saved } = await open({ w: world(opts) });
    await settled(page);
    await page.waitForTimeout(300);
    ok(!(await savedShown(page)) && saved.length === 0, '7m ' + label + ': the card is not offered and nothing is asked', saved.length);
    await ctx.close();
  }
}
{
  // a trial whose 10 reports are used: the card stays, the stored reports reopen, and the page makes no new one
  const w = world({ used: 9 });
  const { ctx, page, reports } = await open({ w });
  await waitCount(page, /^9 of 10 reports used$/);
  await make(page);
  await waitCount(page, /reports used/);
  await waitRows(page, 1);
  ok(w.used === 10 && await savedShown(page), '7n after the 10th report the card is still offered', w.used);
  await page.click('#saved-list .sv-open');
  await page.waitForFunction(() => /Saved report/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/Saved report 1/.test(await text(page, '#saved-status')) && reports.length === 1 && w.used === 10, '7o a complete trial reopens a saved report and uses nothing', await text(page, '#saved-status'));
  await ctx.close();
}
{
  const w = world(); w.listFails = true;
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => /could not be read/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/could not be read just now/.test(await text(page, '#saved-status')) && (await rowsOf(page)).length === 0, '7p a list that cannot be read says so in plain words and shows no rows', await text(page, '#saved-status'));
  w.listFails = false;
  await ctx.close();
}
{
  const w = world();
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await make(page);
  await waitRows(page, 1);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(await savedShown(page) && wide <= 0, '7q on a 390 px screen the list is shown and the page does not scroll sideways', wide);
  await ctx.close();
}

// ---- 8. the header and "Your name on reports" (build step 7) -------------------------------------------------------------------------------
const profileShown = (page) => page.$eval('#profile', (e) => !e.hidden);
const editBy = (page) => page.click('#by-edit'); // the name box is behind "Edit" on the Report by line
const byName = (page) => page.$eval('#by-name', (e) => e.textContent.trim());
const whoLine = (page) => page.$eval('#report .da-rv-who', (e) => e.textContent.trim()).catch(() => null);
const labelLine = (page) => page.$eval('#report .da-rv-label', (e) => e.textContent.trim()).catch(() => null);
{
  const w = world();
  const { ctx, page, errors, foreign, reports } = await open({ w });
  await waitCount(page, /reports used/);
  ok(await profileShown(page) && (await page.$eval('#agent-name', (e) => e.value)) === '' && (await byName(page)) === 'Not set' && (await page.$eval('#by-edit', (e) => e.textContent)) === 'Add name' && await page.$eval('#profile', (e) => !!e.closest('.create') && !e.closest('#account')) && !(await page.$eval('#pf', (e) => e.checkVisibility())),
    '8a a trial member sees "Report by: Not set" with an Add name button inside Create a property report (not Account), the box empty and closed');
  await page.fill('#label', 'Smith buyers');
  await make(page);
  ok(await whoLine(page) === 'Acme Realty' && await labelLine(page) === 'Smith buyers' && reports[0].body.label === 'Smith buyers',
    '8b a report shows the brokerage\'s name from the account, and the client label the person typed, in its header (no name yet, so none is invented)', [await whoLine(page), await labelLine(page)]);
  await editBy(page);
  await page.fill('#agent-name', '  Pat   Agent ');
  await page.click('#save-name');
  await page.waitForFunction(() => /^Saved/.test(document.getElementById('profile-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const upd = await page.evaluate(() => window.__sb.updates);
  ok(upd.length === 1 && JSON.stringify(upd[0]) === '{"data":{"full_name":"Pat Agent"}}' && /^Saved/.test(await text(page, '#profile-status')),
    '8c saving sends ONE update to the sign-in account, with the name as one clean line and nothing else, and says it is saved', upd);
  ok((await page.$eval('#agent-name', (e) => e.value)) === 'Pat Agent' && (await byName(page)) === 'Pat Agent' && !(await page.$eval('#pf', (e) => e.checkVisibility())) && (await page.$eval('#by-edit', (e) => e.textContent)) === 'Edit',
    '8c2 and the line shows the cleaned name with an Edit button, the editor closed');
  await editBy(page); await page.fill('#agent-name', 'Someone Else'); await page.click('#cancel-name');
  ok((await byName(page)) === 'Pat Agent' && (await page.$eval('#agent-name', (e) => e.value)) === 'Pat Agent' && (await page.evaluate(() => window.__sb.updates.length)) === 1 && !(await page.$eval('#pf', (e) => e.checkVisibility())),
    '8c3 Cancel leaves the saved name unchanged, sends nothing and closes the editor');
  await page.fill('#label', ''); // the second report is made with no client label
  await make(page, OTHER);
  ok(await whoLine(page) === 'Acme Realty · Pat Agent', '8d the next report\'s header carries the name', await whoLine(page));
  // reopening an earlier report: its header is the viewer\'s NOW, and its label is the one saved with it
  await page.waitForFunction(() => document.querySelectorAll('#saved-list .sv-open').length === 2, null, { timeout: 8000 }).catch(() => {});
  await page.click('#saved-list li:last-child .sv-open');
  await page.waitForFunction(() => /Saved report 1/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await whoLine(page) === 'Acme Realty · Pat Agent' && await labelLine(page) === 'Smith buyers', '8e a reopened report shows the viewer\'s header and the client label saved with it', [await whoLine(page), await labelLine(page)]);
  await page.click('#saved-list li:first-child .sv-open');
  await page.waitForFunction(() => /Saved report 2/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await whoLine(page) === 'Acme Realty · Pat Agent' && await labelLine(page) === null, '8e2 a report made with no client label shows none', await labelLine(page));
  ok((await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage))).indexOf('Pat') === -1, '8f the name is kept in the sign-in account only: nothing about it is in the browser\'s storage');
  ok(errors.length === 0 && foreign.length === 0, '8g no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // the name already on the account is filled in once, and a report being made never overwrites what is being typed
  const w = world(); w.header = { brokerage: 'Acme Realty', agent: 'Jo Agent' };
  const { ctx, page } = await open({ w, name: 'Jo Agent' });
  await waitCount(page, /reports used/);
  ok((await page.$eval('#agent-name', (e) => e.value)) === 'Jo Agent' && (await byName(page)) === 'Jo Agent', '8h the line and the box start with the name already on the person\'s account');
  await editBy(page);
  await page.fill('#agent-name', 'Jo Q. Agent');
  await make(page);
  ok((await page.$eval('#agent-name', (e) => e.value)) === 'Jo Q. Agent' && await whoLine(page) === 'Acme Realty · Jo Agent',
    '8i making a report does not overwrite a name being typed, and the header uses the SAVED name until the person saves', [await page.$eval('#agent-name', (e) => e.value), await whoLine(page)]);
  await page.fill('#agent-name', '');
  await page.click('#save-name');
  await page.waitForFunction(() => /removed/.test(document.getElementById('profile-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(JSON.stringify((await page.evaluate(() => window.__sb.updates))[0]) === '{"data":{"full_name":""}}' && /removed/.test(await text(page, '#profile-status')),
    '8j an empty box removes the name (an empty name is sent, which the server reads as none)');
  await make(page, OTHER);
  ok(await whoLine(page) === 'Acme Realty', '8j2 and the next report shows the brokerage alone', await whoLine(page));
  await ctx.close();
}
{
  // a name that cannot be saved, and one that is too long
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await page.evaluate(() => { window.__sb.updateFails = true; });
  await editBy(page);
  await page.fill('#agent-name', 'Pat Agent');
  await page.click('#save-name');
  await page.waitForFunction(() => /could not be saved/.test(document.getElementById('profile-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/could not be saved just now/.test(await text(page, '#profile-status')) && (await page.$eval('#profile-status', (e) => e.className)) === 'err' && (await page.$eval('#agent-name', (e) => e.value)) === 'Pat Agent',
    '8k a refused save says so in plain words and keeps what was typed');
  await page.evaluate(() => { window.__sb.updateFails = false; window.__sb.updates.length = 0; });
  await page.$eval('#agent-name', (e) => { e.maxLength = 1000; e.value = 'x'.repeat(81); });
  await page.click('#save-name');
  ok(/80 characters or fewer/.test(await text(page, '#profile-status')) && (await page.evaluate(() => window.__sb.updates.length)) === 0, '8l a name over 80 characters is refused by the page and nothing is sent');
  await ctx.close();
}
{
  // a header that cannot be read costs nothing and shows no report
  const w = world(); w.headerFails = true;
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  ok(w.used === 0 && (await page.$$('#report .da-rv-sec')).length === 0 && /could not be read just now/.test(await text(page, '#status')),
    '8m a header that cannot be read: no report, no free report used, and the page says the records could not be read', [w.used, await text(page, '#status')]);
  await ctx.close();
}
{
  // text is shown as text
  const w = world(); w.header = { brokerage: '<b>Acme</b> Realty', agent: '<img src=x onerror="window.__pwned=1">' };
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  const who = await page.evaluate(() => ({ text: (document.querySelector('#report .da-rv-who') || {}).textContent || '', imgs: document.querySelectorAll('#report .da-rv-who *').length, pwned: window.__pwned === 1 }));
  ok(who.text === '<b>Acme</b> Realty · <img src=x onerror="window.__pwned=1">' && who.imgs === 0 && !who.pwned, '8n a name and a brokerage with markup in them are printed as text, never run', who);
  await ctx.close();
}
{
  // who is offered the card: nobody without a trial, nobody signed out; and the box is emptied for the next person
  for (const [label, opts] of [['no trial', { trial: null }], ['an ended trial', { trial: 'revoked' }], ['an admin', { trial: null, admin: true }]]) {
    const { ctx, page } = await open({ w: world(opts), name: 'Pat Agent' });
    await settled(page);
    await page.waitForTimeout(300);
    ok(!(await profileShown(page)), '8o ' + label + ': the card is not offered', label);
    await ctx.close();
  }
  const { ctx, page } = await open({ w: world(), name: 'Pat Agent' });
  await waitCount(page, /reports used/);
  ok(await profileShown(page) && (await page.$eval('#agent-name', (e) => e.value)) === 'Pat Agent', '8p (control) a trial member with a name on file sees the card with it filled in');
  await page.evaluate(() => window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)));
  await page.waitForTimeout(200);
  ok(!(await profileShown(page)) && (await page.$eval('#agent-name', (e) => e.value)) === '', '8q signing out hides the card and empties the box');
  await ctx.close();
  const o2 = await open({ w: world(), name: 'Pat Agent' });
  await waitCount(o2.page, /reports used/);
  const swap = await o2.page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { hidden: document.getElementById('profile').hidden, value: document.getElementById('agent-name').value };
  });
  ok(swap.hidden && swap.value === '', '8r a different person signing in takes the card and the typed name away at once', swap);
  await o2.ctx.close();
}
{
  // a save still on its way when ANOTHER person signs in must not write its answer onto that person's page
  const { ctx, page } = await open({ w: world(), name: 'Pat Agent' });
  await waitCount(page, /reports used/);
  await page.evaluate(() => { window.__sb.updateHold = true; });
  await editBy(page);
  await page.fill('#agent-name', 'Pat Q. Agent');
  await page.click('#save-name');
  ok(/Saving/.test(await text(page, '#profile-status')) && (await page.$eval('#save-name', (e) => e.disabled)), '8t (control) while the answer is on its way the page says it is saving and the button waits');
  await page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
  });
  await page.waitForTimeout(400); // let the new person's own sign-in finish (it clears the card), so a late write could not be wiped by it
  await page.evaluate(() => window.__sb.releaseUpdate());
  await page.waitForTimeout(200);
  const late =await page.evaluate(() => ({ hidden: document.getElementById('profile').hidden, status: document.getElementById('profile-status').textContent,
    value: document.getElementById('agent-name').value, waiting: document.getElementById('save-name').disabled }));
  ok(late.hidden && late.status === '' && late.value === '' && !late.waiting,
    '8t2 a late answer for the first person writes nothing onto the next person\'s page (no "Saved", no name in the box) and the button is free again', late);
  await ctx.close();
}
{
  const w = world();
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await make(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(await profileShown(page) && wide <= 0, '8s on a 390 px screen the card is shown and the page does not scroll sideways', wide);
  await ctx.close();
}

// ---- 9. sharing a saved report with a client, and saving it as a PDF (build step 8) -------------------------------------------------------
// The real manage-shared-report handler (and the real link form) behind a fake ledger. What is proved here is the PAGE: when it offers sharing,
// that it shows the link once and keeps it nowhere, that it withdraws a link, and that what it sends carries nothing the client must not
// see. Who may share, for how long and whether a link works are the database's, proved by test/report_share_delivery_pg.
const LINK = /^https:\/\/jodytracks\.com\/shared-report\.html#share=[A-Za-z0-9_-]{43}$/;
const shareHidden = (page) => page.$eval('#share', (e) => e.hidden);
// The card's own "Make a client link" button is gone (founder, 2026-10-11): the report's Share with Client action is the one entry point. This makes a link the way an agent does,
// and closes the popup so the next step can reach the page. The old button always made a NEW link, so a link already on screen is cleared first (the action reuses it).
async function makeLink(page){
  await page.evaluate(() => { document.getElementById('share-new').hidden = true; });
  await page.click('#rail-actions [data-da-action="share"]');
  await page.waitForFunction(() => { const m = document.getElementById('share-pop-msg').textContent; return !document.getElementById('share-pop').hidden && m && !/Making/.test(m); }, null, { timeout: 8000 }).catch(() => {});
  await page.click('#share-pop-close').catch(() => {});
}
const openManage = (page) => page.evaluate(() => { document.getElementById('share').open = true; });
const shareList = (page) => page.$$eval('#share-list li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const waitShare = (page, re) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById('share-status').textContent + ' ' + document.getElementById('share-list').textContent), re.source, { timeout: 8000 }).catch(() => {});
{
  const w = world();
  const { ctx, page, errors, shareCalls, foreign } = await open({ w });
  await waitCount(page, /reports used/);
  ok(await shareHidden(page), '9a before any report, the share card is not shown');
  await make(page);
  await waitShare(page, /^$/);
  ok(await shareHidden(page) && (await drawn(page, '#rail-actions [data-da-action="share"]')), '9b a saved report with no client link shows only the Share with Client action: no management section is drawn');
  const first = shareCalls[0];
  ok(first && first.body.action === 'list' && /^c0000000-/.test(first.body.report_id) && Object.keys(first.body).sort().join() === 'action,report_id' && first.auth === 'Bearer user-token',
    '9c the page asked for the report\'s links with the signed-in person\'s own token, naming the saved report and nothing else', first);
  ok(await page.evaluate(() => { const t = document.getElementById('share-pop').textContent; return /6 months/.test(t) && /street address/.test(t) && /not your name, not your client label/.test(t); }),
    '9d the share popup says in plain words what the client sees and for how long');

  await makeLink(page);
  await page.waitForFunction(() => !document.getElementById('share-new').hidden, null, { timeout: 8000 }).catch(() => {});
  const link = await page.$eval('#share-link', (e) => e.value);
  ok(!(await shareHidden(page)) && /Manage client links/.test(await text(page, '#share > summary')) && !(await page.$eval('#share', (e) => e.open)), '9d2 once a link exists a quiet "Manage client links" appears, closed');
  await openManage(page);
  ok(LINK.test(link) && link === SR.shareLink(link.split('#share=')[1]), '9e the link is shown, in the one form the server makes (the page builds none of it)', link);
  const created = shareCalls.filter((c) => c.body.action === 'create');
  ok(created.length === 1 && Object.keys(created[0].body).sort().join() === 'action,report_id', '9f the create request names the report and nothing else: no address, no client label, no expiry, no token');
  ok(/displayed only once/.test(await text(page, '#share-note')) && /Anyone who has it can read this report/.test(await text(page, '#share-note')), '9g the page says the link is shown only once and that anyone who has it can read the report');
  await waitShare(page, /Working/);
  const rows = await shareList(page);
  ok(rows.length === 1 && /^Working · made / .test(rows[0]) && /works until April 3, 2027/.test(rows[0]) && /Withdraw$/.test(rows[0]), '9h the list shows the link as working, with when it was made and when it stops', rows);
  ok(!JSON.stringify(shareCalls).includes(link.split('#share=')[1]) && !(await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage, sessionStorage)))).includes(link.split('#share=')[1]),
    '9i the token goes to the server nowhere and into browser storage nowhere');

  // a second link, then withdraw the first
  await makeLink(page);
  await page.waitForFunction(() => document.querySelectorAll('#share-list li').length === 2, null, { timeout: 8000 }).catch(() => {});
  ok((await shareList(page)).length === 2 && (await page.$eval('#share-link', (e) => e.value)) !== link, '9j a second link is a different link, and both are listed');
  await page.click('#share-list li:last-child button');
  await waitShare(page, /Withdrawn/);
  const after = await shareList(page);
  ok(after.some((r) => /^Withdrawn · made /.test(r) && !/Withdraw$/.test(r)) && after.some((r) => /^Working/.test(r)), '9k a withdrawn link is listed as withdrawn with no button; the other still works', after);
  ok(w.shares.filter((r) => r.status === 'REVOKED').length === 1 && (await page.$eval('#share-new', (e) => e.hidden)), '9l the server revoked exactly that one, and the page no longer shows the link');

  // the report's own bar: Compare (build step 10), Share and Watch are live and go to their cards, Download PDF is live and prints
  const bar = await page.$$eval('.da-rv-act', (els) => els.map((e) => ({ t: e.textContent, live: e.classList.contains('da-rv-act--live'), act: e.getAttribute('data-da-action'), disabled: e.getAttribute('aria-disabled') })));
  // redesign 2026-10-10: the bar is set directly under the report's heading, Share with Client and Watch Property first (the page moves and renames the view's own buttons)
  ok(JSON.stringify(bar.map((b) => b.t)) === JSON.stringify(['Share with Client', 'Watch Property', 'Download PDF', 'Compare'])
     && bar[0].live && bar[0].act === 'share' && bar[0].disabled === null && bar[1].live && bar[1].act === 'watch' && bar[2].live && bar[2].act === 'pdf' && bar[3].live && bar[3].act === 'compare',
    '9m the report\'s own bar has Share with Client, Watch Property, Download PDF and Compare (build steps 8, 9, 10) all live, in that order', bar);
  await page.evaluate(() => { window.__prints = 0; window.print = function(){ window.__prints++; }; });
  await page.click('.da-rv-act[data-da-action="pdf"]');
  ok((await page.evaluate(() => window.__prints)) === 1 && !(await page.$('#share-pdf')) && (await page.$$('button')).length > 0
     && (await page.$$eval('button', (bs) => bs.filter((b) => /^Download PDF$/.test(b.textContent.trim())).length)) === 1,
    '9n there is exactly ONE visible Download PDF control (the report\'s own, in the rail) and it opens the browser\'s print window (no PDF is made on a server)');
  // the report's own Share button opens a popup that makes the private link and offers it right there (follow-up to build step 8, founder 2026-10-04)
  const createCount = () => shareCalls.filter((c) => c.body.action === 'create').length;
  const popState = () => page.evaluate(() => ({ open: !document.getElementById('share-pop').hidden, body: !document.getElementById('share-pop-body').hidden, link: document.getElementById('share-pop-link').value,
    focus: document.activeElement && document.activeElement.id, role: document.getElementById('share-pop').getAttribute('role'), modal: document.getElementById('share-pop').getAttribute('aria-modal'),
    msg: document.getElementById('share-pop-msg').textContent, msgErr: document.getElementById('share-pop-msg').classList.contains('err'), note: document.getElementById('share-pop-note').textContent,
    hrefs: [...document.querySelectorAll('#share-pop-grid a')].map((a) => a.getAttribute('href')), html: document.getElementById('share-pop').innerHTML, icons: [...document.querySelectorAll('#share-pop-grid .sopt')].map((b) => b.textContent.trim()),
    opener: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-da-action') }));
  const addrTyped = await page.$eval('#addr', (e) => e.value);
  const c0 = createCount();
  await page.click('.da-rv-act[data-da-action="share"]');
  await page.waitForFunction(() => !document.getElementById('share-pop-body').hidden, null, { timeout: 8000 }).catch(() => {});
  const pop = await popState();
  ok(pop.open && pop.body && LINK.test(pop.link) && pop.link === (await page.$eval('#share-link', (e) => e.value)) && pop.role === 'dialog' && pop.modal === 'true' && pop.focus === 'share-pop-copy' && createCount() === c0 + 1,
    '9o the report\'s Share button opens a popup that made ONE client link and shows it, with focus on Copy', { c0, now: createCount(), pop: { ...pop, html: undefined } });
  const lastCreate = shareCalls.filter((c) => c.body.action === 'create').pop();
  ok(Object.keys(lastCreate.body).sort().join() === 'action,report_id', '9o2 the popup\'s create request names the report and nothing else (no address, no label)');
  const siteTargets = await page.evaluate(() => window.HS.SHARE_TARGETS.map((t) => t.ic + t.t));
  ok(pop.icons.length === 14 && pop.icons.join('|') === siteTargets.join('|'), '9o3 the popup shows the site\'s own 14 Share icons, in the site\'s order', pop.icons);
  ok(pop.hrefs.length === 12 && pop.hrefs.every((h) => h.includes(encodeURIComponent(pop.link))) && !pop.hrefs.join(' ').includes(encodeURIComponent(addrTyped.split(',')[0])),
    '9o4 every icon link carries the same client link, and the message names no street address', pop.hrefs);
  ok(/Anyone who has it can read this report/.test(pop.note) && /displayed only once/.test(pop.note), '9o5 the popup says anyone with the link can read the report and that the link is shown once', pop.note);
  // copy
  await page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } }, configurable: true }); });
  await page.click('#share-pop-copy');
  await page.waitForFunction(() => document.getElementById('share-pop-copy').textContent === 'Copied', null, { timeout: 4000 }).catch(() => {});
  ok((await page.evaluate(() => window.__copied)) === pop.link && (await page.$eval('#share-pop-copy', (e) => e.textContent)) === 'Copied', '9o6 Copy link copies exactly the client link and says Copied');
  // keyboard: Tab stays inside the popup in both directions
  const inside = [];
  for (let i = 0; i < 14; i++) { await page.keyboard.press(i < 7 ? 'Tab' : 'Shift+Tab'); inside.push(await page.evaluate(() => document.getElementById('share-pop').contains(document.activeElement))); }
  ok(inside.every(Boolean), '9o7 Tab and Shift+Tab never leave the popup', inside);
  // Escape closes it and gives focus back to the Share button
  await page.keyboard.press('Escape');
  const afterEsc = await popState();
  ok(!afterEsc.open && afterEsc.opener === 'share', '9o8 Escape closes the popup and puts focus back on the report\'s Share button', { open: afterEsc.open, opener: afterEsc.opener });
  // pressing Share again re-opens the SAME link: no second link is made, and the card still holds the link
  await page.click('.da-rv-act[data-da-action="share"]');
  const again = await popState();
  ok(again.open && again.body && again.link === pop.link && createCount() === c0 + 1, '9o9 pressing Share again shows the same link and makes no second one', { c0, now: createCount() });
  // the grid's Copy link icon copies the client link too
  await page.evaluate(() => { window.__copied = null; });
  await page.click('#share-pop-grid [data-hs-copy]');
  await page.waitForFunction(() => window.__copied, null, { timeout: 4000 }).catch(() => {});
  ok(again.open && (await page.evaluate(() => window.__copied)) === pop.link, '9o10 the Copy link icon copies exactly the client link');
  // Close button and a click on the dimmed background both close it
  await page.click('#share-pop-close');
  const closed = await popState();
  await page.click('.da-rv-act[data-da-action="share"]');
  await page.mouse.click(4, 4);
  ok(!closed.open && !(await popState()).open, '9o12 the Close button and a click outside the box both close the popup');
  // print: the popup is never on the paper
  await page.click('.da-rv-act[data-da-action="share"]');
  await page.emulateMedia({ media: 'print' });
  const onPaper = await page.evaluate(() => document.getElementById('share-pop').getClientRects().length);
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');
  ok(onPaper === 0, '9o13 an open share popup takes no room in print', onPaper);
  // the old behaviour (scroll up to the card) is gone, but the card is still there to list and withdraw links
  ok(!(await shareHidden(page)) && (await shareList(page)).length >= 1, '9o14 the card above still lists the links, so one can still be withdrawn');

  // print: only the report goes on the paper
  await page.emulateMedia({ media: 'print' });
  const printed = await page.evaluate(() => {
    const shown = (sel) => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; }; // takes up room on the page (a child of a hidden card does not)
    return { report: shown('#report .da-rv'), head: shown('header.top'), share: shown('#share'), trial: shown('#trial'), status: shown('#status'), form: shown('#rf'),
      actions: shown('.da-rv-actions'), filters: shown('.da-rv-sec--filters'), saved: shown('#saved'), auth: shown('#auth-overlay') };
  });
  ok(printed.report && !printed.head && !printed.share && !printed.trial && !printed.status && !printed.form && !printed.actions && printed.filters && !printed.saved && !printed.auth,
    '9p in print only the report is shown, with its Type/Stage filters (they print so a PDF shows what was picked, founder 2026-11-01): no header, card, form, status or action buttons', printed);
  await page.emulateMedia({ media: 'screen' });
  ok(errors.length === 0 && foreign.length === 0, '9q no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // a report that was NOT saved ("No data ingested" uses nothing and is stored nowhere) cannot be shared, but can still be printed
  const w = world({ untraceable: true });
  const { ctx, page, shareCalls } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  ok(w.made.size === 0 && (await shareHidden(page)) && shareCalls.length === 0, '9r a report that was not saved gets no share card and makes no share request');
  const bar = await page.$$eval('.da-rv-act', (els) => els.map((e) => ({ live: e.classList.contains('da-rv-act--live'), act: e.getAttribute('data-da-action') })));
  ok(bar.length === 0 || (bar.every((b) => b.act !== 'share') && bar.filter((b) => b.live).every((b) => b.act === 'pdf')), '9s and its own bar offers no Share (Download PDF only, if the report has a bar at all)', bar);
  await ctx.close();
}
{
  // opening a saved report shows its card; another report, or another person, never inherits the link
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  await makeLink(page);
  await page.waitForFunction(() => !document.getElementById('share-new').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(LINK.test(await page.$eval('#share-link', (e) => e.value)), '9t (control) a link is on screen');
  await page.fill('#addr', OTHER);
  await page.click('#go');
  await page.waitForFunction(() => /Report ready|Making/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  ok((await page.$eval('#share-link', (e) => e.value)) === '' && (await page.$eval('#share-new', (e) => e.hidden)), '9u making the next report clears the previous report\'s link from the page');
  await page.click('#saved-list li:last-child .sv-open');
  await page.waitForFunction(() => /Saved report/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(!(await shareHidden(page)) && (await page.$eval('#share-link', (e) => e.value)) === '', '9v opening a saved report shows its card with no link on it (a link is never shown a second time)');
  await makeLink(page);
  await page.waitForFunction(() => !document.getElementById('share-new').hidden, null, { timeout: 8000 }).catch(() => {});
  await page.click('.da-rv-act[data-da-action="share"]');
  const openedBefore = await page.evaluate(() => !document.getElementById('share-pop').hidden && document.getElementById('share-pop-link').value !== '');
  await page.evaluate(() => { const o = window.__sb.session; window.__sb.session = null; window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)); void o; });
  await page.waitForTimeout(200);
  ok((await shareHidden(page)) && (await page.$eval('#share-link', (e) => e.value)) === '' && (await shareList(page)).length === 0, '9w signing out clears the card, the link and the list');
  ok(openedBefore && await page.evaluate(() => document.getElementById('share-pop').hidden && document.getElementById('share-pop-link').value === ''), '9w2 signing out with the share popup open closes it and leaves no link behind');
  await ctx.close();
}
{
  // the ways it can fail are said in plain words, and a failure never shows a link
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  w.shareFails = true;
  await makeLink(page);
  await page.waitForFunction(() => /could not be done/.test(document.getElementById('share-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/Try again in a minute/.test(await text(page, '#share-status')) && (await page.$eval('#share-new', (e) => e.hidden)),
    '9x an unreachable service says so in plain words and shows no link');
  // the same failure reached through the report's own Share button is said inside the popup, not left behind in a card out of sight
  await page.click('#share-pop-close').catch(() => {});
  await page.click('.da-rv-act[data-da-action="share"]');
  await page.waitForFunction(() => /could not be done/.test(document.getElementById('share-pop-msg').textContent), null, { timeout: 8000 }).catch(() => {});
  const failPop = await page.evaluate(() => ({ open: !document.getElementById('share-pop').hidden, body: !document.getElementById('share-pop-body').hidden, msg: document.getElementById('share-pop-msg').textContent, err: document.getElementById('share-pop-msg').classList.contains('err'), link: document.getElementById('share-pop-link').value }));
  ok(failPop.open && !failPop.body && failPop.err && /Try again in a minute/.test(failPop.msg) && failPop.link === '', '9x2 when the link cannot be made the popup says so in plain words and shows no link', failPop);
  await page.click('#share-pop-close');
  w.shareFails = false; w.shareLimit = true;
  await makeLink(page);
  await page.waitForFunction(() => /most client links/.test(document.getElementById('share-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/most client links it can have/.test(await text(page, '#share-status')) && (await page.$eval('#share-new', (e) => e.hidden)), '9y a report at the most links it can have says so');
  await ctx.close();
}
{
  const w = world();
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await make(page);
  await makeLink(page);
  await page.waitForFunction(() => !document.getElementById('share-new').hidden, null, { timeout: 8000 }).catch(() => {});
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(wide <= 0, '9z on a 390 px screen the share card, the link and the list do not scroll the page sideways', wide);
  // and the popup from the report's own Share button fits the phone: a sheet along the bottom, all inside the screen, every control easy to tap
  await page.click('.da-rv-act[data-da-action="share"]');
  await page.waitForFunction(() => !document.getElementById('share-pop-body').hidden, null, { timeout: 8000 }).catch(() => {});
  const ph = await page.evaluate(() => {
    const box = document.querySelector('#share-pop .box').getBoundingClientRect();
    const ctl = [...document.querySelectorAll('#share-pop button, #share-pop a.go, #share-pop a.sopt')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, h: Math.round(r.height), inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 }; });
    return { box: { l: Math.round(box.left), r: Math.round(box.right), t: Math.round(box.top), b: Math.round(box.bottom) }, vw: innerWidth, vh: innerHeight, ctl, side: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  ok(ph.box.l >= 0 && ph.box.r <= ph.vw + 0.5 && ph.box.t >= 0 && ph.box.b <= ph.vh + 0.5 && ph.box.b >= ph.vh - 2 && ph.side <= 0 && ph.ctl.length >= 5 && ph.ctl.every((c) => c.inside && c.h >= 40),
    '9z2 on a 390 px screen the share popup is a sheet along the bottom, inside the screen, with every control at least 40 px tall and no sideways scroll', ph);
  await ctx.close();
}

// ---- 10. watching the property of a saved report (build step 9) -------------------------------------------------------------------------
// The real manage-property-watch handler behind a fake ledger. What is proved here is the PAGE: when it offers the watch, that it starts and
// stops exactly one watch for the report on screen, that it says in plain words how the last check went, that the address and the client label
// never go to the Watch function, and that another report or another person never inherits a watch. Who may watch, how many a brokerage may
// have and when a check runs are the database's, proved by test/property_watch_pg.
const watchHidden = (page) => page.$eval('#watch', (e) => e.hidden);
// The Watch panel opens from the report's Watch Property action (founder, 2026-10-11); this presses a panel control the way an agent reaches it.
async function wclick(page, sel){
  await page.evaluate(() => { const w = document.getElementById('watch'); if (w.hidden || !w.open) document.querySelector('#rail-actions [data-da-action="watch"]').click(); });
  await page.click(sel);
}
const watchButtons = (page) => page.evaluate(() => ({ start: !document.getElementById('watch-start').hidden, stop: !document.getElementById('watch-stop').hidden }));
const waitWatch = (page, re) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById('watch-state').textContent + ' ' + document.getElementById('watch-status').textContent), re.source, { timeout: 8000 }).catch(() => {});
{
  const w = world();
  const { ctx, page, errors, watchCalls, foreign } = await open({ w });
  await waitCount(page, /reports used/);
  ok(await watchHidden(page), '10a before any report, the Watch card is not shown');
  await make(page);
  ok(await watchHidden(page) && (await drawn(page, '#rail-actions [data-da-action="watch"]')), '10b a saved report with no watch shows only the Watch Property action: the panel is not drawn until it is pressed');
  await waitWatch(page, /not watching/);
  const first = watchCalls[0];
  ok(first && first.body.action === 'list' && Object.keys(first.body).join() === 'action' && first.auth === 'Bearer user-token',
    '10c the page first asked for the person\'s own watches, with their own token, and sent nothing else', first);
  const sub = await text(page, '#watch .hint');
  ok(/once a day/.test(sub) && /address you signed in with/.test(sub) && /does not include the property's address/.test(sub),
    '10d the card says in plain words how often it checks, where the email goes, and that the email leaves the address out', sub);
  ok(JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: true, stop: false }) && /You are not watching this property/.test(await text(page, '#watch-state')),
    '10e not yet watching: "Watch this property" is offered, "Stop watching" is not, and the page says so');

  await wclick(page, '#watch-start');
  await waitWatch(page, /You are watching this property, since/);
  const started = watchCalls.filter((c) => c.body.action === 'start');
  ok(started.length === 1 && Object.keys(started[0].body).sort().join() === 'action,report_id' && /^c0000000-/.test(started[0].body.report_id) && started[0].auth === 'Bearer user-token',
    '10f the start request names the saved report and nothing else', started);
  const st = await text(page, '#watch-state');
  ok(/You are watching this property, since October 3, 2026\./.test(st) && /The first check runs within a few minutes\./.test(st) && /Next check: October 3, 2026\./.test(st),
    '10g after the start the card says since when, that the first check is soon and when the next one is', st);
  ok(JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: false, stop: true }) && w.watches.length === 1, '10h now "Stop watching" is offered and "Watch this property" is not; the server holds exactly one watch');
  ok(!JSON.stringify(watchCalls).includes('N Main St') && !(await text(page, '#watch')).includes('N Main St'), '10i neither the Watch requests nor the card carry the property\'s address');

  // every outcome, in plain words (the page reads the stored outcome; it decides none)
  const WORDS = { CHECKED: /Last checked October 3, 2026: nothing new\. Next check/, CHECKED_PARTIAL: /nothing new, but some official sources near the property could not be fully read/, NOTIFIED: /a change was found and emailed to you\./,
    READ_FAILED: /it could not be finished, so HomeSignal will try again\./, EMAIL_FAILED: /the email could not be sent, so HomeSignal will try again\./, NO_RECIPIENT: /your account has no email address to send it to\./ };
  let allWords = true; const seen = {};
  for (const [outcome, re] of Object.entries(WORDS)) {
    w.watches[0].last_run_at = '2026-10-03T15:00:00+00:00'; w.watches[0].last_outcome = outcome;
    await page.click('#saved-list .sv-open');
    await page.waitForFunction(() => /Saved report/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
    await waitWatch(page, /Last checked/);
    const t = await text(page, '#watch-state'); seen[outcome] = t;
    if (!re.test(t) || /The first check runs within a few minutes/.test(t)) allWords = false;
  }
  ok(allWords, '10j each of the six outcomes the database can record is told in its own plain words, and a watch that has been checked no longer says its first check is coming', seen);
  w.watches[0].last_run_at = null; w.watches[0].last_outcome = null;
  await page.click('#saved-list .sv-open');
  await waitWatch(page, /first check runs/);

  // the report's own bar: Watch is live and takes the person to the card
  await page.click('.da-rv-act[data-da-action="watch"]');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'watch-stop', '10k the report\'s own Watch button takes the person to the card (focus on "Stop watching" while it is on)');

  await wclick(page, '#watch-stop');
  await waitWatch(page, /no longer watching/);
  await waitWatch(page, /You are not watching this property/); // the card is redrawn from the server's list after the stop answer
  const stopped = watchCalls.filter((c) => c.body.action === 'stop');
  ok(stopped.length === 1 && Object.keys(stopped[0].body).sort().join() === 'action,watch_id' && /^e0000000-/.test(stopped[0].body.watch_id) && w.watches.length === 0,
    '10l the stop request names the watch and nothing else; the server holds none', stopped);
  ok(JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: true, stop: false }) && /You are not watching this property/.test(await text(page, '#watch-state')), '10m after the stop "Watch this property" is offered again and the card says it is off');
  await page.click('.da-rv-act[data-da-action="watch"]');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'watch-start', '10n and the report\'s Watch button now focuses "Watch this property"');

  // print: the card is left off the paper
  await page.emulateMedia({ media: 'print' });
  ok(await page.evaluate(() => { const e = document.getElementById('watch'); return e.getClientRects().length === 0; }), '10o in print the Watch card is not on the paper');
  await page.emulateMedia({ media: 'screen' });
  ok(errors.length === 0 && foreign.length === 0, '10p no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // a report that was not saved cannot be watched
  const w = world({ untraceable: true });
  const { ctx, page, watchCalls } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  ok(w.made.size === 0 && (await watchHidden(page)) && watchCalls.length === 0, '10q a report that was not saved gets no Watch card and makes no Watch request');
  const bar = await page.$$eval('.da-rv-act', (els) => els.map((e) => ({ live: e.classList.contains('da-rv-act--live'), act: e.getAttribute('data-da-action') })));
  ok(bar.every((b) => b.act !== 'watch'), '10r and its own bar offers no Watch', bar);
  await ctx.close();
}
{
  // the ways it can fail are said in plain words; a refusal never leaves the card in a state the server did not give
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  await waitWatch(page, /not watching/);
  w.watchFails = true;
  await wclick(page, '#watch-start');
  await waitWatch(page, /could not be done/);
  ok(/Try again in a minute/.test(await text(page, '#watch-status')) && JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: true, stop: false }) && !(await page.$eval('#watch-start', (e) => e.disabled)) && w.watches.length === 0,
    '10s an unreachable service says so in plain words, leaves the button free and starts nothing');
  w.watchFails = false; w.watchLimit = true;
  await wclick(page, '#watch-start');
  await waitWatch(page, /most properties/);
  ok(/most properties it can/.test(await text(page, '#watch-status')) && w.watches.length === 0, '10t a brokerage at its limit is told so, plainly');
  w.watchLimit = false; w.watchNotKept = true;
  await wclick(page, '#watch-start');
  await waitWatch(page, /no longer keeps/);
  ok(/no longer keeps this property.s address/.test(await text(page, '#watch-status')) && /Make a new report/.test(await text(page, '#watch-status')) && w.watches.length === 0, '10u a property whose address has been purged is told so, with what to do');
  w.watchNotKept = false;
  await wclick(page, '#watch-start');
  await waitWatch(page, /You are watching this property, since/);
  w.watchFails = true;
  await wclick(page, '#watch-stop');
  await waitWatch(page, /could not be done/);
  ok(w.watches.length === 1 && JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: false, stop: true }) && !(await page.$eval('#watch-stop', (e) => e.disabled)),
    '10v a stop that fails leaves the watch on, says so, and leaves the button free');
  await ctx.close();
}
{
  // a list that cannot be read: starting is still offered (it does nothing twice), and the failure is said
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  w.watchListFails = true;
  await make(page);
  await waitWatch(page, /could not be done/);
  ok(JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: true, stop: false }) && /Try again in a minute/.test(await text(page, '#watch-status')) && (await text(page, '#watch-state')) === '',
    '10w when the person\'s watches cannot be read the page says so, claims nothing about whether they are watching, and still offers to start');
  await ctx.close();
}
{
  // another report, and another person, never inherit a watch
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  await wclick(page, '#watch-start');
  await waitWatch(page, /You are watching this property, since/);
  await page.fill('#addr', OTHER);
  await page.click('#go');
  await page.waitForFunction(() => /Report ready|Making/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(() => {});
  await waitWatch(page, /not watching/);
  ok(JSON.stringify(await watchButtons(page)) === JSON.stringify({ start: true, stop: false }) && w.watches.length === 1, '10x a second report is not watched just because the first is: the card is about the report on screen');
  await page.evaluate(() => { window.__sb.session = null; window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)); });
  await page.waitForTimeout(200);
  ok((await watchHidden(page)) && (await text(page, '#watch-state')) === '' && (await text(page, '#watch-status')) === '', '10y signing out clears the card, its state and its message');
  await ctx.close();
}
{
  // a different person signing in on the same tab takes the card, its state and its message away at once
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page);
  await wclick(page, '#watch-start');
  await waitWatch(page, /You are watching this property, since/);
  const swap = await page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { hidden: document.getElementById('watch').hidden, state: document.getElementById('watch-state').textContent, status: document.getElementById('watch-status').textContent,
      stop: !document.getElementById('watch-stop').hidden };
  });
  ok(swap.hidden && swap.state === '' && swap.status === '' && !swap.stop, '10y2 a different person signing in takes the Watch card and the first person\'s watch away at once', swap);
  await ctx.close();
}
{
  // a late answer for the report the person has since left is ignored: it must not paint a watch onto the report now on screen
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  w.holdNextWatchList = true;
  await make(page);                                   // report 1; its list is held on the server's side
  w.watches.push({ watch_id: 'e0000000-0000-4000-8000-0000000000aa', report_id: 'c0000000-0000-4000-8000-000000000001', created_at: '2026-10-03T12:00:00+00:00', last_run_at: null, last_outcome: null, next_due_at: '2026-10-03T12:00:00+00:00' });
  await make(page, OTHER);                            // report 2 comes on screen and is read at once
  await waitWatch(page, /not watching/);
  w.releaseWatchList();                               // the first answer, about report 1, arrives now
  await page.waitForTimeout(500);
  const late = await page.evaluate(() => ({ state: document.getElementById('watch-state').textContent, start: !document.getElementById('watch-start').hidden, stop: !document.getElementById('watch-stop').hidden }));
  ok(/not watching/.test(late.state) && late.start && !late.stop, '10y3 a late answer about the first report does not paint its watch onto the second report', late);
  await ctx.close();
}
{
  const w = world();
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  await make(page);
  await wclick(page, '#watch-start');
  await waitWatch(page, /You are watching this property, since/);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(wide <= 0, '10z on a 390 px screen the Watch card does not scroll the page sideways', wide);
  await ctx.close();
}

// ---- 11. build step 10: comparing saved reports side by side ------------------------------------------------------------------------------
const compareHidden = (page) => page.$eval('#compare', (e) => e.hidden);
const compareBoxes = (page) => page.$$eval('#saved-list .sv-pick input', (els) => els.map((e) => ({ checked: e.checked, disabled: e.disabled })));
const waitBoxes = (page, n) => page.waitForFunction((k) => document.querySelectorAll('#saved-list .sv-pick input').length === k, n, { timeout: 8000 }).catch(() => {});
const waitCompared = (page) => page.waitForFunction(() => document.querySelector('#compare-result .da-cmp') !== null || /could not|cannot|Choose|not made over|Sign in/.test(document.getElementById('compare-status').textContent), null, { timeout: 8000 }).catch(() => {});
const tableOf = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#compare-result .da-cmp-table tbody tr')].filter((tr) => tr.querySelector('.da-cmp-rowh'));
  return {
    heads: [...document.querySelectorAll('#compare-result .da-cmp-table thead th')].slice(1).map((e) => e.textContent.trim()),
    legend: [...document.querySelectorAll('#compare-result .da-cmp-legend li')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    rows: rows.map((tr) => ({ label: tr.querySelector('.da-cmp-rowh').textContent.trim(), cells: [...tr.querySelectorAll('td .da-cmp-v')].map((e) => e.textContent.trim()) })),
  };
});
const rowCells = (t, label) => (t.rows.find((r) => r.label === label) || { cells: [] }).cells;
const A1 = '1 First Ave, Brigham City, UT 84302', A2 = '2 Second Ave, Brigham City, UT 84302', A3 = '3 Third Ave, Brigham City, UT 84302', A4 = '4 Fourth Ave, Brigham City, UT 84302', A5 = '5 Fifth Ave, Brigham City, UT 84302', A6 = '6 Sixth Ave, Brigham City, UT 84302';
const WNONE_REPORT = (await wire(NO_FAMILY(RICH))).report;   // the engine's report for an address where no record can be traced: no records, "No data ingested"
{
  // before there are two reports there is nothing to compare, and the card says so
  const w = world();
  const { ctx, page, saved, foreign, errors } = await open({ w });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => /Comparing needs at least 2/.test(document.getElementById('compare-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok((await compareHidden(page)) && /Comparing needs at least 2 saved reports/.test(await text(page, '#compare-status')) && (await page.$eval('#compare-go', (b) => b.disabled)),
    '11a with no saved report the card says comparing needs at least two, and the button is off (the card itself waits for Compare reports)', await text(page, '#compare-status'));
  await make(page, A1);
  await waitBoxes(page, 1);
  ok((await compareBoxes(page)).length === 1 && /needs at least 2/.test(await text(page, '#compare-status')) && (await page.$eval('#compare-go', (b) => b.disabled)), '11b with one saved report it still needs two');
  await ctx.close();
  const o = await open({ w: world(), signedIn: false });
  ok(await compareHidden(o.page), '11c signed out, the Compare card is not shown');
  await o.ctx.close();
}
{
  // three saved reports: the card lists them, two to five can be chosen, and comparing opens exactly the chosen ones
  const w = world();
  const { ctx, page, saved, reports, foreign, errors } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2); await make(page, A3);
  await waitBoxes(page, 3);
  const labels = await page.$$eval('#saved-list li .sv-open', (els) => els.map((e) => e.textContent.trim()));
  ok(labels.length === 3 && /^Report 3 · 3 Third Ave/.test(labels[0]) && /^Report 1 · 1 First Ave/.test(labels[2]), '11d the card lists the saved reports, newest first, each as "Report N · address · date"', labels);
  ok((await compareBoxes(page)).every((b) => !b.checked && !b.disabled) && (await page.$eval('#compare-go', (b) => b.disabled)) && /Choose 2 to 5 reports\./.test(await text(page, '#compare-count')), '11e nothing is ticked at first: the button is off and the count says to choose 2 to 5');
  await page.check('#saved-list li:nth-child(1) .sv-pick input');
  ok((await page.$eval('#compare-go', (b) => b.disabled)) && /1 report chosen\./.test(await text(page, '#compare-count')), '11f one chosen is not enough');
  await page.check('#saved-list li:nth-child(3) .sv-pick input');
  ok(!(await page.$eval('#compare-go', (b) => b.disabled)) && /2 reports chosen\./.test(await text(page, '#compare-count')), '11g two chosen turns the button on');
  const usedBefore = w.used, madeBefore = reports.length, listsBefore = saved.length;
  await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  const opens = saved.slice(listsBefore).filter((c) => c.body && c.body.action === 'open');
  ok(opens.length === 3 && opens.every((c) => c.auth === 'Bearer user-token' && Object.keys(c.body).sort().join() === 'action,report_id' && /^[0-9a-f-]{36}$/.test(c.body.report_id)), '11h comparing opens exactly the three chosen saved reports, each with the person\'s own token and nothing in the request but the action and the report id', opens.map((c) => c.body));
  ok(reports.length === madeBefore && w.used === usedBefore && /^3 of 10 reports used$/.test(await text(page, '#trial-count')), '11i it made no report and used no free report: the count is still 7', [reports.length, w.used, await text(page, '#trial-count')]);
  ok(/Compared 3 saved reports\. Opening them did not use a report\./.test(await text(page, '#compare-status')), '11j the card says it compared three and that opening them used no free report');
  const t = await tableOf(page);
  ok(t.heads.join() === 'Report 3,Report 2,Report 1', '11k the columns are in the saved list\'s order, newest first, not the order they were ticked', t.heads);
  ok(/20 N Main St|3 THIRD AVE/i.test(t.legend[0]) && /Report 3/.test(t.legend[0]) && t.legend.length === 3 && !t.heads.some((h) => /Ave/.test(h)), '11l the list says which address is which report, and the column headings are only "Report N"', t.legend);
  // the numbers equal what each report shows when it is opened on its own (same report rules, in the real page)
  const own = [];
  for (const num of [3, 2, 1]) {
    await page.click('#saved-list li:nth-child(' + (4 - num) + ') .sv-open');
    await page.waitForFunction((k) => new RegExp('Saved report ' + k).test(document.getElementById('saved-status').textContent), num, { timeout: 8000 }).catch(() => {});
    own.push(await page.evaluate(() => { const t = document.getElementById('report').textContent.replace(/\s+/g, ' '); const f = /As of [^:]*: ([^.]*)\./.exec(t); if (!f) return null; const g = (re) => { const x = re.exec(f[1]); return x ? x[1] : '0'; }; return [String(+g(/(\d+) with a permit issued/) + +g(/(\d+) under construction/)), g(/(\d+) approved\b/), g(/(\d+) proposed \/ under review/)]; })); // national-6 (2026-11-02): the briefing's stage words
  }
  ok(own.every((o2) => o2 && o2.join() === '0,2,3') && [0, 1, 2].every((i) => rowCells(t, 'Permit issued / Under construction')[i] === own[i][0] && rowCells(t, 'Approved')[i] === own[i][1] && rowCells(t, 'Proposed / Under review')[i] === own[i][2]),
    '11m each column\'s stage counts are exactly what that report prints for itself when opened on its own (0 / 2 / 3; the fourth saved Proposed record is Decided and is counted on its own row)', [own, rowCells(t, 'Approved')]);
  ok(foreign.length === 0 && errors.length === 0, '11n no page error, and nothing fetched but the page, its libraries, the sign-in stand-in and the functions', { foreign, errors });
  await ctx.close();
}
{
  // 11p. the SAME day in the saved list and in the comparison: a report made at 8 PM Mountain on Oct 4 is 02:00 UTC on Oct 5, and the
  // comparison used to say "Oct 5" while the list said "October 4"
  const w = world(); w.generatedAt = '2026-10-05T02:00:00+00:00';
  const { ctx, page } = await open({ w, tz: 'America/Denver' });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  const listed = await page.$$eval('#saved-list li .sv-open', (els) => els.map((e) => e.textContent.trim()));
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  const t2 = await tableOf(page);
  ok(listed.length === 2 && listed.every((x) => /October 4, 2026$/.test(x)) && t2.legend.length === 2 && t2.legend.every((x) => /Made Oct 4, 2026$/.test(x)),
    '11p2 a report made on the evening of Oct 4 (Mountain) is Oct 4 in BOTH the saved list and the comparison\'s "Made" line', [listed, t2.legend]);
  await ctx.close();
}
{
  // the limit: five may be chosen and no sixth; a changed choice clears the old comparison
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  for (const a of [A1, A2, A3, A4, A5, A6]) await make(page, a);
  await waitBoxes(page, 6);
  for (let i = 1; i <= 5; i++) await page.check('#saved-list li:nth-child(' + i + ') input');
  let boxes = await compareBoxes(page);
  ok(boxes.filter((b) => b.checked).length === 5 && boxes[5].disabled && !boxes[5].checked && !(await page.$eval('#compare-go', (b) => b.disabled)) && /5 reports chosen\./.test(await text(page, '#compare-count')),
    '11o with five chosen the sixth cannot be ticked, and five is enough to compare', boxes);
  await page.click('#compare-go');
  await waitCompared(page);
  let t = await tableOf(page);
  ok(t.heads.length === 5 && t.rows.length === 15 && t.rows.every((r) => r.cells.length === 5), '11p five reports compare: five columns and fifteen rows (the thirteen plus the Decided row, which shows when any report has a decided application, plus the Civic & public Type row)', [t.heads, t.rows.length]);
  await page.uncheck('#saved-list li:nth-child(1) .sv-pick input');
  ok((await page.$$('#compare-result .da-cmp')).length === 0 && (await text(page, '#compare-status')) === '' && !(await compareBoxes(page))[5].disabled, '11q changing the choice clears the comparison, so it never sits beside a different choice, and frees the sixth box');
  await ctx.close();
}
{
  // a column that cannot say what is nearby says so; it is never a zero
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  const keys = [...w.made.keys()];
  w.made.get(keys[0]).report = clone(WNONE_REPORT);                   // report 1 is stored as the engine saves a report with no data ingested
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  const t = await tableOf(page);
  // national-6 (2026-11-02): the stage row labels
  ok(['Records with a recent official event', 'Permit issued / Under construction', 'Approved', 'Proposed / Under review'].every((l) => rowCells(t, l)[1] === 'No data ingested' && rowCells(t, l)[0] !== 'No data ingested'),
    '11r the report with "No data ingested" says so in every count cell and is not a zero; the report beside it still has its numbers', t.rows.map((r) => r.label + '=' + r.cells.join('/')));
  const notes = await page.$eval('#compare-result', (e) => e.textContent.replace(/\s+/g, ' '));
  ok(/No data ingested\. Jody cannot yet confirm it receives official development records for this address/ /* national-6 (2026-11-02): Jody branding */.test(notes), '11s the engine\'s own words for it appear under the table');
  await ctx.close();
}
{
  // refusals: a report that cannot be found, and reports made over different distances. Nothing partial is drawn.
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2); await make(page, A3);
  await waitBoxes(page, 3);
  for (let i = 1; i <= 3; i++) await page.check('#saved-list li:nth-child(' + i + ') input');
  const keys = [...w.made.keys()];
  const gone = w.made.get(keys[1]);
  w.made.delete(keys[1]);                                              // report 2 is no longer there when the page asks for it
  await page.click('#compare-go');
  await waitCompared(page);
  ok(/could not be found/.test(await text(page, '#compare-status')) && (await page.$$('#compare-result .da-cmp')).length === 0, '11t if one of the chosen reports cannot be found the page says so in plain words and draws no partial comparison', await text(page, '#compare-status'));
  w.made.set(keys[1], gone);
  w.made.get(keys[2]).report = { ...clone(w.made.get(keys[2]).report), radius_mi: 1 };
  await page.click('#compare-go');
  await waitCompared(page);
  ok(/not made over the same distance/.test(await text(page, '#compare-status')) && (await page.$$('#compare-result .da-cmp')).length === 0, '11u reports made over different distances are refused in plain words and nothing is drawn', await text(page, '#compare-status'));
  ok(!(await page.$eval('#compare-go', (b) => b.disabled)), '11u2 and the button is free to try again');
  await ctx.close();
}
{
  // the report's own "Compare property" button adds the report on screen to the choice
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  const btn = await page.$$eval('.da-rv-act', (els) => els.map((e) => ({ act: e.getAttribute('data-da-action'), live: e.classList.contains('da-rv-act--live'), label: e.textContent.trim() })));
  ok(btn.some((b) => b.act === 'compare' && b.live && b.label === 'Compare'), '11v on a saved report the "Compare" button is live', btn);
  await page.click('.da-rv-act[data-da-action="compare"]');
  const boxes = await compareBoxes(page);
  ok(boxes.filter((b) => b.checked).length === 1 && boxes[0].checked && /1 report chosen\./.test(await text(page, '#compare-count')) && (await page.evaluate(() => document.activeElement && document.activeElement.closest('#saved-list') !== null)),
    '11w pressing it ticks the report on screen (the newest, report 2) and moves to the card; it compares nothing by itself', boxes);
  ok((await page.$$('#compare-result .da-cmp')).length === 0, '11w2 ... and no comparison is drawn until the person asks for one');
  await ctx.close();
}
{
  // another person, signing out, and a late answer: nothing of one person's reports is left for the next
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  ok((await page.$$('#compare-result .da-cmp')).length === 1, '11x a comparison is on screen');
  await page.evaluate(() => { window.__sb.session = null; window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)); });
  await page.waitForTimeout(200);
  const out = await page.evaluate(() => ({ hidden: document.getElementById('compare').hidden, list: document.querySelectorAll('#saved-list li').length, result: document.getElementById('compare-result').textContent.trim(), status: document.getElementById('compare-status').textContent, count: document.getElementById('compare-count').textContent, go: document.getElementById('compare-go').disabled }));
  ok(out.hidden && out.list === 0 && out.result === '' && out.status === '' && out.count === '' && out.go, '11y signing out hides the card and takes the list, the comparison and the messages away', out);
  await ctx.close();
}
{
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  const swap = await page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { hidden: document.getElementById('compare').hidden, list: document.querySelectorAll('#saved-list li').length, result: document.getElementById('compare-result').textContent.trim() };
  });
  ok(swap.hidden && swap.list === 0 && swap.result === '', '11z a different person signing in takes the first person\'s list and comparison away at once', swap);
  await ctx.close();
}
{
  // a late answer for a person who has since signed out is dropped: it must not paint a comparison for nobody
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  w.holdNextOpen = true;
  await page.click('#compare-go');
  await page.waitForFunction(() => /Opening 2 saved reports/.test(document.getElementById('compare-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await page.$eval('#compare-go', (b) => b.disabled), '11z2 while the reports are being opened the button is off, so a second press cannot start a second comparison');
  await page.evaluate(() => { window.__sb.session = null; window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)); });
  await page.waitForTimeout(150);
  w.releaseOpen();
  await page.waitForTimeout(500);
  const late = await page.evaluate(() => ({ hidden: document.getElementById('compare').hidden, result: document.getElementById('compare-result').innerHTML.trim(), status: document.getElementById('compare-status').textContent }));
  ok(late.hidden && late.result === '' && late.status === '', '11z3 an answer that arrives after sign-out paints nothing', late);
  await ctx.close();
}
{
  // a phone: five reports side by side never scroll the page sideways, and each cell says which report it is
  const w = world();
  const { ctx, page } = await open({ w, width: 390, height: 844 });
  await waitCount(page, /reports used/);
  for (const a of [A1, A2, A3, A4, A5]) await make(page, a);
  await waitBoxes(page, 5);
  for (let i = 1; i <= 5; i++) await page.check('#saved-list li:nth-child(' + i + ') input');
  await page.click('#compare-go');
  await waitCompared(page);
  const m = await page.evaluate(() => {
    const cell = document.querySelector('#compare-result .da-cmp-table tbody td .da-cmp-r');
    const th = document.querySelector('#compare-result .da-cmp-table thead');
    return { wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, tag: getComputedStyle(cell).display, head: getComputedStyle(th).position, tableDisplay: getComputedStyle(document.querySelector('#compare-result .da-cmp-table')).display };
  });
  ok(m.wide <= 0 && m.tag !== 'none' && m.head === 'absolute' && m.tableDisplay === 'block', '11z4 on a 390 px screen the comparison stacks (each cell starts with its report number) and the page does not scroll sideways', m);
  await ctx.close();
  const d = await open({ w: world() });
  await waitCount(d.page, /reports used/);
  await make(d.page, A1); await make(d.page, A2);
  await waitBoxes(d.page, 2);
  await d.page.check('#saved-list li:nth-child(1) .sv-pick input'); await d.page.check('#saved-list li:nth-child(2) .sv-pick input');
  await d.page.click('#compare-go');
  await waitCompared(d.page);
  const desk = await d.page.evaluate(() => ({ tag: getComputedStyle(document.querySelector('#compare-result .da-cmp-table tbody td .da-cmp-r')).display, tableDisplay: getComputedStyle(document.querySelector('#compare-result .da-cmp-table')).display, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  ok(desk.tag === 'none' && desk.tableDisplay === 'table' && desk.wide <= 0, '11z5 on a wide screen it is a real table with the report numbers in the column headings', desk);
  await d.ctx.close();
}

{
  // the report's own Compare button is live on a REOPENED saved report too, and not only on a report just made
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.click('#saved-list .sv-open');
  await page.waitForFunction(() => /Saved report/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const btn = await page.$$eval('.da-rv-act', (els) => els.map((e) => ({ act: e.getAttribute('data-da-action'), live: e.classList.contains('da-rv-act--live') })));
  ok(/Saved report/.test(await text(page, '#saved-status')) && btn.some((b) => b.act === 'compare' && b.live), '11z6 on a REOPENED saved report the "Compare property" button is live too', btn);
  await ctx.close();
}
{
  // a saved list that cannot be read empties the card's list and says so; it never leaves a stale list to compare
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.click('#compare-mode');
  ok(!(await compareHidden(page)), '11z7a with two saved reports the card is on screen once Compare reports is chosen');
  w.listFails = true;
  await make(page, A3);
  await page.waitForFunction(() => /could not be read/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  w.listFails = false;
  ok((await compareBoxes(page)).length === 0 && (await page.$eval('#compare-go', (b) => b.disabled)) && /saved reports could not be read just now/.test(await text(page, '#compare-status')),
    '11z7 when the saved list cannot be read the card holds no stale list to compare, the button is off, and it says so in plain words', [(await compareBoxes(page)).length, await text(page, '#compare-status')]);
  await ctx.close();
}
{
  // a report that comes back but is not a report the page can show is never compared (the same answer as one that cannot be found)
  const w = world();
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  const keys = [...w.made.keys()];
  w.made.get(keys[0]).report = { not: 'a report' };
  await page.click('#compare-go');
  await waitCompared(page);
  const said = await text(page, '#compare-status');
  ok(/could not be opened just now/.test(said) && (await page.$$('#compare-result .da-cmp')).length === 0, '11z8 a saved report that is not a report the page can show is refused in plain words and nothing is drawn', said);
  await ctx.close();
}

// ---- 12. build step 11: the Billing card, the plan and the $79/month checkout ---------------------------------------------------------------------
// The billing function and the report function are answered by their REAL handlers on a fake database whose plan is the world's: the page's own
// requests are validated by the real code. Nothing here pays anything: the provider's page is a stand-in that only records that the browser was sent.
const billingText = (page) => page.$eval('#billing', (e) => e.textContent.replace(/\s+/g, ' ').trim());
const billingShown = (page) => page.$eval('#billing', (e) => !e.hidden);
const waitBilling = (page, re) => page.waitForFunction((src) => { var b = document.getElementById('billing'); return !b.hidden && new RegExp(src).test(b.textContent); }, re.source, { timeout: 8000 }).catch(() => {});
const BKID = 'b0b0b0b0-1111-4222-8333-444444444444';
{
  // 12a-12d. an owner with no plan: the offer in the landing page's own words, one status call, and a checkout that goes to the provider only
  const w = world({ role: 'owner', used: 3 });
  const { ctx, page, errors, foreign, billingCalls, checkouts } = await open({ w });
  await waitBilling(page, /No active plan/);
  const t = await billingText(page);
  ok(await billingShown(page) && /Billing/.test(t) && /No active plan/.test(t) && /Professional plan: \$78 a month, billed monthly and renewing automatically until you cancel/.test(t) && !/free plan/i.test(t),
    '12a an owner with no plan sees the Billing card: no active plan, and the $78/month Professional line with recurring billing disclosed (founder 2026-11-14); no free plan is advertised', t);
  ok(billingCalls.length === 1 && billingCalls[0].body.action === 'status' && billingCalls[0].auth === 'Bearer user-token' && JSON.stringify(billingCalls[0].body) === '{"action":"status"}',
    '12b the plan is read with ONE status call carrying the person\'s own token and nothing else', billingCalls.map((c) => c.body));
  ok(await page.$eval('#subscribe', (e) => !e.hidden && /^Subscribe: \$78\/month$/.test(e.textContent.trim())), '12c the owner is offered "Subscribe: $78/month" (the one public purchase)');
  ok(await page.$eval('#trial-cta', (e) => !e.closest('#trial').hidden && !e.parentElement.hidden && e.textContent === 'Subscribe'), '12c3 the status tile itself carries "Subscribe" while free reports remain and checkout is available');
  ok(!(await page.content()).includes(BKID) && !(await page.evaluate(() => document.body.innerText)).includes(BKID), '12c2 the brokerage\'s id is nowhere on the page');
  ok(await page.$eval('#agree-pro-wrap', (e) => !e.hidden) && await page.$eval('#agree-pro', (e) => !e.checked) && (await page.$$eval('#agree-pro-wrap a', (as) => as.map((x) => x.getAttribute('href')).join())) === 'terms.html,refund-policy.html'
    && /Merchant of Record/.test(await text(page, '#agree-pro-wrap')), '12c4 the Terms agreement is shown UNTICKED beside Subscribe, linking the Terms and the Refund Policy and naming Paddle as Merchant of Record');
  await page.click('#subscribe');
  ok(billingCalls.length === 1 && /agree to the Terms of Service/.test(await text(page, '#billing-status')), '12c5 pressing Subscribe without ticking the agreement asks for NO checkout and says why', [billingCalls.length, await text(page, '#billing-status')]);
  await page.check('#agree-pro'); await page.click('#subscribe');
  await page.waitForFunction(() => (window.__paddleOpens || []).length > 0, null, { timeout: 8000 }).catch(() => {});
  ok(w.checkoutMade === 1 && checkouts.length === 1 && checkouts[0].items?.[0]?.priceId === PRO_PRICE && checkouts[0].customData?.plan === 'professional' && page.url().startsWith(base + PAGE),
    '12d pressing it asks for ONE checkout and opens Paddle\'s overlay on this page with the price and signed custom data the SERVER returned (nothing is charged and no plan changes by pressing it)', [w.checkoutMade, checkouts, page.url()]);
  ok(billingCalls.length === 2 && JSON.stringify(billingCalls[1].body) === '{"action":"checkout","plan":"professional","terms_version":"2026-11-27"}', '12d2 the checkout request carries the action and the plan only: no account id, no price and no address (the server knows whose it is, and the price comes from the database)', billingCalls.map((c) => c.body));
  ok(foreign.length === 0 && errors.length === 0, '12d3 nothing else was fetched (Paddle.js itself is the stand-in) and the page raised no error', [foreign, errors]);
  await ctx.close();
}
{
  // 12e-12h. an agent, a processor that is not set up, a refusal, and a lost answer
  let o = await open({ w: world({ role: 'agent' }) });
  await waitBilling(o.page, /No active plan/);
  ok(await o.page.$eval('#subscribe', (e) => e.hidden) && /Only your account's owner can subscribe\./.test(await billingText(o.page)), '12e an agent is told only the owner can subscribe and is offered no button');
  ok(o.billingCalls.length === 1, '12e2 and makes no checkout call');
  await o.page.evaluate(() => document.getElementById('subscribe').click()); // the hidden button pressed anyway, by a script
  await settled(o.page);
  ok(o.billingCalls.length === 1 && o.checkouts.length === 0, '12e3 and a checkout forced through the hidden button still asks for nothing: the page checks the role itself, not only the button');
  await o.ctx.close();

  o = await open({ w: world({ role: 'owner', configured: false }) });
  await waitBilling(o.page, /No active plan/);
  ok(await o.page.$eval('#subscribe', (e) => e.hidden) && await o.page.$eval('#trial-cta', (e) => e.parentElement.hidden) && /\$78 a month, billed monthly and renewing automatically/.test(await billingText(o.page)) && !/Subscribing is not open yet/.test(await billingText(o.page)) && (await text(o.page, '#trial-count')).length > 0,
    '12f with the processor not set up (free-only, founder 2026-10-15) there is NO Subscribe button anywhere, the card states the $78/month plan and its recurring billing, and the free trial still works');
  await o.page.evaluate(() => document.getElementById('subscribe').click()); // a script presses the hidden button anyway
  await settled(o.page);
  ok(o.checkouts.length === 0 && o.billingCalls.length === 1, '12f2 pressing the hidden button asks for nothing: no checkout is requested while the processor is not set up');
  await o.ctx.close();

  const w = world({ role: 'owner' });
  o = await open({ w });
  await waitBilling(o.page, /No active plan/);
  w.checkoutFails = true;
  await o.page.check('#agree-pro'); await o.page.click('#subscribe');
  await o.page.waitForFunction(() => /could not be opened/.test(document.getElementById('billing-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/The payment window could not be opened just now/.test(await text(o.page, '#billing-status')) && await o.page.$eval('#billing-status', (e) => e.className === 'err') && o.checkouts.length === 0,
    '12g a provider that cannot give a checkout is said in plain words, and no overlay is opened');
  ok(await o.page.$eval('#subscribe', (e) => !e.disabled && !e.hidden), '12g2 the button is usable again, so a retry is one press');
  await o.ctx.close();

  // the server's own answer is malformed (no price, no token, no signed data): the page refuses to open anything with it
  const w2 = world({ role: 'owner' });
  o = await open({ w: w2 });
  await waitBilling(o.page, /No active plan/);
  let forced = {};
  await o.page.route(BILLING_FN, async (route) => { const r = route.request(); const b = r.postData() ? JSON.parse(r.postData()) : {}; if (b.action === 'checkout') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'OK', session: forced }) }); return route.fallback(); });
  for (const bad of [{}, { priceId: 'pri_x' }, { clientToken: 'live_x', priceId: 7, customData: {} }, { clientToken: 'live_x', priceId: 'pri_x' }]) {
    forced = bad;
    await o.page.evaluate(() => { document.getElementById('billing-status').textContent = ''; });
    await o.page.check('#agree-pro'); await o.page.click('#subscribe');
    await o.page.waitForFunction(() => /could not be opened/.test(document.getElementById('billing-status').textContent), null, { timeout: 8000 }).catch(() => {});
    ok(o.checkouts.length === 0 && o.page.url().startsWith(base) && /could not be opened/.test(await text(o.page, '#billing-status')),
      '12h a checkout session that is not exactly what the server makes (token, price, signed custom data) is never opened: the page says the payment window could not be opened (' + JSON.stringify(bad) + ')');
  }
  await o.ctx.close();
  // Paddle.js itself cannot load (a blocker): said in plain words, nothing opens, and the single checkout slot is freed
  const w3 = world({ role: 'owner' }); w3.paddleBlocked = true;
  o = await open({ w: w3 });
  await waitBilling(o.page, /No active plan/);
  await o.page.check('#agree-pro'); await o.page.click('#subscribe');
  await o.page.waitForFunction(() => /could not be opened/.test(document.getElementById('billing-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(o.checkouts.length === 0 && /nothing is blocking/.test(await text(o.page, '#billing-status')) && o.billingCalls.some((c) => c.body.action === 'checkout_release'), '12h2 Paddle.js blocked: said in plain words, nothing opens and the checkout slot is released');
  await o.ctx.close();
}
{
  // 12i-12m. a paid brokerage: the month's reports, whose number the page shows and never works out
  const w = world({ role: 'owner', used: 10, plan: 'paid', paidUsed: 3 });
  const { ctx, page, reports, errors, foreign } = await open({ w });
  await waitCount(page, /of 100 reports used/);
  ok(/^3 of 100 reports used$/.test(await text(page, '#trial-count')) && /100 new reports each month/.test(await text(page, '#trial-sub')) && /this month ends November 4, 2026/.test(await text(page, '#trial-sub')),
    '12i a brokerage whose free reports are used and whose plan is paid is told how many of the month\'s reports are left and when the month ends', [await text(page, '#trial-count'), await text(page, '#trial-sub')]);
  const t = await billingText(page);
  ok(await page.$eval('#trial-cta', (e) => !e.parentElement.hidden && e.textContent === 'Manage plan'), '12j2 once subscribed the tile CTA is "Manage plan"');
  ok(/Paid plan: 3 of 100 reports used this month/.test(t) && /renews automatically each month until you cancel/.test(t) && /Remaining this month\s*97/.test(t) && await page.$eval('#subscribe', (e) => e.hidden), '12j the Billing card shows the plan, the month\'s figures, the renewal and no second checkout', t);
  ok(await page.$eval('#go', (e) => !e.disabled), '12k "Make report" is open: the free trial is complete but the plan is paid');
  await make(page);
  ok(reports.length === 1 && V4.test(reports[0].body.idempotency_key), '12k2 a report made on the paid plan carries a random key, like every member report', reports.map((r) => r.body));
  ok(w.paidUsed === 4 && w.used === 10 && /^4 of 100 reports used$/.test(await text(page, '#trial-count')) && /used 1 of your brokerage’s 100 reports this month/.test(await text(page, '#creditnote')),
    '12l the report used one of the MONTH\'s (4 used, 96 left), the 10 free ones are untouched, and the page says which it used', [w.paidUsed, w.used, await text(page, '#trial-count'), await text(page, '#creditnote')]);
  ok(/Paid plan: 4 of 100 reports used this month/.test(await billingText(page)), '12l2 the Billing card follows the report, from the database\'s own answer');
  // a retry of a finished paid report
  ok(foreign.length === 0 && errors.length === 0, '12m nothing else was fetched and the page raised no error', [foreign, errors]);
  await ctx.close();
}
{
  // 12n-12o. a paid month that is used up
  const w = world({ role: 'owner', used: 10, plan: 'paid', paidUsed: 100 });
  const { ctx, page, reports } = await open({ w });
  await waitCount(page, /100 of 100 reports used/);
  ok(/100 of 100 reports used/.test(await text(page, '#trial-count')) && await page.$eval('#trial-count', (e) => e.className === 'count out') && /November 4, 2026/.test(await text(page, '#trial-sub')),
    '12n a month whose 100 reports are used says so, and says when the next month starts');
  ok(await page.$eval('#go', (e) => e.disabled), '12n2 "Make report" is off');
  await page.fill('#addr', ADDRESS);
  await page.evaluate(() => document.getElementById('rf').requestSubmit());
  await page.waitForFunction(() => /used/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(reports.length === 0 && /All 100 of your brokerage's reports for this month are used/.test(await text(page, '#status')), '12o pressing it anyway sends NO report request and says why', reports.length);
  await ctx.close();
}
{
  // 12p-12s. a plan that is not paid never opens a used-up trial, and says what is wrong in plain words
  for (const [state, card, buy] of [['past_due', /Your subscription needs attention/, false], ['canceled', /Your subscription has ended/, true], ['unknown', /Your subscription status is not clear/, false],
    ['trialing', /Your subscription status is not clear/, false], ['test_only', /Test purchase only/, true]]) {
    const w = world({ role: 'owner', used: 10, plan: state });
    const { ctx, page, reports } = await open({ w });
    await waitBilling(page, card);
    ok(await page.$eval('#trial-cta', (e, [st, shown]) => (!e.parentElement.hidden) === shown && (!shown || e.textContent === (st === 'past_due' ? 'Manage plan' : 'Subscribe')), [state, state !== 'unknown' && state !== 'trialing']), '12p2 a ' + state + ' plan on a used-up trial: the tile carries "Manage plan" (past due), "Subscribe" where a new subscription is possible, and NOTHING while the status is unclear (free-only, founder 2026-10-15)');
    ok(card.test(await billingText(page)) && await page.$eval('#go', (e) => e.disabled) && (await page.$eval('#subscribe', (e) => !e.hidden)) === buy && /10 of 10 reports used/.test(await text(page, '#trial-count')) && reports.length === 0,
      '12p a ' + state + ' plan on a used-up trial: the card says so, "Make report" stays off, and the checkout is ' + (buy ? 'offered (a new subscription is what is needed)' : 'NOT offered (a second one would bill twice)'), [await billingText(page), buy]);
    await ctx.close();
  }
  const w = world({ role: 'owner', used: 10, plan: 'canceled' });
  const { ctx, page } = await open({ w });
  await waitBilling(page, /ended/);
  ok(await page.$eval('#subscribe', (e) => /^Subscribe again: \$78\/month$/.test(e.textContent.trim())), '12q a brokerage whose subscription ended is offered "Subscribe again"');
  await ctx.close();
}
{
  // 12t-12v. the plan cannot be read, Check again, and a different person
  const w = world({ role: 'owner', used: 3 });
  w.billingFails = true;
  const { ctx, page, billingCalls } = await open({ w });
  await waitBilling(page, /could not be read/);
  ok(/Your plan could not be read just now/.test(await billingText(page)) && await page.$eval('#subscribe', (e) => e.hidden), '12t a plan that cannot be read says so and offers no checkout (never "paid", never "free")');
  w.billingFails = false;
  await page.click('#billing-refresh');
  await waitBilling(page, /No active plan/);
  ok(/No active plan/.test(await billingText(page)) && await page.$eval('#subscribe', (e) => !e.hidden), '12u "Check again" asks again and the card follows', billingCalls.map((c) => c.body));
  // the provider has confirmed a payment: the page learns it only by asking
  w.plan = 'paid'; w.paidUsed = 0; w.used = 10;
  await page.click('#billing-refresh');
  await waitBilling(page, /Paid plan:/);
  ok(/Paid plan: 0 of 100 reports used this month/.test(await billingText(page)) && /^0 of 100 reports used$/.test(await text(page, '#trial-count')) && await page.$eval('#go', (e) => !e.disabled),
    '12u2 once the database says the plan is paid, "Check again" shows it, and "Make report" opens: the page changed nothing until it was told');
  // the plan can no longer be read: the card says so and forgets the plan it showed (never the old figures)
  w.billingFails = true;
  await page.click('#billing-refresh');
  await waitBilling(page, /could not be read/);
  ok(/Your plan could not be read just now/.test(await billingText(page)) && !/Paid plan: /.test(await page.$eval('#billing-plan', (e) => e.textContent)) && await page.$eval('#subscribe', (e) => e.hidden),
    '12u3 when the plan can no longer be read the card says so and forgets the plan it showed (never the old figures, never "paid")');
  w.billingFails = false;
  await page.click('#billing-refresh');
  await waitBilling(page, /Paid plan:/);
  await page.evaluate(() => window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)));
  await page.evaluate(() => { window.__sb.session = null; });
  await page.evaluate(() => window.__sb.listeners.forEach((cb) => cb('SIGNED_OUT', null)));
  await page.waitForFunction(() => document.getElementById('billing').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(await page.$eval('#billing', (e) => e.hidden) && (await billingText(page)).includes('Billing') && !/Paid plan|3 of 100|0 of 100/.test(await page.$eval('#billing-plan', (e) => e.textContent)),
    '12v signing out hides the Billing card and forgets the plan, so it is never left for the next person');
  await ctx.close();
}
{
  // 12v2. a different person signing in on the same tab: the first person's plan is gone in the same moment
  const w = world({ role: 'owner', used: 10, plan: 'paid', paidUsed: 3 });
  const { ctx, page } = await open({ w });
  await waitBilling(page, /Paid plan:/);
  const swap = await page.evaluate(() => {
    const other = { access_token: 'other-token', user: { id: 'b2222222-2222-4222-8222-222222222222', email: 'someone@example.test' } };
    window.__sb.session = other; window.__sb.listeners.forEach((cb) => cb('SIGNED_IN', other));
    return { hidden: document.getElementById('billing').hidden, plan: document.getElementById('billing-plan').textContent, sub: document.getElementById('billing-sub').textContent, buy: document.getElementById('subscribe').hidden };
  });
  ok(swap.hidden && swap.plan === '' && swap.sub === '' && swap.buy, '12v2 a different person signing in takes the first person\'s plan away at once, so it is never left for the next person', swap);
  await ctx.close();
}
{
  // 12w. not a member: no billing card at all
  for (const [what, w] of [['an account with no trial', world({ trial: null })], ['an admin', world({ admin: true })], ['a revoked trial', world({ trial: 'revoked' })]]) {
    const { ctx, page, billingCalls } = await open({ w });
    await settled(page);
    ok(!(await billingShown(page)) && billingCalls.length === 0, '12w ' + what + ' has no Billing card and makes no billing call', [billingCalls.length]);
    await ctx.close();
  }
  // a phone
  const { ctx, page } = await open({ w: world({ role: 'owner', used: 3 }), width: 390, height: 844 });
  await waitBilling(page, /No active plan/);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '12x at 390 px wide the page with the Billing card does not scroll sideways');
  await ctx.close();
}

// ---- 13. founder, 2026-10-06: the landing page's "Join for $79/month" link lands on #billing -----------------------------------------------------
// The landing page links development-activity-reports.html#billing. On arrival a signed-out visitor is asked to sign in, a signed-in member is
// scrolled to the plan card, and a signed-in person with no brokerage is told who can subscribe. NOTHING here starts a checkout: that is the
// owner's own click on Subscribe, and the signed checkout is made by manage-billing.
{
  // 13a. signed out, arriving on #billing: the sign-in opens by itself, once, and nothing is asked of the billing function
  const { ctx, page, billingCalls, checkouts, errors } = await open({ w: world({ role: 'owner', used: 3 }), signedIn: false, hash: '#billing' });
  await page.waitForFunction(() => document.getElementById('auth-overlay').style.display === 'flex', null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('auth-overlay').style.display === 'flex'), '13a a signed-out visitor arriving on #billing is asked to sign in');
  ok(/To subscribe, sign in with your brokerage owner's email\./.test(await page.$eval('#trial-sub', (e) => e.textContent)), '13a2 and told whose email to use', await page.$eval('#trial-sub', (e) => e.textContent));
  ok(billingCalls.length === 0 && checkouts.length === 0, '13a3 nothing was asked of the billing function and no checkout was made while signed out', billingCalls.map((c) => c.body));
  // 13b. signing in from that prompt brings the person to the plan card, with the Subscribe button available but NOT pressed
  await page.fill('#auth-email', 'agent@example.test'); await page.click('#auth-submit');
  await page.waitForSelector('#auth-code', { state: 'visible', timeout: 8000 });
  await page.fill('#auth-code', '123456'); await page.click('#auth-submit');
  await waitBilling(page, /No active plan/);
  await page.waitForTimeout(500); // long enough for a page that wrongly pressed Subscribe to have been sent to the provider
  const stayed = page.url().startsWith(base + PAGE);
  ok(stayed && checkouts.length === 0 && billingCalls.every((c) => c.body.action === 'status'),
    '13b3 the page stayed put and only status reads were made: pressing Subscribe is the owner\'s own click, never the page\'s', { url: page.url(), checkouts, calls: billingCalls.map((c) => c.body) });
  if (stayed) {
    ok(await billingShown(page) && await page.$eval('#subscribe', (e) => !e.hidden && !e.disabled), '13b after signing in the owner is shown the Billing card with Subscribe available');
    ok(await page.evaluate(() => { const r = document.getElementById('billing').getBoundingClientRect(); return scrollY > 0 && r.top > -2 && r.top < innerHeight / 2; }), '13b2 and the page scrolled so the card is at the top of the screen', await page.evaluate(() => ({ top: document.getElementById('billing').getBoundingClientRect().top, sy: scrollY, h: innerHeight })));
    ok(errors.length === 0, '13b4 no page error', errors);
  }
  await ctx.close();
}
{
  // 13c. control: the same signed-out visit WITHOUT #billing does not open the sign-in by itself
  const { ctx, page } = await open({ w: world({ role: 'owner' }), signedIn: false });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.getElementById('auth-overlay').style.display !== 'flex'), '13c control: without #billing the page does not open the sign-in by itself');
  await ctx.close();
}
{
  // 13d. signed in, with no account at all: no plan card, a plain way to make an individual account, and a way to ask HomeSignal for a brokerage quote
  const { ctx, page, billingCalls, checkouts } = await open({ w: world({ trial: null }), hash: '#billing' });
  await page.waitForFunction(() => /does not have an account yet/.test(document.getElementById('trial-sub').textContent), null, { timeout: 8000 }).catch(() => {});
  const sub = await page.$eval('#trial-sub', (e) => e.textContent);
  ok(/This email does not have an account yet\./.test(sub) && /Create your individual account below/.test(sub), '13d a person with no account is told so and pointed at the signup card', sub);
  ok(await page.$eval('#trial-sub a', (a) => a.getAttribute('href') === 'contact.html' && a.textContent === 'Request a custom quote'), '13d2 with a link to the existing contact page for a brokerage, team or enterprise quote');
  ok(!(await billingShown(page)) && billingCalls.length === 0 && checkouts.length === 0, '13d3 no Billing card, no billing call and no checkout for them', billingCalls.map((c) => c.body));
  ok(await page.$eval('#signup', (e) => !e.hidden), '13d4 and the individual signup card is showing');
  await ctx.close();
}
{
  // 14. THE INDIVIDUAL SIGNUP (Order L2): name in, account out, ten free reports, no admin and no invite
  const w = world({ trial: null });
  const { ctx, page } = await open({ w });
  await page.waitForFunction(() => !document.getElementById('signup').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(await page.$eval('#signup', (e) => !e.hidden) && /not linked to an account yet/.test(await text(page, '#trial-count')), '14a signed in with no account: the signup card shows');
  ok(/Create your account to subscribe to Professional \(\$78\/month, 100 reports a month\)/.test(await text(page, '#signup')) && !/free Development Activity reports|Paid plans are coming/.test(await text(page, '#signup')) && await page.$eval('#signup-quote', (a) => a.getAttribute('href') === 'contact.html'),
    '14b it states the paid offer (Professional, $78/month, 100 reports a month; no free plan is advertised) and links brokerages to the contact page');
  await page.click('#signup-go');
  ok(w.signedUp.length === 0 && /Type your name/.test(await text(page, '#signup-status')), '14c an empty name is stopped on the page: nothing is sent');
  await page.fill('#signup-name', '  Ann   Agent ');
  await page.click('#signup-go');
  await page.waitForFunction(() => document.getElementById('signup').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(w.signedUp.length === 1 && w.signedUp[0] === 'Ann Agent', '14d one signup call carrying the cleaned name', w.signedUp);
  ok(/^0 of 10 reports used$/.test(await text(page, '#trial-count')) && /Your account is ready\./.test(await text(page, '#trial-sub')) && !/brokerage/i.test(await text(page, '#trial-sub')),
    '14e the card goes away and the panel reads ten free reports, in words for one person (no brokerage)', await text(page, '#trial-sub'));
  ok(await page.$eval('#team', (e) => e.hidden), '14f an individual account is never offered the team / invite card');
  await ctx.close();
}
for (const [label, opts, expect] of [['refused', { trial: null, signup: 'refuse' }, /could not create your account/], ['already a member', { trial: null, signup: 'member' }, /already belongs to a brokerage/], ['down', { trial: null, signup: 'down' }, /could not be created just now/]]) {
  const w = world(opts);
  const { ctx, page } = await open({ w });
  await page.waitForFunction(() => !document.getElementById('signup').hidden, null, { timeout: 8000 }).catch(() => {});
  await page.fill('#signup-name', 'Ann Agent'); await page.click('#signup-go');
  await page.waitForFunction(() => document.getElementById('signup-status').textContent !== 'Creating your account…' && document.getElementById('signup-status').textContent !== '', null, { timeout: 8000 }).catch(() => {});
  ok(expect.test(await text(page, '#signup-status')) && await page.$eval('#signup', (e) => !e.hidden) && await page.$eval('#signup-go', (b) => !b.disabled), '14g ' + label + ': the reason is shown in words, the card stays, the button works again', await text(page, '#signup-status'));
  await ctx.close();
}
{
  const { ctx, page } = await open({ w: world({ trial: 'active', role: 'owner' }) });
  await page.waitForFunction(() => /reports used/.test(document.getElementById('trial-count').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await page.$eval('#signup', (e) => e.hidden), '14h a person who already has an account never sees the signup card');
  await ctx.close();
}
{
  const { ctx, page } = await open({ w: world({ trial: null }), signedIn: false });
  ok(await page.$eval('#signup', (e) => e.hidden), '14i signed out: no signup card (they sign in first, and the card appears if they have no account)');
  await ctx.close();
}
{
  // 13e. an AGENT (not the owner) arriving on #billing sees the card and is told only the owner can subscribe: no Subscribe button
  const { ctx, page, checkouts } = await open({ w: world({ role: 'agent', used: 3 }), hash: '#billing' });
  await waitBilling(page, /No active plan/);
  ok(await billingShown(page) && /Only your account's owner can subscribe\./.test(await billingText(page)) && await page.$eval('#subscribe', (e) => e.hidden) && checkouts.length === 0,
    '13e an agent on #billing sees the card, is told only the owner can subscribe, and has no Subscribe button');
  await ctx.close();
}

// ---- 15. audit item D (2026-10-08): the owner's team - remove an agent, withdraw an invite -------------------------------------------------------------
{
  const w = world({ role: 'owner' });
  const { ctx, page, trials, errors, foreign } = await open({ w });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => document.querySelectorAll('#team-list li').length > 0, null, { timeout: 8000 }).catch(() => {});
  const rows = await page.$$eval('#team-list li', (ls) => ls.map((l) => ({ text: l.querySelector('.who').textContent, btn: l.querySelector('button').textContent })));
  ok(rows.length === 3 && /^Agent a\*\*\*@example\.test · joined October 3, 2026$/.test(rows[0].text) && rows[0].btn === 'Remove' && /^Agent j\*\*\*@brokerage\.test/.test(rows[1].text)
     && /^Invite link made October 4, 2026 · works until October 18, 2026 · not used yet$/.test(rows[2].text) && rows[2].btn === 'Withdraw',
    '15a an owner sees their team: each agent as a masked label with the day they joined, and each open invite link, with Remove / Withdraw', rows);
  const asked = trials.filter((t) => t.body && t.body.action === 'team');
  ok(asked.length === 1 && JSON.stringify(asked[0].body) === '{"action":"team"}' && asked[0].auth === 'Bearer user-token', '15b the list is ONE request to the trial function with the person\'s own token and nothing but the action', asked.map((t) => t.body));
  ok(!(await page.$eval('#team-list', (e) => e.textContent)).includes('agent@example.test') && !/hse1_/.test(await page.$eval('#team-list', (e) => e.textContent)), '15c no email address and no invite token is on the page');
  // removal takes two presses
  await page.click('#team-list li:nth-child(1) button');
  ok(w.teamRemoved.length === 0 && /Press again to remove/.test(await page.$eval('#team-list li:nth-child(1) button', (e) => e.textContent)), '15d the first press removes nobody: the button asks to be pressed again');
  await page.click('#team-list li:nth-child(2) button');
  ok(w.teamRemoved.length === 0 && /Press again to remove/.test(await page.$eval('#team-list li:nth-child(2) button', (e) => e.textContent)) && (await page.$eval('#team-list li:nth-child(1) button', (e) => e.textContent)) === 'Remove',
    '15e arming a second agent disarms the first (only one button is ever ready)');
  await page.click('#team-list li:nth-child(1) button'); // arms the first agent again (the second was armed), then the second press removes
  await page.click('#team-list li:nth-child(1) button');
  await page.waitForFunction(() => /Agent removed/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const rm = trials.filter((t) => t.body && t.body.action === 'remove_member');
  ok(rm.length === 1 && JSON.stringify(rm[0].body) === JSON.stringify({ action: 'remove_member', member: TEAM_M1 }) && w.teamRemoved.join() === TEAM_M1 && /no longer have access/.test(await text(page, '#team-status')),
    '15f the second press removes that agent with ONE request naming the member handle (never the actor), and says so', rm.map((t) => t.body));
  await page.waitForFunction(() => document.querySelectorAll('#team-list li').length === 2, null, { timeout: 8000 }).catch(() => {});
  const after = await page.$$eval('#team-list li .who', (ls) => ls.map((l) => l.textContent));
  ok(after.length === 2 && !after.some((t) => /a\*\*\*@example/.test(t)), '15g the list is read again from the server and the removed agent is gone', after);
  // withdraw an invite: one press
  await page.click('#team-list li:nth-child(2) button');
  await page.waitForFunction(() => /Invite link withdrawn/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const wd = trials.filter((t) => t.body && t.body.action === 'withdraw_invite');
  ok(wd.length === 1 && JSON.stringify(wd[0].body) === JSON.stringify({ action: 'withdraw_invite', invite: TEAM_I1 }) && w.teamWithdrawn.join() === TEAM_I1, '15h withdrawing an invite is one press and one request naming the invite handle', wd.map((t) => t.body));
  await page.waitForFunction(() => document.querySelectorAll('#team-list li').length === 1, null, { timeout: 8000 }).catch(() => {});
  ok((await page.$$eval('#team-list li', (ls) => ls.length)) === 1 && errors.length === 0 && foreign.length === 0, '15i and the list shows what is left; no page error, nothing foreign fetched', { errors, foreign });
  await ctx.close();
}
{
  // a new invite appears in the list; the list is empty-state honest; a refusal and an outage are plain words
  const w = world({ role: 'owner' }); w.team = { members: [], invites: [] };
  const { ctx, page } = await open({ w });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => !document.getElementById('team-empty').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(await page.$eval('#team-empty', (e) => !e.hidden && /No agents have joined yet/.test(e.textContent)) && (await page.$$eval('#team-list li', (ls) => ls.length)) === 0, '15j with nobody on the team the page says so, in plain words');
  w.team.invites.push({ ref: TEAM_I1, created_at: '2026-10-08T12:00:00+00:00', expires_at: '2026-10-22T12:00:00+00:00' });
  await page.click('#mint');
  await page.waitForFunction(() => document.querySelectorAll('#team-list li').length === 1, null, { timeout: 8000 }).catch(() => {});
  ok((await page.$$eval('#team-list li', (ls) => ls.length)) === 1 && await page.$eval('#team-empty', (e) => e.hidden), '15k after a new link is made the list is read again and shows it');
  w.teamRefuse = true;
  await page.click('#team-list li:nth-child(1) button');
  await page.waitForFunction(() => /could not be changed/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/That could not be changed: it is not part of your team, or only an owner can do it\./.test(await text(page, '#team-status')) && await page.$eval('#team-status', (e) => e.className === 'err'), '15l a refusal by the database is said in plain words, as an error');
  await ctx.close();
}
{
  const w = world({ role: 'owner' }); w.teamFails = true;
  const { ctx, page, errors } = await open({ w });
  await waitCount(page, /reports used/);
  await page.waitForFunction(() => /could not be read/.test(document.getElementById('team-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/The team could not be read just now/.test(await text(page, '#team-status')) && (await page.$$eval('#team-list li', (ls) => ls.length)) === 0 && errors.filter((e) => !/502/.test(e)).length === 0,
    '15m a team that cannot be read says so and shows no list (never an empty team passed off as the real one)', [errors, await text(page, '#team-status'), await page.$$eval('#team-list li', (ls) => ls.length)]);
  await ctx.close();
}
for (const [label, w] of [['an agent', world({ role: 'agent' })], ['a person with no trial', world({ trial: null, role: 'owner' })]]) {
  const { ctx, page, trials } = await open({ w });
  await page.waitForTimeout(500);
  ok(!(await teamShown(page)) && trials.filter((t) => t.body && t.body.action === 'team').length === 0, '15n ' + label + ' never sees the team and the page never asks for it');
  await ctx.close();
}

{
  // audit item D, one open checkout at a time: a press while a payment page was opened in the last ten minutes is told so in plain words; no second checkout is made
  const w = world({ role: 'owner', used: 3 });
  const { ctx, page, checkouts, errors } = await open({ w });
  await waitBilling(page, /No active plan/);
  w.checkoutBusy = true;
  await page.check('#agree-pro'); await page.click('#subscribe');
  await page.waitForFunction(() => /just opened/.test(document.getElementById('billing-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/A payment window was just opened for your account\. Use that one, or wait a few minutes and try again\./.test(await text(page, '#billing-status')) && checkouts.length === 0 && w.checkoutMade === 0 && page.url().startsWith(base + PAGE),
    '15o a checkout opened a moment ago: the owner is told to use that tab or wait, the browser stays put, and no second checkout is made');
  w.checkoutBusy = false;
  await page.check('#agree-pro'); await page.click('#subscribe');
  await page.waitForFunction(() => (window.__paddleOpens || []).length > 0, null, { timeout: 8000 }).catch(() => {});
  ok(w.checkoutMade === 1 && checkouts.length === 1 && checkouts[0].items?.[0]?.priceId === PRO_PRICE, '15p once the slot is free a press makes ONE checkout and opens the overlay', [w.checkoutMade, checkouts]);
  ok(errors.filter((e) => !/409/.test(e)).length === 0, '15q no page error', errors);
  await ctx.close();
}

// ---- 14. audit fix 8 (2026-10-07): the sign-in dialog is operable from the keyboard ---------------------------------------------------------------
{
  const { ctx, page } = await open({ w: world({ trial: null }), signedIn: false });
  const overlay = () => page.$eval('#auth-overlay', (e) => getComputedStyle(e).display);
  await page.click('#signin');
  ok((await overlay()) === 'flex', '14a the sign-in dialog opens');
  await page.keyboard.press('Escape');
  ok((await overlay()) === 'none', '14b Escape closes it');
  await page.click('#signin');
  await page.fill('#auth-email', 'agent@example.test');
  await page.click('#auth-submit');
  await page.waitForSelector('#auth-code', { state: 'visible' });
  ok((await page.$eval('#auth-back-link', (e) => e.tagName)) === 'BUTTON', '14c "Use a different email" is a real button');
  let outside = 0;
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => document.getElementById('auth-overlay').contains(document.activeElement)))) outside++; }
  ok(outside === 0, '14d Tab stays inside the dialog while it is open', outside);
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Shift+Tab'); if (!(await page.evaluate(() => document.getElementById('auth-overlay').contains(document.activeElement)))) outside++; }
  ok(outside === 0, '14e so does Shift+Tab', outside);
  // put the focus on the link and PROVE it is there before pressing the key (a slow runner can drop the focus after the Tab loops above). A keypress a loaded runner
  // drops is tried again, from a proven focus, up to four times: what is asserted is that Enter on the focused link goes back to the email step.
  const atEmail = () => page.evaluate(() => getComputedStyle(document.getElementById('auth-email')).display === 'block' && getComputedStyle(document.getElementById('auth-code')).display === 'none');
  let back = false;
  for (let attempt = 0; attempt < 4 && !back; attempt++) {
    for (let i = 0; i < 5; i++) {
      await page.focus('#auth-back-link');
      if (await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'auth-back-link', null, { timeout: 1000 }).then(() => true).catch(() => false)) break;
    }
    await page.keyboard.press('Enter');
    back = await page.waitForFunction(() => getComputedStyle(document.getElementById('auth-email')).display === 'block' && getComputedStyle(document.getElementById('auth-code')).display === 'none', null, { timeout: 3000 }).then(() => true).catch(() => false);
  }
  ok(back && await atEmail(), '14f pressing it from the keyboard goes back to the email step',
    await page.evaluate(() => ({ active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), email: getComputedStyle(document.getElementById('auth-email')).display, code: getComputedStyle(document.getElementById('auth-code')).display, overlay: getComputedStyle(document.getElementById('auth-overlay')).display })));
  await page.keyboard.press('Escape');
  ok((await overlay()) === 'none', '14g Escape closes it from the email step too');
  await ctx.close();
}
// ---- 15. the site bar: logo, Explore, My Places, Enterprise -------------------------------------
// This page is a standalone document on purpose (no shell), so it carries a page-local bar in the shell's look (2026-10-11). The links are plain same-site links with no
// state; they must show whether or not anyone is signed in, ask nothing of any function, and sit in the headers the print rule removes.
const NAV_SEL = 'header.sitebar a';
const navLinks = (page) => page.evaluate((sel) => {
  const box = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { shown: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0, h: Math.round(r.height) }; };
  const links = [...document.querySelectorAll(sel)];
  return {
    labels: ['header.sitebar .sb-nav'].map((q) => (document.querySelector(q) || { getAttribute: () => null }).getAttribute('aria-label')),
    extra: document.querySelectorAll('header.top .entnav, header.top .brand').length,
    links: links.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href'), current: a.getAttribute('aria-current') === 'page', ...box(a) })),
    who: !!document.querySelector('header.sitebar #who'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}, NAV_SEL);
const WANT_LINKS = ['HomeSignal=index.html', 'Explore=index.html', 'My Places=properties.html', 'Enterprise=development-activity.html'];
for (const [who, signedIn] of [['signed out', false], ['signed in', true]]) {
  const { ctx, page, errors, reports, trials, billingCalls } = await open({ signedIn });
  const n = await navLinks(page);
  ok(n && n.labels[0] === 'HomeSignal site' && n.extra === 0, `15a ${who}: the page has the site navigation and no second Enterprise row or repeated HomeSignal label under it`, n);
  ok(n && JSON.stringify(n.links.map((l) => l.text + '=' + l.href)) === JSON.stringify(WANT_LINKS),
    `15b ${who}: it holds the logo, Explore, My Places and Enterprise, as plain same-site links`, n && n.links);
  ok(n && n.links.every((l) => l.shown && l.h >= 44), `15c ${who}: every one is drawn, and tall enough to tap (44px)`, n && n.links);
  ok(n && n.links.filter((l) => l.current).map((l) => l.text).join() === 'Enterprise', `15c2 ${who}: Enterprise is marked as the current section, and nothing else`, n && n.links);
  ok(n && n.who, `15c3 ${who}: the account area (email and Sign out, or Sign in) is in the bar`, n);
  // the page itself reads the plan when someone is signed in, so the claim is about the LINKS: touching them makes no request of its own
  await page.waitForTimeout(500);
  const before = { reports: reports.length, trials: trials.length, billing: billingCalls.length };
  for (const a of await page.$$(NAV_SEL)) { await a.hover(); await a.focus(); }
  await page.waitForTimeout(300);
  const after = { reports: reports.length, trials: trials.length, billing: billingCalls.length };
  ok(JSON.stringify(before) === JSON.stringify(after), `15d ${who}: hovering and focusing the links makes no request of any function`, { before, after });
  ok(errors.length === 0, `15e ${who}: no page error`, errors);
  await ctx.close();
}
for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]]) {
  // 15f. a phone, a tablet and a desktop: everything visible, and the bars do not make the page scroll sideways
  const { ctx, page } = await open({ width: w, height: h, signedIn: true });
  const n = await navLinks(page);
  ok(n && n.links.length === 4 && n.links.every((l) => l.shown && l.h >= 44) && n.overflow <= 0, `15f at ${w}px wide all four links are drawn at tap size and nothing scrolls sideways`, n);
  await ctx.close();
}
{
  // 15f2. the account area stays inside the viewport at phone width, with its Sign out button on screen
  const { ctx, page } = await open({ width: 390, height: 844, signedIn: true });
  const r = await page.$eval('header.sitebar #who button', (b) => { const q = b.getBoundingClientRect(); return { right: Math.round(q.right), w: Math.round(q.width), h: Math.round(q.height) }; });
  ok(r.right <= 390 && r.w > 0 && r.h >= 24, '15f2 at 390px the Sign out button is on screen', r);
  await ctx.close();
}
{
  // 15g. print: the page's own print rule hides both bars
  const { ctx, page } = await open();
  await page.emulateMedia({ media: 'print' });
  const n = await navLinks(page);
  ok(n && n.links.every((l) => !l.shown), '15g printed, no navigation is drawn (both bars are inside headers the print rule removes)', n);
  await ctx.close();
}
{
  // 15h. keyboard: each link can be focused, and the focus ring is drawn
  const { ctx, page } = await open();
  const focused = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((a) => { a.focus(); return document.activeElement === a; }), NAV_SEL);
  ok(focused.length === 4 && focused.every(Boolean), '15h every link can be reached by keyboard focus', focused);
  await page.focus('header.sitebar .sb-nav a:text-is("Explore")');
  const ring = await page.$eval('header.sitebar .sb-nav a:text-is("Explore")', (a) => getComputedStyle(a).outlineStyle + ' ' + getComputedStyle(a).outlineWidth);
  ok(/^solid [1-9]/.test(ring), '15h2 a focused link shows a visible outline', ring);
  await ctx.close();
}
for (const [sel, want] of [['header.sitebar .sb-nav a:text-is("Enterprise")', /\/development-activity\.html$/], ['header.sitebar .sb-brand', /\/index\.html$/], ['header.sitebar .sb-nav a:text-is("My Places")', /\/properties\.html$/]]) {
  // 15i. they really go there (a real navigation to the real page, not a request the page makes)
  const { ctx, page } = await open();
  await Promise.all([page.waitForURL(want, { timeout: 15000 }).catch(() => null), page.click(sel)]);
  ok(want.test(page.url().split('?')[0].split('#')[0]), `15i clicking ${sel.replace(/header\.sitebar /, '')} opens ${want.source.replace(/\\/g, '').replace(/\$$/, '')}`, page.url());
  await ctx.close();
}

// ---- Part L: the page layout (redesign 2026-10-10) ---------------------------------------------------------------------------------------------------------
// Presentation only. The order of the sections, the empty state, the closed account section, the one saved-reports library with its search, and no sideways scroll at
// phone, tablet and desktop widths. Set DA_SHOTS=<directory> to also write a full-page screenshot of each state for a visual review.
const SHOTS = process.env.DA_SHOTS || '';
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png', fullPage: true }); };
const topOf = (page, sel) => page.$eval(sel, (e) => e.getBoundingClientRect().top + scrollY);
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
{
  // L1. signed out: the form and the empty state are there; no member section, and no empty "Account and administration" bar
  const { ctx, page } = await open({ w: world(), signedIn: false, accountClosed: true });
  ok((await drawn(page, '#create-title')) && (await drawn(page, '#rf')) && (await drawn(page, '#report-empty')), 'L1a signed out: Create a property report and the empty-report note are drawn');
  ok(!(await drawn(page, '#account')) && (await drawnCards(page)).length === 0, 'L1b signed out: the account section is not drawn at all (no empty bar), and no member card is');
  ok(/Generate report/.test(await text(page, '#go')) && /Create a property report/.test(await text(page, '#create-title')) && /Current property report/.test(await text(page, '#current-title')),
    'L1c the form is titled "Create a property report" with a "Generate report" button, and the report area is titled "Current property report"');
  { const x = await page.evaluate(() => ({ c: document.getElementById('create-title').closest('section').getBoundingClientRect(), r: document.getElementById('current-title').getBoundingClientRect() }));
  ok(x.c.bottom <= x.r.top + 1, 'L1d Create is a full-width section ABOVE the workspace: it ends before the current report begins', x); }
  await shot(page, 'L1-signed-out-desktop');
  await ctx.close();
}
{
  // L2. a signed-in owner with saved reports: the order, the report as the dominant element, the actions under its heading, the closed account section
  const w = world({ role: 'owner' });
  const { ctx, page } = await open({ w, accountClosed: true });
  await waitCount(page, /reports used/);
  ok(await drawn(page, '#report-empty') && !(await drawn(page, '#share')) && !(await drawn(page, '#watch')), 'L2a before any report is open, the empty note is shown and the Share and Watch cards are not');
  await shot(page, 'L2-empty-member-desktop');
  await make(page, A1); await make(page, A2); await make(page, A3);
  await waitBoxes(page, 3);
  ok(!(await drawn(page, '#report-empty')) && (await drawn(page, '#report .da-rv')), 'L2b with a report open the empty note is gone and the report is drawn');
  const t = { create: await topOf(page, '#create-title'), actions: await topOf(page, '#rail-actions'), saved: await topOf(page, '#saved'), account: await topOf(page, '#account') };
  ok(t.create < t.actions && t.actions < t.saved && t.saved < t.account && !(await page.$('#rail #rf')), 'L2c Create sits above the workspace; the rail then runs This report\'s tools, Saved reports, Account and administration', t);
  const bar = await page.evaluate(() => { const n = document.querySelector('#rail-actions > .da-rv-actions'); return { inRail: !!n && !!n.closest('#rail'), inReport: !!document.querySelector('#report .da-rv-actions'), labels: n ? [...n.querySelectorAll('button')].map((b) => b.textContent) : [] }; });
  ok(bar.inRail && !bar.inReport && JSON.stringify(bar.labels) === JSON.stringify(['Share with Client', 'Watch Property', 'Download PDF', 'Compare']), 'L2d the report\'s action buttons sit in the rail, not under the report: Share with Client, Watch Property, Download PDF, Compare', bar);
  ok(await drawn(page, '#rail-report') && !(await drawn(page, '#share')) && !(await drawn(page, '#watch')), 'L2e a saved report shows This report with its actions; the client-link and watch management are not drawn until used');
  ok(!(await page.$eval('#account', (e) => e.open)) && (await drawn(page, '#account > summary')) && !(await page.$eval('#billing', (e) => e.checkVisibility())) && !(await page.$eval('#team', (e) => e.checkVisibility())) && (await drawn(page, '#profile')) && !(await page.$eval('#account #profile', (e) => !!e).catch(() => false)),
    'L2f the account section is closed by default: its heading is drawn, Billing and Invite an agent are not; "Report by" is drawn in Create and is not in the account section');
  await shot(page, 'L2-report-desktop');
  await page.click('#account > summary');
  ok((await drawn(page, '#billing')) && (await drawn(page, '#team')) && (await drawn(page, '#profile')), 'L2g opening it shows Billing and Invite an agent (Report by is already in Create)');
  await shot(page, 'L2-account-open-desktop');
  await page.click('#account > summary');
  // the one library: every row opens a report and holds its own checkbox, and there is no second list
  ok((await page.$$('#saved-list li')).length === 3 && (await page.$$('#saved-list li input[type=checkbox]')).length === 3 && (await page.$$('#compare-list')).length === 0, 'L2h Saved reports is one list: three rows, each with its own checkbox, and no second list');
  await page.check('#saved-list li:nth-child(1) .sv-pick input');
  await page.fill('#saved-search', 'second');
  const f1 = await page.$$eval('#saved-list li', (els) => els.map((e) => !e.hidden));
  ok(f1.filter(Boolean).length === 1 && /Second/.test(await page.$eval('#saved-list li:not([hidden]) button', (b) => b.textContent)), 'L2i searching narrows the list to the matching report', f1);
  ok(/1 report chosen\./.test(await text(page, '#compare-count')) && (await page.$eval('#saved-list li:nth-child(1) .sv-pick input', (e) => e.checked)), 'L2j a ticked report that the search hides stays ticked and still counts');
  await page.fill('#saved-search', 'no such street');
  ok(await drawn(page, '#saved-nomatch') && (await page.$$eval('#saved-list li', (els) => els.every((e) => e.hidden))), 'L2k a search with no match says so');
  await page.fill('#saved-search', '');
  ok((await page.$$eval('#saved-list li', (els) => els.every((e) => !e.hidden))) && !(await drawn(page, '#saved-nomatch')), 'L2l clearing the search shows every report again');
  await ctx.close();
}
for (const [width, height] of [[1280, 900], [768, 1024], [390, 844]]) {
  // L3. no sideways scroll at desktop, tablet and phone widths, with a report, the library and the account section open
  const { ctx, page } = await open({ w: world({ role: 'owner' }), width, height });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  await page.click('#compare-go');
  await waitCompared(page);
  ok(await noSideways(page), `L3 at ${width}px wide nothing scrolls sideways (report, library, comparison and account section all drawn)`, await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
  const small = await page.$$eval('#rail-actions .da-rv-act, #go, #saved-list li .sv-open, #saved-list li .sv-pick', (els) => els.filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { h: r.height, w: r.width, t: e.tagName }; }).filter((x) => x.h < 24 || x.w < 18));
  ok(small.length === 0, `L3b at ${width}px the action buttons, Generate report and every library row can be touched (none smaller than 24px)`, small);
  await shot(page, `L3-${width}`);
  await ctx.close();
}
{
  // L4. the Billing deep link still lands on the plan, with the account section opened for it
  const { ctx, page } = await open({ w: world({ role: 'owner' }), hash: '#billing', accountClosed: true });
  await waitBilling(page, /No active plan/);
  ok(await page.$eval('#account', (e) => e.open) && (await drawn(page, '#billing')), 'L4 arriving on #billing opens the account section and shows the plan');
  await ctx.close();
}

for (const [width, height] of [[1440, 900], [1920, 1080]]) {
  // L5. THE TWO-COLUMN WORKSPACE: a narrow tools rail on the left, the report taking the rest, nothing left under the report
  const { ctx, page } = await open({ w: world({ role: 'owner' }), width, height, accountClosed: true });
  await waitCount(page, /reports used/);
  for (const a of [A1, A2, A3, A4, A5, A6]) await make(page, a);
  await waitBoxes(page, 6);
  const g = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel).getBoundingClientRect(); return { l: e.left, r: e.right, t: e.top + scrollY, b: e.bottom + scrollY, w: e.width }; };
    const rep = document.getElementById('report');
    const wrapEl = document.querySelector('main.wrap'), wcs = getComputedStyle(wrapEl), wr = wrapEl.getBoundingClientRect();
    return { rail: r('#rail'), report: r('#report .da-rv'), vw: innerWidth, wrap: { l: wr.left + parseFloat(wcs.paddingLeft), r: wr.right - parseFloat(wcs.paddingRight) },
      underReport: [...document.getElementById('current').children].map((e) => e.id || e.tagName).filter((id) => id !== 'current-title' && id !== 'status' && id !== 'creditnote' && id !== 'report' && id !== 'report-empty' && id !== 'compare-result'),
      onceEach: ['share', 'watch', 'saved', 'compare', 'account', 'rail-actions'].map((id) => document.querySelectorAll('#' + id).length),
      railHas: ['#rail-actions', '#share', '#watch', '#saved', '#compare'].every((q) => !!document.querySelector('#rail ' + q)) && ['#rf', '#account', '#billing', '#profile', '#team'].every((q) => !document.querySelector('#rail ' + q)),
      reportHas: !!rep.querySelector('#share, #watch, #saved, #account, .da-rv-actions') };
  });
  ok(g.rail.w >= 300 && g.rail.w <= 360 && g.rail.l < g.report.l, `L5a at ${width}px the rail is 300-360px wide and sits left of the report`, g.rail);
  // The workspace is the shared 1440px workspace tier (layout.css, 2026-10-18): the report fills the container to its right edge. (Until then the pin was a share of the WINDOW, which only held while the cap was 1800px.)
  ok(g.report.w > g.rail.w * 2.8 && Math.abs(g.report.r - g.wrap.r) <= 1, `L5b at ${width}px the report takes the far larger share of the width and reaches the workspace container's right edge`, [g.report.w, g.rail.w, g.report.r, g.wrap.r]);
  // THE FULL-WIDTH CREATE SECTION and the quieter usage strip (founder, 2026-10-11)
  const h = await page.evaluate(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top + scrollY, b: r.bottom + scrollY, w: r.width, h: r.height }; };
    const c = document.getElementById('rf').closest('section'), ws = document.querySelector('.ws'), rail = document.getElementById('rail'), stage = document.getElementById('current');
    const tr = document.getElementById('trial'), hd = document.querySelector('header.sitebar');
    return { create: box(c), ws: box(ws), rail: box(rail), stage: box(stage), inRail: rail.contains(c), trial: box(tr), trialInHeader: hd.contains(tr), headerB: box(hd).b,
      addr: box(document.getElementById('addr')), label: box(document.getElementById('label')), go: box(document.getElementById('go')), cta: box(document.getElementById('trial-cta')), count: document.getElementById('trial-count').textContent };
  });
  ok(!h.inRail && Math.abs(h.create.l - h.ws.l) <= 2 && Math.abs(h.create.r - h.ws.r) <= 2 && h.create.b <= h.rail.t + 1 && h.create.b <= h.stage.t + 1, `L5q at ${width}px Create a property report spans the whole workspace width and sits above both columns`, [h.create, h.ws]);
  ok(h.create.h < 190 && Math.abs(h.addr.t - h.go.t) < 12 && h.label.l > h.addr.r - 1 && h.go.l > h.label.r - 1 && h.addr.w > h.go.w * 3, `L5r at ${width}px address, client label and Generate report share one row and the section stays compact`, [h.create.h, h.addr, h.label, h.go]);
  ok(h.trialInHeader && h.trial.b <= h.headerB + 1 && h.trial.h < 90 && /^3 of 10 reports used$|^\d+ of 10 reports used$/.test(h.count) && h.cta.w > 0 && h.trial.t < h.create.t, `L5s at ${width}px the usage count and Subscribe sit in the site bar's account zone, small, above the form`, h);

  { const surface = g.report.r - g.rail.l;   // the working surface: from the rail's left edge to the report's right edge
    ok(g.report.w >= 950 && g.report.w / surface >= 0.70 && g.report.w / surface <= 0.80 && g.report.w / (g.wrap.r - g.wrap.l) >= 0.70, `L5b2 at ${width}px the report is at least 950px wide and 70-80% of the working surface (and 70%+ of the workspace container)`, { w: g.report.w, surface, wrap: g.wrap }); }
  ok(g.railHas && !g.reportHas && g.underReport.length === 0 && g.onceEach.every((n) => n === 1), `L5c at ${width}px report tools, Saved and Compare are in the rail, Create and Account are not, each once, and nothing but the report is on the right`, g);
  // the six most recent are listed; the rest wait behind "View all saved reports"
  ok((await page.$$eval('#saved-list li:not([hidden])', (e) => e.length)) === 6 && !(await drawn(page, '#saved-more')) , `L5d six saved reports show without a "view all" button`);
  await make(page, A1 + ' ');   // a seventh report
  await waitBoxes(page, 7);
  ok((await page.$$eval('#saved-list li:not([hidden])', (e) => e.length)) === 6 && /View all saved reports \(7\)/.test(await text(page, '#saved-more')), 'L5e with seven saved the rail lists six and offers "View all saved reports (7)"');
  await page.click('#saved-more');
  ok((await page.$$eval('#saved-list li:not([hidden])', (e) => e.length)) === 7, 'L5f View all shows every saved report');
  await page.click('#saved-more');
  if (SHOTS) {   // review screenshots only (never in CI): true 100% zoom, the worst case for the rail (three client links), window then whole page
    for (let i = 0; i < 3; i++) { await makeLink(page); await page.waitForFunction((n) => document.querySelectorAll('#share-list li').length >= n, i + 1, { timeout: 8000 }).catch(() => {}); }
    await page.evaluate(() => { scrollTo(0, 0); document.getElementById('rail').scrollTop = 0; });
    await page.screenshot({ path: SHOTS + '/V-' + width + 'x' + height + '.png' });
    await page.screenshot({ path: SHOTS + '/F-' + width + 'x' + height + '.png', fullPage: true });
  }
  // comparing is a mode: plain links first, checkboxes only inside it, Cancel clears the choice
  ok((await page.$$eval('#saved-list .sv-pick', (els) => els.every((e) => e.getClientRects().length === 0))) && !(await drawn(page, '#compare-go')), 'L5g normally the saved reports show no checkboxes and no Compare button');
  await page.click('#compare-mode');
  ok((await page.$$eval('#saved-list li:not([hidden]) .sv-pick', (els) => els.every((e) => e.getClientRects().length > 0))) && await drawn(page, '#compare-go') && /Cancel comparing/.test(await text(page, '#compare-mode')), 'L5h Compare reports shows a checkbox on every listed report and the Compare button');
  await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input');
  ok(!(await page.$eval('#compare-go', (b) => b.disabled)) && /2 reports chosen/.test(await text(page, '#compare-count')), 'L5i two chosen turns Compare selected on');
  for (let i = 3; i <= 5; i++) await page.check('#saved-list li:nth-child(' + i + ') input');
  ok(await page.$eval('#saved-list li:nth-child(6) .sv-pick input', (e) => e.disabled), 'L5j five is the most that can be chosen');
  await page.click('#compare-mode');
  ok((await compareBoxes(page)).every((b) => !b.checked) && !(await drawn(page, '#compare-go')) && /Compare reports/.test(await text(page, '#compare-mode')), 'L5k Cancel comparing clears the choice and puts the list back to plain links');
  // the comparison itself opens on the right, under the report, not in the rail
  await page.click('#compare-mode'); await page.check('#saved-list li:nth-child(1) .sv-pick input'); await page.check('#saved-list li:nth-child(2) .sv-pick input'); await page.click('#compare-go'); await waitCompared(page);
  ok(await page.$eval('#compare-result', (e) => !e.closest('#rail') && !!e.closest('#current') && e.textContent.trim().length > 0), 'L5l the comparison appears on the right with the report, not in the rail');
  // the rail never scrolls on its own; it stays in view only when the whole rail fits the window, and otherwise scrolls away with the page
  const rl = await page.evaluate(() => { const r = document.getElementById('rail'), c = getComputedStyle(r); return { fits: r.classList.contains('rail-fits'), h: r.offsetHeight, ih: innerHeight, pos: c.position, ov: c.overflowY, mh: c.maxHeight }; });
  ok(rl.ov === 'visible' && rl.mh === 'none', `L5m at ${width}x${height} the rail has no inner scrollbar`, rl);
  ok(rl.fits === (rl.h <= rl.ih - 24) && (rl.pos === 'sticky') === rl.fits, `L5n at ${width}x${height} the rail is sticky exactly when all of it fits the window`, rl);
  await page.evaluate(() => scrollTo(0, 600));
  const top = await page.$eval('#rail', (e) => e.getBoundingClientRect().top);
  ok(rl.fits ? top >= 0 && top <= 20 : top < 0, `L5o at ${width}x${height} scrolling the page ${rl.fits ? 'leaves the rail in view' : 'moves the rail with it'}`, [top, rl]);
  await page.evaluate(() => { scrollTo(0, 0); document.getElementById('rail').scrollTop = 0; });
  await shot(page, `L5-${width}`);
  // a tall window holds the whole rail, so it stays in view
  await page.setViewportSize({ width, height: 2400 }); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
  ok(await page.$eval('#rail', (e) => e.classList.contains('rail-fits') && getComputedStyle(e).position === 'sticky'), `L5p at ${width} wide in a tall window the whole rail fits and stays in view`);
  await ctx.close();
}
{
  // L6. a phone: the sections stack, in the order create, this report's tools, the report, saved reports, account
  const { ctx, page } = await open({ w: world({ role: 'owner' }), width: 390, height: 844, accountClosed: true });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  const t = { create: await topOf(page, '#rf'), actions: await topOf(page, '#rail-actions'), report: await topOf(page, '#report .da-rv'), saved: await topOf(page, '#saved'), account: await topOf(page, '#account') };
  ok(t.create < t.actions && t.actions < t.report && t.report < t.saved && t.saved < t.account, 'L6a at 390px the order is Create, this report\'s tools, the report, Saved reports, Account', t);
  ok(await noSideways(page), 'L6b at 390px nothing scrolls sideways');
  { const u = await page.evaluate(() => ({ trialInHeader: document.querySelector('header.sitebar').contains(document.getElementById('trial')), tr: document.getElementById('trial').getBoundingClientRect().height, ctaVisible: document.getElementById('trial-cta').getClientRects().length > 0, count: document.getElementById('trial-count').textContent, cta: document.getElementById('trial-cta').textContent, addr: document.getElementById('addr').getBoundingClientRect(), label: document.getElementById('label').getBoundingClientRect(), go: document.getElementById('go').getBoundingClientRect() }));
    ok(u.trialInHeader && u.ctaVisible && u.tr < 80 && /of 10 reports used/.test(u.count) && u.cta === 'Subscribe', 'L6c at 390px usage and Subscribe stay visible and compact in the site bar', u);
    ok(u.addr.bottom <= u.label.top + 1 && u.label.bottom <= u.go.top + 1 && Math.abs(u.addr.width - u.go.width) < 4, 'L6d at 390px the form stacks: address, client label, then a full-width Generate report', u); }
  await ctx.close();
}
{
  // L7. the buttons in the rail still do the report's work: Compare from the report's own button opens compare mode with that report chosen
  const { ctx, page } = await open({ w: world({ role: 'owner' }), accountClosed: true });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await waitBoxes(page, 2);
  await page.click('#rail-actions [data-da-action="compare"]');
  ok(await page.$eval('#saved', (e) => e.classList.contains('cmp-on')) && /1 report chosen/.test(await text(page, '#compare-count')), 'L7a the rail\'s Compare button starts comparing with the open report chosen');
  await page.click('#compare-mode');
  await make(page, A3);
  ok((await page.$$('#rail-actions .da-rv-actions')).length === 1 && !(await page.$('#report .da-rv-actions')), 'L7b opening another report replaces the rail\'s buttons rather than adding to them');
  await ctx.close();
}

// ---- M. THE CONSOLIDATED WORKSPACE (founder, 2026-10-11): create full width, usage in the account zone, account out of the rail -------------------------------
for (const [w, h] of [[1440, 900], [1920, 1080], [390, 844]]) {
  const { ctx, page, errors } = await open({ w: world({ role: 'owner' }), width: w, height: h, signedIn: true, compare: false });   // an owner: free-only copy shows the plan action only where checkout is available
  await waitCount(page, /reports left/);
  await waitBilling(page, /No active plan/);
  await make(page, A1);
  await waitBoxes(page, 1);
  if (SHOTS) { await page.screenshot({ path: SHOTS + '/M-' + w + '-viewport.png' }); await shot(page, 'M-' + w + '-full'); }
  const g = await page.evaluate(() => {
    const q = (s) => document.querySelector(s), r = (s) => { const e = q(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    return {
      createInRail: !!q('.rail #rf'), createInWs: !!q('.ws #rf'), accountInRail: !!q('.rail #account'), accountInWs: !!q('.ws #account'),
      trialInBar: !!q('header.sitebar #trial'), trialCtaInBar: !!q('header.sitebar #trial-cta'), acctBtnInBar: !!q('header.sitebar #acct-btn'),
      create: r('.create'), ws: r('.ws'), rail: r('#rail'), stage: r('#current'), report: r('#report'), account: r('#account'), wrapW: r('main.wrap'),
      top: r('header.sitebar'), count: (q('#trial-count') || {}).textContent, cta: (q('#trial-cta') || {}).textContent, ctaShown: !!q('#trial-cta') && q('#trial-cta').getBoundingClientRect().width > 0,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      entnav: !!q('.entnav'), brandLabel: !!q('header.top .brand'),
      railHeads: [...document.querySelectorAll('#rail .sec-h')].map((e) => e.textContent.trim()),
      railHasAdmin: !!q('#rail #billing, #rail #profile, #rail #team, #rail details.acct'),
      addr: r('#addr'), label: r('#label'), go: r('#go'),
    };
  });
  const tag = `M at ${w}px`;
  ok(!g.createInRail && g.createInWs === false && g.create && g.ws && g.create.b <= g.ws.y + 1, `${tag}: Create a property report is outside the rail and sits above the workspace`, g);
  ok(g.create.w >= g.ws.w - 2, `${tag}: Create spans the full workspace width`, g.create);
  ok(!g.accountInRail && !g.accountInWs && !g.railHasAdmin && g.account && g.account.y >= g.ws.b - 1, `${tag}: Account and administration is out of the rail and below the workspace`, g);
  ok(g.railHeads.join('|') === 'This report|Saved reports', `${tag}: the rail holds only this report's tools and saved reports`, g.railHeads);
  ok(g.trialInBar && g.trialCtaInBar && g.ctaShown && /reports used/.test(g.count) && /Subscribe/.test(g.cta) && g.acctBtnInBar, `${tag}: usage, the plan action and the Account control are in the account zone of the bar`, g);
  ok(!g.entnav && !g.brandLabel, `${tag}: no Enterprise row and no repeated HomeSignal label`, g);
  ok(g.overflow <= 0, `${tag}: nothing scrolls sideways`, g.overflow);
  ok(await page.evaluate(() => ![...document.querySelectorAll('[data-da-action="compare"], #compare-mode, #compare, .sv-pick')].some((e) => e.getClientRects().length) && ![...document.querySelectorAll('button')].some((b) => /compare/i.test(b.textContent) && b.getClientRects().length)), `${tag}: no Compare button, selection UI or report-level Compare action anywhere (launch scope)`);
  if (w >= 1000) {
    ok(g.rail.w >= 295 && g.rail.w <= 345 && g.stage.w >= g.wrapW.w * 0.6, `${tag}: the rail stays about 300-340px and the report column takes the rest`, { rail: g.rail.w, stage: g.stage.w, wrap: g.wrapW.w });
    ok(g.addr.w > g.label.w && g.go.w > 100 && Math.abs(g.addr.y - g.go.y) < 60 && Math.abs(g.addr.y - g.label.y) < 60, `${tag}: address, client label and Generate share one row, address widest`, { a: g.addr, l: g.label, g: g.go });
    ok(g.create.h < 170, `${tag}: the Create section is not tall`, g.create.h);
  } else {
    ok(g.create.y < (await page.$eval('#rail-report', (e) => e.getBoundingClientRect().y)) && g.create.y < g.stage.y && g.stage.y < (await page.$eval('#saved', (e) => e.getBoundingClientRect().y)), `${tag}: order is create, this report's tools, the report, saved reports`, g);
    ok(g.go.h >= 44, `${tag}: Generate is a 44px target`, g.go);
  }
  // Account control opens the administration section
  await page.click('header.sitebar #acct-btn');
  ok(await page.$eval('#account', (e) => e.open) && await page.$eval('#billing', (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.y < innerHeight; }), `${tag}: the Account control opens administration and brings it into view`);
  ok(errors.length === 0, `${tag}: no page error`, errors);
  await ctx.close();
}
{
  const { ctx, page } = await open({ signedIn: false, compare: false });
  ok(await page.$eval('header.sitebar #acct-btn', (e) => getComputedStyle(e).display === 'none'), 'M signed out: there is no Account control (nothing to administer)');
  ok(await page.$eval('#report-empty', (e) => getComputedStyle(e).display !== 'none' && /No report is open/.test(e.textContent) && /Enter an address above or open a saved report\./.test(e.textContent)), 'M the empty state is the restrained two-line one');
  await ctx.close();
}

// ---- N. LAUNCH SCOPE (founder, 2026-10-11): Compare is hidden; the page is opened exactly as shipped (compare: false) ---------------------------------------------
{
  const w = world();
  const { ctx, page, errors, shareCalls, watchCalls } = await open({ w, compare: false });
  await waitCount(page, /reports used/);
  await make(page, A1); await make(page, A2);
  await page.waitForFunction(() => document.querySelectorAll('#saved-list li').length === 2, null, { timeout: 8000 }).catch(() => {});
  const used = await text(page, '#trial-count');
  const gone = async (where) => {
    const v = await page.evaluate(() => {
      const shown = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
      return { mode: shown(document.getElementById('compare-mode')), card: shown(document.getElementById('compare')), go: shown(document.getElementById('compare-go')),
        count: shown(document.getElementById('compare-count')), picks: document.querySelectorAll('#saved-list .sv-pick, #saved-list .sv-pick input').length, rowKids: [...document.querySelectorAll('#saved-list li')].map((l) => [...l.children].filter((c) => !c.classList.contains('sv-kebab')).length),
        acts: [...document.querySelectorAll('[data-da-action]')].map((b) => b.getAttribute('data-da-action')), soon: document.querySelectorAll('.da-rv-soon, .da-rv-act[aria-disabled="true"]').length,
        words: /compar/i.test(document.body.innerText), savedRail: document.getElementById('rail').innerText };
    });
    ok(!v.mode && !v.card && !v.go && !v.count && v.picks === 0 && v.rowKids.every((n) => n === 1) && !v.acts.includes('compare') && v.soon === 0 && !v.words,
      `N1 ${where}: no Compare reports / Cancel comparing button, no checkboxes, no Compare properties card, no Compare selected reports button, no report-level Compare action, no "available soon" and no Compare wording anywhere on the page`, v);
    return v;
  };
  await gone('with reports listed');
  ok(JSON.stringify(await page.$$eval('#rail-actions .da-rv-act', (b) => b.map((e) => e.textContent.trim()))) === JSON.stringify(['Share with Client', 'Watch Property', 'Download PDF']),
    'N2 the current report offers Share with Client, Watch Property and Download PDF, and nothing else');
  // the saved list is still a plain list of clickable rows and reopens a report without using one
  const before = (await page.evaluate(() => document.getElementById('trial-count').textContent));
  await page.click('#saved-list li:nth-child(2) .sv-open');
  await page.waitForFunction(() => /Saved report/.test(document.getElementById('saved-status').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/Saved report/.test(await text(page, '#saved-status')) && (await page.$('#report .da-rv')) !== null && (await text(page, '#trial-count')) === before && before === used,
    'N3 a saved report still reopens from its row, and reopening it does not change the report count');
  ok(JSON.stringify(await page.$$eval('#rail-actions .da-rv-act', (b) => b.map((e) => e.textContent.trim()))) === JSON.stringify(['Share with Client', 'Watch Property', 'Download PDF']), 'N3b a reopened report has the same three actions');
  await gone('on a reopened saved report');
  // Share, Watch and Download PDF still work
  await page.evaluate(() => { window.__prints = 0; window.print = function(){ window.__prints++; }; });
  await page.click('#rail-actions .da-rv-act[data-da-action="pdf"]');
  ok((await page.evaluate(() => window.__prints)) === 1, 'N4 Download PDF still opens the browser\'s print window');
  const c0 = shareCalls.filter((c) => c.body.action === 'create').length;
  await page.click('#rail-actions .da-rv-act[data-da-action="share"]');
  await page.waitForFunction(() => !document.getElementById('share-pop-body').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(shareCalls.filter((c) => c.body.action === 'create').length === c0 + 1 && /^https:\/\//.test(await page.$eval('#share-pop-link', (e) => e.value)), 'N5 Share with Client still makes one private link and shows it');
  await page.keyboard.press('Escape');
  await page.click('#rail-actions .da-rv-act[data-da-action="watch"]');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'watch-start', null, { timeout: 4000 }).catch(() => {});
  const w0 = watchCalls.filter((c) => c.body.action === 'start').length;
  await wclick(page, '#watch-start');
  await page.waitForFunction(() => !document.getElementById('watch-stop').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(watchCalls.filter((c) => c.body.action === 'start').length === w0 + 1 && !(await page.$eval('#watch-stop', (e) => e.hidden)), 'N6 Watch Property still starts watching the property');
  // generating a report still works and still counts
  await make(page, A3);
  await page.waitForFunction((u) => document.getElementById('trial-count').textContent !== u, used, { timeout: 8000 }).catch(() => {});   // the count follows the report by a moment: wait for it, then assert it changed
  ok((await page.$$eval('#saved-list li', (l) => l.length)) === 3 && (await text(page, '#trial-count')) !== used && (await page.$('#report .da-rv')) !== null, 'N7 generating a report still works, is saved, and uses one report');
  await gone('after generating another report');
  ok(errors.length === 0, 'N8 no page error', errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  if (SHOTS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: SHOTS + '/N-launch-1440x900.png' }); await page.screenshot({ path: SHOTS + '/N-launch-full.png', fullPage: true }); await (await page.$('#saved')).screenshot({ path: SHOTS + '/N-launch-saved.png' }); }
  await ctx.close();
}
{
  // signed out: the card and its button stay out of the page too
  const { ctx, page } = await open({ signedIn: false, compare: false });
  ok(!(await drawn(page, '#compare-mode')) && !(await drawn(page, '#compare')) && !/compar/i.test(await page.evaluate(() => document.body.innerText)), 'N9 signed out, there is no Compare control or wording either');
  await ctx.close();
}

{
  // THE LEFT RAIL ANSWERS TWO QUESTIONS ONLY (founder, 2026-10-11): what can I do with THIS report, and which OTHER report do I open.
  const w = world();
  const { ctx, page, errors } = await open({ w, compare: false });
  await waitCount(page, /reports used/);
  ok(!(await drawn(page, '#rail-report')) && !/Open a report to share/.test(await page.evaluate(() => document.getElementById('rail').innerText)), 'O1 with no report open the rail has no empty "This report" section');
  await make(page);
  ok(await drawn(page, '#rail-report'), 'O2 with a report open, This report is drawn');
  const rail = await page.evaluate(() => ({ buttons: [...document.querySelectorAll('#rail-report button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()), text: document.getElementById('rail').innerText }));
  ok(JSON.stringify(rail.buttons) === JSON.stringify(['Share with Client', 'Watch Property', 'Download PDF']), 'O3 the report has exactly one Share, one Watch and one Download PDF entry point', rail.buttons);
  ok(!/Make a client link|Share this report with your client|Watch this property|Account and administration/.test(rail.text), 'O4 no second Share or Watch card and no account section is in the rail', rail.text);
  ok((await page.$eval('#watch', (e) => e.hidden)) && (await page.$eval('#share', (e) => e.hidden)), 'O5 no Watch or client-link management is drawn until it is wanted');
  await page.click('#rail-actions [data-da-action="watch"]');
  ok((await drawn(page, '#watch-start')) && /Start watching/.test(await text(page, '#watch-start')), 'O6 Watch Property reveals the existing watch panel with its start control');
  ok(errors.length === 0, 'O7 no page error', errors);
  await ctx.close();
}

{
  // 14. a COMPLIMENTARY account (an open named exception) is told so, and is shown no price, no Subscribe, no terms-to-pay and no partner offer; its checkout call is refused
  const w = world({ role: 'owner', used: 3 }); w.complimentary = true;
  const { ctx, page, errors, billingCalls, checkouts } = await open({ w });
  await waitBilling(page, /complimentary/);
  const t = await page.$eval('#billing', (e) => e.innerText.replace(/\s+/g, ' ').trim());   // what a person SEES: hidden controls (a hidden Subscribe button still has text) are not part of it
  ok(/Your account is complimentary\. No payment needed\./.test(t) && !/\$78|\$234|Subscribe|Professional plan|per month/.test(t), '14a a complimentary owner sees "Your account is complimentary. No payment needed." and no price', t);
  ok(await page.$eval('#subscribe', (e) => e.hidden) && await page.$eval('#agree-pro-wrap', (e) => e.hidden) && await page.$eval('#billing-terms', (e) => e.hidden) && await page.$eval('#trial-cta-wrap', (e) => e.hidden) && await page.$eval('#partner', (e) => e.hidden),
    '14b Subscribe, the agreement box, the terms line, the tile\'s Subscribe prompt and the partner card are all hidden');
  ok(checkouts.length === 0 && !billingCalls.some((c) => c.body.action === 'checkout' || c.body.action === 'offer') && errors.length === 0, '14c nothing was asked for a checkout or an offer, and the page had no error', billingCalls.map((c) => c.body));
  const direct = await page.evaluate(async (fn) => { const r = await fetch(fn, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer user-token' }, body: JSON.stringify({ action: 'checkout', plan: 'professional', terms_version: '2026-11-27' }) }); return { status: r.status, body: await r.json() }; }, BILLING_FN).catch((e) => ({ status: 0, body: String(e) }));
  ok(direct.status === 409 && direct.body.error === 'complimentary_account' && w.checkoutMade === 0, '14d calling the checkout function directly is refused for this account and nothing is made', direct);
  await ctx.close();
}
{
  // 14e. the exception has expired (the database now says complimentary false): an ordinary account again, with Subscribe
  const w = world({ role: 'owner', used: 3 }); w.complimentary = false;
  const { ctx, page } = await open({ w });
  await waitBilling(page, /No active plan/);
  ok(await billingShown(page) && await page.$eval('#subscribe', (e) => !e.hidden && !e.disabled) && !/complimentary/i.test(await page.$eval('#billing', (e) => e.innerText)), '14e after the exception expires the account is an ordinary one: the offer and Subscribe are back');
  await ctx.close();
}

{
  // 15. what each kind of account is told about its reports (founder, 2026-11-28)
  const seen = async (w) => { const { ctx, page, errors } = await open({ w }); await page.waitForFunction(() => document.getElementById('trial-count').textContent.trim() !== '', null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300);
    const r = { count: await page.$eval('#trial-count', (e) => e.textContent), sub: await page.$eval('#trial-sub', (e) => e.textContent), go: await page.$eval('#go', (e) => e.disabled), errors }; await ctx.close(); return r; };
  // 15a. a revoked (ended) individual account: it is told the access ended and who to contact, and is shown no remaining reports
  let w = world({ role: 'owner', used: 1, individual: true }); w.trial = 'revoked';
  let r = await seen(w);
  ok(/This access has ended/.test(r.count) && /hello@homesignal\.net/.test(r.sub) && !/invite/i.test(r.sub) && !/left|remaining|of 100/.test(r.count + r.sub) && r.go === true && r.errors.length === 0, '15a a revoked individual account is told its access ended and where to ask, with no free reports shown and Make report off', r);
  // 15b. an account that holds no free reports (reopened, must pay): needs a plan, no count of free reports
  w = world({ role: 'owner', used: 0 }); w.noFree = true;
  r = await seen(w);
  ok(/A paid plan is needed to make reports/.test(r.count) && !/of 100|left/.test(r.count) && r.go === true, '15b an account with no free reports is told a paid plan is needed, shows no free reports remaining and cannot press Make report', r);
  // 15c. a complimentary account: told so, with its allowance, and can make reports
  w = world({ role: 'owner', used: 3 }); w.complimentary = true;
  r = await seen(w);
  ok(/reports used/.test(r.count) && /Complimentary access: no payment is needed\./.test(r.sub) && r.go === false, '15c a complimentary account says no payment is needed, shows its reports used, and can make a report', r);
}

await browser.close();
server.close();
console.log('\n' + (total - fails) + ' passed, ' + fails + ' failed of ' + total);
process.exit(fails ? 1 : 0);
