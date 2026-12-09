/* Acquisition Dashboard · Tab 2 load order and the Feed Inventory refresh (2026-12-05).
   Two small, pure pieces of control flow; neither reads or decides any data.

   1) HS.acqTab2Load.run(steps)  Tab 2 used to start four heavy reads at once (hs_subscriber_zip_health,
      hs_feed_inventory_summary, hs_feed_inventory_live, hs_zip_behavior). Each takes seconds of database time and the signed-in
      role stops a statement at 8 s, so together they timed each other out (measured 2026-12-05: all four 500 at 8.1-8.5 s on one load).
      run() starts the steps IN ORDER and starts the next one only when the previous one has answered or failed, or after maxWaitMs
      so a hung read can never hold the page. A newer run() supersedes an older one (the dashboard re-renders on every auth change).

   2) HS.acqTab2Load.feedPoller(opts)  the Feed Inventory card refreshed every 60 s and ignored a failed read, so a read that
      always timed out was retried every minute, forever, and the card said nothing. The poller pauses itself on the first failed
      read, keeps the last good rows on screen, and reports a visible note (when it failed, why, when the data on screen is from)
      with a Retry that re-arms the timer only after a read succeeds. */
(function () {
  'use strict';
  var HS = (typeof window !== 'undefined') ? (window.HS = window.HS || {}) : (globalThis.HS = globalThis.HS || {});

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  var STEP_CAP_MS = 12000;   // one read is stopped by the database at 8 s; this only bounds a read that never answers
  var generation = 0;

  function waitFor(p, cap, setT, clearT) {
    if (!p || typeof p.then !== 'function') return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      var t = setT(function () { if (!done) { done = true; resolve(); } }, cap);
      var fin = function () { if (!done) { done = true; clearT(t); resolve(); } };
      p.then(fin, fin);
    });
  }

  // steps: [{ name, start() -> Promise | undefined }]. Resolves to the list of step names that were started, in order.
  function run(steps, opts) {
    opts = opts || {};
    var cap = opts.maxWaitMs != null ? opts.maxWaitMs : STEP_CAP_MS;
    var setT = opts.setTimeout || setTimeout, clearT = opts.clearTimeout || clearTimeout;
    var mine = ++generation, started = [], i = 0;
    function next() {
      if (mine !== generation || i >= steps.length) return Promise.resolve(started);
      var s = steps[i++], p = null;
      started.push(s.name);
      try { p = s.start(); } catch (e) { p = null; }
      return waitFor(p, cap, setT, clearT).then(next);
    }
    return next();
  }

  // ---- Feed Inventory refresh ----
  // opts: read() -> Promise<{data,error}>, render(rows), note(state), intervalMs, now(), setInterval, clearInterval.
  function feedPoller(opts) {
    var every = opts.intervalMs || 60000, now = opts.now || Date.now;
    var setI = opts.setInterval || setInterval, clearI = opts.clearInterval || clearInterval;
    var timer = null;
    var st = { lastGoodAt: null, failedAt: null, message: '', paused: false, inFlight: false, requests: 0 };
    function arm() { if (!timer) timer = setI(function () { refresh(); }, every); }
    function disarm() { if (timer) { clearI(timer); timer = null; } }
    function view() { return { lastGoodAt: st.lastGoodAt, failedAt: st.failedAt, message: st.message, paused: st.paused }; }
    function refresh() {
      if (st.inFlight) return Promise.resolve(view());
      st.inFlight = true; st.requests++;
      return Promise.resolve().then(opts.read).then(function (r) {
        if (!r || r.error) throw new Error((r && r.error && r.error.message) || 'no answer');
        opts.render(r.data || []);
        st.lastGoodAt = now(); st.failedAt = null; st.message = ''; st.paused = false;
        arm();
      }).then(null, function (e) {
        st.failedAt = now(); st.message = String((e && e.message) || e); st.paused = true;
        disarm();
      }).then(function () {
        st.inFlight = false;
        try { opts.note(view()); } catch (e) { /* a note that cannot draw must not break the refresh */ }
        return view();
      });
    }
    return { start: refresh, retry: refresh, state: view, isArmed: function () { return !!timer; }, stop: disarm };
  }

  // The note shown on the card. '' when the last read succeeded. Never hides the error: it says what failed, when, and how old the rows on screen are.
  function feedNote(state, fmt) {
    if (!state || !state.failedAt) return '';
    var f = fmt || function (t) { return new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
    var why = state.message ? ' (' + esc(state.message) + ')' : '';
    var shown = state.lastGoodAt ? 'The rows below are from ' + esc(f(state.lastGoodAt)) + ' and may be out of date.' : 'No rows have loaded yet.';
    return '<strong>Feed inventory is not updating.</strong> The read failed at ' + esc(f(state.failedAt)) + why + '. ' + shown +
      ' Auto-refresh is paused. <button type="button" id="feed-inv-retry" class="winbtn">Retry now</button>';
  }

  HS.acqTab2Load = { run: run, feedPoller: feedPoller, feedNote: feedNote, STEP_CAP_MS: STEP_CAP_MS };
})();
