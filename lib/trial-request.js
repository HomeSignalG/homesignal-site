// "Request a 10-Report Trial" — the form on the Report Overview and Development Reports pages (docs/trial-requests.sql).
//
// Any element with the attribute data-trial-request opens the form; the click is delegated, so a button inside a page template (the Overview page
// is drawn by shell.js after load) works without any wiring. The form posts to the trial-request function; this file decides nothing:
//   * the honeypot field ("website") is hidden from people; a bot that fills it is told it worked and nothing is saved (server side);
//   * Cloudflare Turnstile is the bot check. With no site key set below the form does not open for submission, because the server also refuses
//     any request without a passing Turnstile answer (it fails closed);
//   * the database enforces one trial per person (the normalized email), disposable inboxes, the rate limit and the count (public.trial_config).
//
// The page that includes this file must allow Cloudflare in its Content-Security-Policy: script-src and frame-src https://challenges.cloudflare.com.
//
// SETUP, once: put your Turnstile SITE key (public) in TURNSTILE_SITE_KEY, and set the secret key as the function secret TURNSTILE_SECRET_KEY.
(function () {
  'use strict';
  var TURNSTILE_SITE_KEY = '';   // Cloudflare Turnstile site key (public by design). Empty = the form shows "not open yet".
  var TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var cfg = { url: '', anon: '' };

  var MESSAGES = {
    ok: "Thanks! We'll check your zip code and reply within 1 business day.",
    duplicate: 'A trial was already requested for this email.',
    disposable_email: 'Please use a work or personal email address. Temporary inboxes are not accepted.',
    rate_limited: 'Too many requests from this connection. Please try again in an hour.',
    bot_check_failed: 'Please complete the check below, then press Send again.',
    email: 'Enter a valid email address.',
    zip: 'Enter a 5-digit zip code.',
    report_type: 'Choose a report type.',
    generic: 'We could not send your request just now. Try again in a minute.',
    closed: 'Trial requests are not open yet. Please check back soon.'
  };

  function base() {
    var c = window.TRIAL_REQUEST_CONFIG || {};
    var h = window.HS_CONFIG || {};
    return { url: cfg.url || c.url || h.SUPABASE_URL || '', anon: cfg.anon || c.anon || h.SUPABASE_ANON_KEY || '' };
  }
  function fn() { return base().url.replace(/\/+$/, '') + '/functions/v1/trial-request'; }

  var CSS = '' +
    '.trq-btn{font:inherit;font-size:14.5px;font-weight:600;background:var(--accent,#1a7f4b);color:#fff;border:0;border-radius:8px;padding:11px 18px;cursor:pointer;min-height:44px}' +
    '.trq-btn[disabled]{opacity:.6;cursor:default}' +
    '.trq-back{position:fixed;inset:0;z-index:2000;background:rgba(15,20,25,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:5vh 16px}' +
    '.trq-back[hidden]{display:none}' +
    '.trq{background:var(--panel,#fff);color:var(--text,#16202a);border:1px solid var(--line,#d8dee4);border-radius:12px;width:min(480px,100%);padding:20px 20px 18px;box-shadow:0 18px 50px rgba(0,0,0,.28)}' +
    '.trq h2{margin:0 0 4px;font-size:20px}.trq p{margin:0 0 12px;font-size:14px;color:var(--muted,#5a6772)}' +
    '.trq label{display:block;font-size:13.5px;font-weight:600;margin:10px 0 4px}.trq .opt{font-weight:400;color:var(--muted,#5a6772)}' +
    '.trq input,.trq select,.trq textarea{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 10px;border:1px solid var(--line,#c7ced6);border-radius:8px;background:var(--bg,#fff);color:inherit}' +
    '.trq textarea{min-height:70px;resize:vertical}' +
    '.trq .trq-hp{position:absolute!important;left:-10000px!important;top:auto;width:1px;height:1px;overflow:hidden}' +
    '.trq .trq-row{display:flex;gap:10px;margin-top:14px;align-items:center;flex-wrap:wrap}' +
    '.trq .trq-x{font:inherit;background:none;border:0;color:var(--muted,#5a6772);cursor:pointer;padding:9px 6px;text-decoration:underline}' +
    '.trq .trq-msg{margin:12px 0 0;font-size:14px}.trq .trq-msg.err{color:var(--red,#b3261e)}.trq .trq-msg.good{color:var(--green,#1a7f4b)}' +
    '.trq .trq-ts{margin-top:12px;min-height:65px}';

  var dlg = null, widgetId = null, sending = false, lastFocus = null;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function field(id, label, input, optional) {
    var l = el('label', { 'for': id, text: label });
    if (optional) l.appendChild(el('span', { 'class': 'opt', text: ' (optional)' }));
    return [l, input];
  }

  function build() {
    if (dlg) return dlg;
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    var form = el('form', { id: 'trq-form', novalidate: '' });
    var email = el('input', { id: 'trq-email', type: 'email', autocomplete: 'email', maxlength: '254', required: '' });
    var zip = el('input', { id: 'trq-zip', type: 'text', inputmode: 'numeric', pattern: '[0-9]{5}', maxlength: '5', autocomplete: 'postal-code', required: '' });
    var type = el('select', { id: 'trq-type', required: '' });
    [['overview', 'Overview'], ['development', 'Development'], ['both', 'Both']].forEach(function (o) { type.appendChild(el('option', { value: o[0], text: o[1] })); });
    var name = el('input', { id: 'trq-name', type: 'text', autocomplete: 'name', maxlength: '120' });
    var company = el('input', { id: 'trq-company', type: 'text', autocomplete: 'organization', maxlength: '160' });
    var use = el('textarea', { id: 'trq-use', maxlength: '500' });
    // the honeypot: out of sight, out of the tab order, and told to autofill nothing. A person never fills it.
    var hp = el('div', { 'class': 'trq-hp', 'aria-hidden': 'true' }, [
      el('label', { 'for': 'trq-website', text: 'Leave this field empty' }),
      el('input', { id: 'trq-website', type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off' })
    ]);
    var ts = el('div', { 'class': 'trq-ts', id: 'trq-ts' });
    var msg = el('p', { 'class': 'trq-msg', id: 'trq-msg', role: 'status', 'aria-live': 'polite' });
    var send = el('button', { type: 'submit', 'class': 'trq-btn', id: 'trq-send', text: 'Send request' });
    var cancel = el('button', { type: 'button', 'class': 'trq-x', id: 'trq-cancel', text: 'Close' });
    [].concat(field('trq-email', 'Email', email), field('trq-zip', 'Zip code', zip), field('trq-type', 'Report type', type),
      field('trq-name', 'Name', name, true), field('trq-company', 'Company', company, true), field('trq-use', 'What are you using this for?', use, true))
      .forEach(function (n) { form.appendChild(n); });
    form.appendChild(hp); form.appendChild(ts); form.appendChild(msg);
    form.appendChild(el('div', { 'class': 'trq-row' }, [send, cancel]));
    var box = el('div', { 'class': 'trq', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'trq-h' }, [
      el('h2', { id: 'trq-h', text: 'Request a 10-Report Trial' }),
      el('p', { text: 'Tell us where you work. We check that zip code, then email you.' }), form
    ]);
    dlg = el('div', { 'class': 'trq-back', id: 'trq-back', hidden: '' }, [box]);
    document.body.appendChild(dlg);
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    cancel.addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dlg && !dlg.hidden) close(); });
    return dlg;
  }

  function say(text, cls) { var m = document.getElementById('trq-msg'); m.textContent = text || ''; m.className = 'trq-msg' + (cls ? ' ' + cls : ''); }
  function value(id) { return (document.getElementById(id).value || '').trim(); }

  function loadTurnstile(cb) {
    if (window.turnstile) { cb(); return; }
    var s = document.querySelector('script[data-trq-ts]');
    if (!s) { s = document.createElement('script'); s.src = TURNSTILE_SRC; s.async = true; s.defer = true; s.setAttribute('data-trq-ts', '1'); document.head.appendChild(s); }
    s.addEventListener('load', cb); s.addEventListener('error', function () { say(MESSAGES.generic, 'err'); });
  }
  function renderWidget() {
    if (widgetId !== null || !TURNSTILE_SITE_KEY) return;
    loadTurnstile(function () {
      if (widgetId !== null || !window.turnstile) return;
      widgetId = window.turnstile.render('#trq-ts', { sitekey: TURNSTILE_SITE_KEY, theme: 'auto' });
    });
  }

  function open() {
    build();
    lastFocus = document.activeElement;
    dlg.hidden = false;
    say('', '');
    document.getElementById('trq-send').disabled = false;
    if (!TURNSTILE_SITE_KEY) { say(MESSAGES.closed, 'err'); document.getElementById('trq-send').disabled = true; }
    else renderWidget();
    document.getElementById('trq-email').focus();
  }
  function close() { if (dlg) dlg.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  async function submit() {
    if (sending) return;
    var email = value('trq-email'), zip = value('trq-zip');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(MESSAGES.email, 'err'); return; }
    if (!/^[0-9]{5}$/.test(zip)) { say(MESSAGES.zip, 'err'); return; }
    var token = window.turnstile && widgetId !== null ? window.turnstile.getResponse(widgetId) : '';
    if (!token) { say(MESSAGES.bot_check_failed, 'err'); return; }
    sending = true; document.getElementById('trq-send').disabled = true; say('Sending…', '');
    var res = null, body = null;
    try {
      res = await fetch(fn(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': base().anon },
        body: JSON.stringify({
          action: 'submit', email: email, zip: zip, report_type: value('trq-type'), name: value('trq-name'), company: value('trq-company'),
          use_case: value('trq-use'), website: document.getElementById('trq-website').value, turnstile_token: token
        })
      });
      body = await res.json().catch(function () { return null; });
    } catch (e) { res = null; }
    sending = false;
    if (res && res.status === 200 && body && body.status === 'OK') {
      say(MESSAGES.ok, 'good');
      document.getElementById('trq-send').disabled = true;
      return;
    }
    if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId); // a Turnstile answer works once
    document.getElementById('trq-send').disabled = false;
    var code = body && body.error;
    if (res && res.status === 409 && code === 'duplicate') { say(MESSAGES.duplicate, 'err'); return; }
    if (res && res.status === 429) { say(MESSAGES.rate_limited, 'err'); return; }
    if (res && res.status === 400 && code === 'disposable_email') { say(MESSAGES.disposable_email, 'err'); return; }
    if (res && res.status === 400 && code === 'bot_check_failed') { say(MESSAGES.bot_check_failed, 'err'); return; }
    if (res && res.status === 400 && body && MESSAGES[body.detail]) { say(MESSAGES[body.detail], 'err'); return; }
    say(MESSAGES.generic, 'err');
  }

  /** The signed-in person's own trial, for the page to show "2 reports left": { status, email_verified, zip_code, reports_remaining, report_type } or null. */
  async function status(accessToken) {
    try {
      var r = await fetch(fn(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': base().anon, 'Authorization': 'Bearer ' + accessToken },
        body: JSON.stringify({ action: 'status' })
      });
      var b = await r.json().catch(function () { return null; });
      return r.status === 200 && b && b.status === 'OK' ? { ok: true, trial: b.trial || null } : { ok: false, trial: null };
    } catch (e) { return { ok: false, trial: null }; }
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-trial-request]') : null;
    if (t) { e.preventDefault(); open(); }
  });

  window.TrialRequest = {
    configure: function (o) { if (o && o.url) cfg.url = o.url; if (o && o.anon) cfg.anon = o.anon; },
    open: open, status: status
  };
})();
