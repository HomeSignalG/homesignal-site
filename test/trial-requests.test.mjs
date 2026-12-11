// "REQUEST A 10-REPORT TRIAL" — the rules, both functions, the access check and the ZIP lock (docs/trial-requests.sql).
// Offline: every external call is an injected fake that records what was asked, so a test can say what was NOT called.
// What the DATABASE decides (the unique email, the row lock in trial_consume, single-use links) is exercised in SQL when applied; here the contract
// is that the functions ask the database for those decisions and never make them twice.
// Run: node test/trial-requests.test.mjs
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d !== undefined ? '  [' + JSON.stringify(d) + ']' : '')); } };

const T = await import('../supabase/functions/_shared/trial-request.ts');
const G = await import('../supabase/functions/_shared/admin-gate.ts');
const PUB = await import('../supabase/functions/trial-request/handler.ts');
const ADM = await import('../supabase/functions/trial-admin/handler.ts');
const REP = await import('../supabase/functions/get-development-activity-report/handler.ts');
const { readFileSync } = await import('node:fs');
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const post = async (handler, body, headers = {}) => {
  const res = await handler(new Request('https://x.supabase.co/functions/v1/f', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  let json = null; try { json = JSON.parse(await res.text()); } catch { /* */ }
  return { status: res.status, json };
};

// ---- 1. the pure rules -------------------------------------------------------------------------------------------------------
ok(T.normalizeEmail('  Jane.Doe+Trial@Gmail.com ') === 'janedoe@gmail.com', '1a Gmail: lowercase, dots and +tag removed');
ok(T.normalizeEmail('J.D@googlemail.com') === 'jd@gmail.com', '1a googlemail.com is the same mailbox as gmail.com');
ok(T.normalizeEmail('a.b+x@Example.com') === 'a.b@example.com', '1a other providers: only the +tag goes (dots can matter there)');
ok(T.normalizeEmail('not an email') === null && T.normalizeEmail('+only@x.com') === null, '1a text that is not an address, or has no name before the +tag, is null');
ok(T.isDisposable('x@mailinator.com') && T.isDisposable('x@sub.yopmail.com') && !T.isDisposable('x@gmail.com') && !T.isDisposable('x@mailinator.com.example.org'), '1b disposable domains and their subdomains are refused; real providers and look-alike suffixes are not');
const GOOD = { email: 'Agent@Example.com', zip: '97477', report_type: 'both' };
ok(!('field' in T.validateForm(GOOD)), '1c a minimal valid form passes (name, company, use case are optional)');
ok(T.validateForm({ ...GOOD, zip: '9747' }).field === 'zip' && T.validateForm({ ...GOOD, zip: '97477-1' }).field === 'zip' && T.validateForm({ ...GOOD, zip: 'abcde' }).field === 'zip', '1c zip must be exactly 5 digits');
ok(T.validateForm({ ...GOOD, report_type: 'all' }).field === 'report_type' && T.validateForm({ ...GOOD, report_type: undefined }).field === 'report_type', '1c report type is Overview, Development or Both');
ok(T.validateForm({ ...GOOD, email: 'x@mailinator.com' }).reason === 'disposable', '1c a disposable email is named as such');
ok(T.validateForm({ ...GOOD, name: 'x'.repeat(121) }).field === 'name' && T.validateForm({ ...GOOD, use_case: 5 }).field === 'use_case', '1c over-long or non-text optional fields are refused');
const tok = T.newToken();
ok(T.TOKEN_SHAPE.test(tok) && tok !== T.newToken() && (await T.sha256Hex(tok)) !== tok && T.LINK_MINUTES === 15, '1d tokens are 32 random bytes, hashed before storage, and links live 15 minutes');
ok(T.approvedEmail('Jane Doe', '97477', 'https://x/trial-access.html#token=abc', 3).text.includes('Hi Jane,') && T.approvedEmail(null, '97477', 'l', 3).text.startsWith('Hi,'), '1e emails greet by first name, or plainly');

// ---- 2. the public form ------------------------------------------------------------------------------------------------------
function pubFakes(over = {}) {
  const calls = [], sent = [];
  const deps = {
    authenticate: async (t) => (t === 'user-token' ? { email: 'Agent+x@Example.com', id: 'u1', confirmed: true } : t === 'unconfirmed' ? { email: 'a@example.com', confirmed: false } : null),
    turnstile: async (t) => { calls.push('turnstile'); return t === 'good'; },
    formRateClaim: async () => { calls.push('rate'); return true; },
    submit: async () => { calls.push('submit'); return { status: 'created', id: 'rid' }; },
    redeem: async () => { calls.push('redeem'); return true; },
    standing: async () => ({ id: 'rid', status: 'approved', email_verified: true, zip_code: '97477', reports_remaining: 2, reports_total: 3, report_type: 'both' }),
    send: async (to, mail, key) => { sent.push({ to, subject: mail.subject, text: mail.text, key }); },
    adminEmail: 'admin@example.com',
    ...over,
  };
  return { deps, calls, sent };
}
const FORM = { action: 'submit', email: 'Agent@Example.com', zip: '97477', report_type: 'both', turnstile_token: 'good', website: '' };
{
  let f = pubFakes(); const h = PUB.makeHandler(f.deps);
  let r = await post(h, FORM);
  ok(r.status === 200 && r.json.status === 'OK' && f.calls.join() === 'turnstile,rate,submit', '2a a good request: bot check, rate limit, then saved, in that order');
  ok(f.sent.length === 2 && f.sent.some((s) => s.to === 'admin@example.com' && s.text.includes('97477') && s.text.includes('Agent@Example.com') && s.text.includes('Overview and Development')) && f.sent.some((s) => s.to === 'Agent@Example.com' && s.text.includes('within 1 business day')), '2a the admin is alerted with email, zip and type, and the person gets "request received"');

  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, website: 'http://spam' });
  ok(r.status === 200 && f.calls.length === 0 && f.sent.length === 0, '2b the honeypot: a bot is told it worked, and nothing is checked, saved or emailed');

  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, turnstile_token: 'bad' });
  ok(r.status === 400 && r.json.error === 'bot_check_failed' && !f.calls.includes('submit') && !f.calls.includes('rate'), '2c a failed Turnstile check saves nothing and uses no rate-limit slot');
  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, turnstile_token: undefined });
  ok(r.status === 400 && r.json.error === 'bot_check_failed', '2c no Turnstile answer at all is refused');

  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, email: 'x@mailinator.com' });
  ok(r.status === 400 && r.json.error === 'disposable_email' && f.calls.length === 0, '2d a disposable email is refused before any outside call');
  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, zip: '1234' });
  ok(r.status === 400 && r.json.detail === 'zip' && f.calls.length === 0, '2d a bad zip is refused before any outside call');
  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { ...FORM, extra: 1 });
  ok(r.status === 400 && /unknown field/.test(r.json.detail), '2d unknown fields are refused');

  f = pubFakes({ formRateClaim: async () => false }); r = await post(PUB.makeHandler(f.deps), FORM);
  ok(r.status === 429 && r.json.error === 'rate_limited' && !f.calls.includes('submit') && f.sent.length === 0, '2e a full rate-limit window answers 429 and saves and sends nothing');

  f = pubFakes({ submit: async () => ({ status: 'duplicate' }) }); r = await post(PUB.makeHandler(f.deps), FORM);
  ok(r.status === 409 && r.json.error === 'duplicate' && f.sent.length === 0, '2f one trial per email: a repeat is 409 "duplicate" and nobody is emailed again');

  f = pubFakes({ send: async () => { throw new Error('mail down'); } }); r = await post(PUB.makeHandler(f.deps), FORM);
  ok(r.status === 200 && r.json.status === 'OK', '2g the request is saved, so a mail fault is not shown to the person as a failure');

  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { action: 'redeem', token: 'a'.repeat(64) });
  ok(r.status === 200 && f.calls.join() === 'redeem', '2h redeem: the confirm button\'s request redeems the link');
  f = pubFakes({ redeem: async () => false }); r = await post(PUB.makeHandler(f.deps), { action: 'redeem', token: 'a'.repeat(64) });
  ok(r.status === 400 && r.json.error === 'link_unusable', '2h a used, expired or unknown link is "unusable"');
  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { action: 'redeem', token: 'short' });
  ok(r.status === 400 && f.calls.length === 0, '2h a malformed token never reaches the database');

  f = pubFakes(); r = await post(PUB.makeHandler(f.deps), { action: 'status' });
  ok(r.status === 401, '2i status needs a signed-in person');
  r = await post(PUB.makeHandler(f.deps), { action: 'status' }, { authorization: 'Bearer unconfirmed' });
  ok(r.status === 401, '2i an unconfirmed email is never matched to a trial');
  let asked = null; f = pubFakes({ standing: async (e) => { asked = e; return { id: 'rid', status: 'approved', email_verified: true, zip_code: '97477', reports_remaining: 2, reports_total: 3, report_type: 'both' }; } });
  r = await post(PUB.makeHandler(f.deps), { action: 'status' }, { authorization: 'Bearer user-token' });
  ok(r.status === 200 && asked === 'agent@example.com' && r.json.trial.reports_remaining === 2 && !('id' in r.json.trial), '2i status looks the person up by their NORMALIZED sign-in email and never returns an id');
}

// ---- 3. the admin function ---------------------------------------------------------------------------------------------------
function admFakes(over = {}) {
  const calls = [], sent = [];
  const deps = {
    authenticate: async (t) => (t === 'admin' ? { email: 'founder@example.com', id: 'a1', confirmed: true } : t === 'user' ? { email: 'u@example.com', id: 'u1', confirmed: true } : null),
    isAdmin: async (e) => e === 'founder@example.com',
    list: async () => { calls.push('list'); return [{ id: 'x' }]; },
    decide: async (id, status) => { calls.push('decide:' + status); return { id, email: 'agent@example.com', zip_code: '97477', status, name: 'Jane Doe' }; },
    issueLink: async (id, hash) => { calls.push('issueLink'); lastHash = hash; return { email: 'agent@example.com', name: 'Jane Doe', zip_code: '97477' }; },
    send: async (to, mail) => { sent.push({ to, subject: mail.subject, text: mail.text }); },
    reportCount: async () => 3,
    accessUrl: (t) => 'https://site.test/trial-access.html#token=' + t,
    now: () => new Date('2026-11-29T12:00:00Z'),
    ...over,
  };
  return { deps, calls, sent };
}
let lastHash = null;
const ID = '11111111-2222-4333-8444-555555555555';
{
  let f = admFakes(); const h = ADM.makeHandler(f.deps);
  ok((await post(h, { action: 'list' })).status === 401 && f.calls.length === 0, '3a no sign-in: 401');
  ok((await post(h, { action: 'list' }, { authorization: 'Bearer user' })).status === 403 && f.calls.length === 0, '3a a signed-in person who is not an admin: 403, and nothing was read');
  const l = await post(h, { action: 'list' }, { authorization: 'Bearer admin' });
  ok(l.status === 200 && l.json.requests.length === 1, '3a an admin lists the requests');

  f = admFakes(); let r = await post(ADM.makeHandler(f.deps), { action: 'decide', id: ID, decision: 'approved' }, { authorization: 'Bearer admin' });
  const link = f.sent[0] && /https:\/\/site\.test\/trial-access\.html#token=([0-9a-f]{64})/.exec(f.sent[0].text);
  ok(r.status === 200 && r.json.email_sent === true && link && f.calls.join() === 'decide:approved,issueLink', '3b approve: decided, a link made, and emailed with the link in the URL fragment');
  ok(link && (await T.sha256Hex(link[1])) === lastHash && lastHash !== link[1], '3b only the HASH of the token goes to the database');
  ok(f.sent[0].text.includes('3 reports') && f.sent[0].text.includes('15 minutes'), '3b the email says how many reports and that the link lasts 15 minutes');

  for (const [d, words] of [['needs_data', 'enough current data'], ['declined', 'not able to offer']]) {
    f = admFakes(); r = await post(ADM.makeHandler(f.deps), { action: 'decide', id: ID, decision: d }, { authorization: 'Bearer admin' });
    ok(r.status === 200 && f.sent.length === 1 && f.sent[0].text.includes(words) && !f.calls.includes('issueLink') && !/token=/.test(f.sent[0].text), '3c ' + d + ': the person is emailed, and no access link is made');
  }
  f = admFakes({ send: async () => { throw new Error('x'); } }); r = await post(ADM.makeHandler(f.deps), { action: 'decide', id: ID, decision: 'approved' }, { authorization: 'Bearer admin' });
  ok(r.status === 200 && r.json.email_sent === false, '3d an approval whose email failed says so (the admin can resend the link)');
  f = admFakes(); r = await post(ADM.makeHandler(f.deps), { action: 'decide', id: ID, decision: 'maybe' }, { authorization: 'Bearer admin' });
  ok(r.status === 400 && !f.calls.includes('decide:maybe'), '3e an unknown decision is refused');
  f = admFakes(); r = await post(ADM.makeHandler(f.deps), { action: 'decide', id: 'nope', decision: 'approved' }, { authorization: 'Bearer admin' });
  ok(r.status === 400, '3e a malformed id is refused');
  f = admFakes(); r = await post(ADM.makeHandler(f.deps), { action: 'resend_link', id: ID }, { authorization: 'Bearer admin' });
  ok(r.status === 200 && r.json.email_sent === true && f.calls.join() === 'issueLink', '3f resend: a NEW link is made (the database replaces the old one) and emailed');
}

// ---- 4. the access check (admin-gate) ----------------------------------------------------------------------------------------
{
  const mk = (over = {}) => ({
    authenticate: async () => ({ email: 'Agent+t@Example.com', id: 'u1', confirmed: true }), isAdmin: async () => false, trialOf: async () => null,
    zipTrialOf: async () => ({ id: 'rid', zip: '97477', remaining: 3 }), ...over,
  });
  const req = () => new Request('https://x/f', { method: 'POST', headers: { authorization: 'Bearer t' } });
  let c = await G.authorizeReportCaller(req(), mk());
  ok(c.kind === 'zip_trial' && c.trial.zip === '97477', '4a a person with no brokerage trial but an approved, confirmed 10-report trial is a zip_trial caller');
  c = await G.authorizeReportCaller(req(), mk({ zipTrialOf: async () => null }));
  ok(c instanceof Response && c.status === 403, '4b no such trial: 403');
  let asked = false; c = await G.authorizeReportCaller(req(), mk({ authenticate: async () => ({ email: 'a@example.com', id: 'u1' }), zipTrialOf: async () => { asked = true; return { id: 'r', zip: '97477', remaining: 3 }; } }));
  ok(c instanceof Response && c.status === 403 && !asked, '4c an email the person has not PROVEN (no confirmed flag) is never matched to a trial');
  const noDep = mk(); delete noDep.zipTrialOf;
  c = await G.authorizeReportCaller(req(), noDep);
  ok(c instanceof Response && c.status === 403, '4d callers that do not supply the lookup (every existing test) behave exactly as before');
  c = await G.authorizeReportCaller(req(), mk({ isAdmin: async () => true }));
  ok(c.kind === 'admin', '4e an admin is still an admin');
  c = await G.authorizeReportCaller(req(), mk({ trialOf: async () => ({ status: 'active', credits_used: 0, credits_remaining: 100, expired: false }) }));
  ok(c.kind === 'trial', '4f a brokerage trial member is still a brokerage trial member (the 10-report trial is only asked when there is no brokerage trial)');
}

// ---- 5. the ZIP lock and the credit rule on the report path ------------------------------------------------------------------
const NOW = new Date('2026-11-29T12:00:00Z');
const proj = (k, x = {}) => ({ source_key: k, registry_id: 'fam-a', record_kind: 'development', name: 'Ravenna Bridge Retrofit', type: 'Utility', type_raw: null, status: 'Approved', stage: 'Advertised', developer: null, size: null, investment: null, submitted_at: '2026-09-24', date_kind: 'issued', address: '005 King', source_ref: 'https://example.gov/r/1', ...x });
function repFakes(state, over = {}) {
  const calls = [];
  const rec = (name, fn) => async (...a) => { calls.push(name); return fn(...a); };
  const deps = {
    now: () => NOW, attribution: { version: 1, attribution: { 'fam-a': 'Data: A' } },
    authenticate: async () => ({ email: 'Agent+t@Example.com', id: 'u1', confirmed: true }), isAdmin: async () => false, trialOf: async () => null,
    zipTrialOf: async () => ({ id: 'rid', zip: '97477', remaining: state.remaining }),
    zipTrialRunGet: rec('runGet', async (id, h) => state.runs.get(h) ?? null),
    zipTrialConsume: rec('consume', async (id, zip, h, body) => {
      if (state.runs.has(h)) return { replayed: true, body: state.runs.get(h), reports_remaining: state.remaining };
      if (state.remaining <= 0) throw new T.TrialRefused('TRIAL_COMPLETE');
      state.runs.set(h, body); state.remaining -= 1; return { replayed: false, reports_remaining: state.remaining };
    }),
    geocode: rec('geocode', async (a) => ({ matchedAddress: a.toUpperCase(), lat: 44.04612, lng: -122.98123, zip: state.zip })),
    zipSupported: rec('zipSupported', async () => true),
    radius: rec('radius', async () => [{ source_key: 'k1', feature_id: 'pt:1', registry_id: 'fam-a', provenance: 'proven_stored_point', distance_mi: 0.31, geometry_type: 'Point', has_more: false }]),
    hydrate: rec('hydrate', async () => [proj('k1')]), ledger: rec('ledger', async () => []), events: rec('events', async () => []), health: rec('health', async () => []),
    issue: rec('issue', async () => { throw new Error('the brokerage issue function must never be called for a 10-report trial'); }),
    formRateClaim: rec('formRateClaim', async () => ({ allowed: true })),
    ...over,
  };
  return { deps, calls };
}
const ask = (deps, body) => post(REP.makeHandler(deps), body, { authorization: 'Bearer t' });
{
  const state = { remaining: 3, runs: new Map(), zip: '97477' };
  let f = repFakes(state);
  let r = await ask(f.deps, { address: '742 Evergreen Terrace, Springfield, OR 97477', view: 'customer' });
  ok(r.status === 200 && r.json.status === 'OK', '5a an approved trial member can make a report in their own ZIP', r.json);
  ok(r.json.charged === true && r.json.zip_trial.reports_remaining === 2 && state.remaining === 2, '5a a NEW report takes exactly one from the trial', r.json && r.json.zip_trial);
  ok(!f.calls.includes('issue') && !f.calls.includes('formRateClaim'), '5a the brokerage issue/credit path is never used');

  f = repFakes(state); r = await ask(f.deps, { address: '742 Evergreen Terrace, Springfield, OR 97477' });
  ok(r.status === 200 && r.json.replayed === true && r.json.charged === false && state.remaining === 2 && !f.calls.includes('consume') && !f.calls.includes('radius'), '5b the same property again is shown as stored: no recompute, no report used');

  f = repFakes(state); r = await ask(f.deps, { address: '742 EVERGREEN TERRACE, SPRINGFIELD, OR 97477' });
  ok(r.json.replayed === true && state.remaining === 2, '5b the same property typed in capitals is the same property');

  f = repFakes(state); r = await ask(f.deps, { address: '1 Other Street, Springfield, OR 97477' });
  ok(r.json.zip_trial.reports_remaining === 1 && state.remaining === 1, '5c a different property is a new report');
  f = repFakes(state); await ask(f.deps, { address: '2 Other Street, Springfield, OR 97477' });
  ok(state.remaining === 0, '5c the third report uses the last one');

  f = repFakes(state); r = await ask(f.deps, { address: '3 Other Street, Springfield, OR 97477' });
  ok(r.status === 403 && r.json.error === 'trial_complete' && !f.calls.includes('radius') && !f.calls.includes('consume'), '5d at 0 left a new report is refused (403) before any report work');
  f = repFakes(state); r = await ask(f.deps, { address: '742 Evergreen Terrace, Springfield, OR 97477' });
  ok(r.status === 200 && r.json.replayed === true && r.json.zip_trial.reports_remaining === 0, '5d at 0 left an earlier report can still be viewed');

  const other = { remaining: 3, runs: new Map(), zip: '10001' };
  f = repFakes(other); r = await ask(f.deps, { address: '350 5th Ave, New York, NY 10001' });
  ok(r.status === 403 && r.json.error === 'zip_not_in_trial' && r.json.zip === '10001' && other.remaining === 3 && !f.calls.includes('radius') && !f.calls.includes('consume'), '5e THE ZIP LOCK: an address in another ZIP is refused, uses no report, and no report work is done');

  const free = { remaining: 3, runs: new Map(), zip: '97477' };
  f = repFakes(free, { radius: async () => [], hydrate: async () => [] });
  r = await ask(f.deps, { address: '9 Empty Road, Springfield, OR 97477' });
  ok(r.status === 200 && r.json.charged === false && free.remaining === 3 && !f.calls.includes('consume'), '5f a report the credit rule does not charge ("No data ingested") uses none and stores nothing', r.json && r.json.credit);

  f = repFakes(free); r = await post(REP.makeHandler(f.deps), { action: 'list' }, { authorization: 'Bearer t' });
  ok(r.status === 403, '5g a trial has no saved list: the actions are refused');
  f = repFakes(free); r = await ask(f.deps, { address: '742 Evergreen Terrace, Springfield, OR 97477', view: 'internal' });
  ok(r.status === 403, '5g the internal view is refused');
  f = repFakes(free); r = await ask(f.deps, { address: '742 Evergreen Terrace, Springfield, OR 97477', extra: 1 });
  ok(r.status === 400, '5g unknown fields are refused');
  const gone = { remaining: 3, runs: new Map(), zip: '97477' };
  f = repFakes(gone, { zipTrialConsume: async () => { throw new T.TrialRefused('NOT_ENTITLED'); } });
  r = await ask(f.deps, { address: '77 Revoked Lane, Springfield, OR 97477' });
  ok(r.status === 403, '5h the database re-checks entitlement when it records the report: a trial revoked mid-request returns no report');
}

// ---- 6. structure ------------------------------------------------------------------------------------------------------------
{
  const sql = read('docs/trial-requests.sql'), tr = read('supabase/functions/_shared/trial-request.ts'), zt = read('supabase/functions/get-development-activity-report/zip-trial.ts');
  const lib = read('lib/trial-request.js'), cfg = read('supabase/config.toml');
  ok(/create unique index[^;]*trial_requests_email_normalized_key[^;]*email_normalized/i.test(sql), '6a a UNIQUE index on email_normalized');
  ok(/reports_remaining integer not null default public\.trial_report_count\(\)/.test(sql) && /\('reports_per_trial', 10\)/.test(sql), '6b the count is ONE config value (public.trial_config), and the column default reads it');
  const code = (t) => t.replace(/\/\/.*$/gm, '').replace(/'[^']*'/g, "''");
  ok(![zt, tr, read('supabase/functions/trial-request/handler.ts'), read('supabase/functions/trial-admin/handler.ts')].some((t) => /[=:<>(]\s*3\b/.test(code(t))), '6b no function code holds the number of trial reports (the only default in the code is the database\'s 10 in public.trial_config)');
  ok(/revoke all on public\.trial_config[^;]*from public, anon, authenticated/.test(sql) && /enable row level security/.test(sql) && !/grant (select|insert|update|delete)[^;]*to (anon|authenticated)/i.test(sql), '6c the tables are service-role only (RLS on, no grants)');
  ok(/for update/.test(sql.slice(sql.indexOf('function public.trial_consume'))) && /reports_remaining <= 0 then raise exception 'TRIAL_COMPLETE'/.test(sql), '6d trial_consume re-checks everything under a row lock before it subtracts');
  ok(/used_at is null and l\.expires_at > now\(\)/.test(sql) && /make_interval\(mins => p_minutes\)/.test(sql), '6e a link is single-use and expires');
  ok(!/zipTrialOf[\s\S]{0,200}confirmed === false/.test(read('supabase/functions/_shared/admin-gate.ts')) && /who\.user\.confirmed === true/.test(read('supabase/functions/_shared/admin-gate.ts')), '6f the gate matches a trial only for a CONFIRMED email');
  ok(!/issueBrokerageReport|deps\.issue\b|creditLedger/.test(zt), '6g the 10-report path never calls the brokerage snapshot/credit writer');
  ok(/\[functions\.trial-request\]\s*\nverify_jwt = false/.test(cfg) && /\[functions\.trial-admin\]\s*\nverify_jwt = true/.test(cfg), '6h config: the public form has no JWT gate (it defends itself); the admin function keeps it');
  ok(/"\$FN" = "trial-request"/.test(read('.github/workflows/deploy-edge-functions.yml')), '6h the deploy workflow ships trial-request without the gateway JWT check, like the other public function');
  ok(/data-trial-request/.test(read('development-activity.html')) && /data-trial-request/.test(read('development-activity-reports.html')), '6i the button is on both the Overview and the Development Reports pages');
  for (const p of ['development-activity.html', 'development-activity-reports.html']) {
    const h = read(p);
    ok(/script-src[^;]*https:\/\/challenges\.cloudflare\.com/.test(h) && /frame-src https:\/\/challenges\.cloudflare\.com/.test(h) && /lib\/trial-request\.js\?v=[0-9a-f]{8}/.test(h), '6j ' + p + ' allows Turnstile and loads the form script');
  }
  const { createHash } = await import('node:crypto');
  const key = createHash('sha256').update(readFileSync(new URL('../lib/trial-request.js', import.meta.url))).digest('hex').slice(0, 8);
  ok(read('development-activity.html').includes('lib/trial-request.js?v=' + key) && read('development-activity-reports.html').includes('lib/trial-request.js?v=' + key), '6j the script cache keys match the file (they are the first 8 hex of its sha256)');
  ok(/name="website"|name: 'website'/.test(lib) || /'trq-website'/.test(lib), '6k the form carries the honeypot field');
  ok(/trial_report_runs/.test(sql) && /primary key \(request_id, address_hash\)/.test(sql), '6l a reported property is recorded once per trial, so re-viewing never costs');
}

console.log('\n' + (n - bad) + ' / ' + n + ' passed');
process.exit(bad ? 1 : 0);
