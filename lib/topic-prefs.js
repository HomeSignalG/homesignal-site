// Pure topic-preference helpers — shared by shell.js (hydrate/paint) and unit tests.
(function () {
  const HS = (window.HS = window.HS || {});
  const TOPIC_PREF_CATS = ['gov', 'meetings', 'news', 'dev'];

  // Shell category <-> canonical stream. These three categories are DELIVERABLE:
  // their state now comes from public.my_alert_subscriptions, the same view the
  // digest resolves through, so the UI cannot show a topic as on while delivery
  // treats it as off. 'dev' has no delivery pipeline and stays an app-local pref.
  const CAT_TO_STREAM = { gov: 'notices', meetings: 'meetings', news: 'news' };
  const STREAM_TO_CAT = { notices: 'gov', meetings: 'meetings', news: 'news' };
  const DELIVERABLE_CATS = Object.keys(CAT_TO_STREAM);

  // Canonical rows -> the shell's per-category shape. Only origin='explicit'
  // counts: a follow_floor row is a pre-staged follow, never an email selection,
  // so showing it as a chosen topic would be the follow-is-consent error in the UI.
  // Order follows sort_order, which is the order the digest renders.
  function topicPrefsFromCanonicalRows(rows) {
    const prefs = {};
    (rows || [])
      .filter(r => r && r.origin === 'explicit' && STREAM_TO_CAT[r.stream])
      .slice()
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .forEach(r => {
        const cat = STREAM_TO_CAT[r.stream];
        if (!prefs[cat]) prefs[cat] = { topics: [], share_consent: false };
        if (prefs[cat].topics.indexOf(r.topic) < 0) prefs[cat].topics.push(r.topic);
      });
    return prefs;
  }

  // Canonical answer for the deliverable categories; app-local prefs supply only
  // 'dev'. Never the other way round -- a stale local cache must not be able to
  // add a deliverable topic the server does not have.
  function mergeCanonicalWithLocal(canonicalPrefs, localPrefs) {
    const out = {};
    DELIVERABLE_CATS.forEach(c => { if (canonicalPrefs && canonicalPrefs[c]) out[c] = canonicalPrefs[c]; });
    if (localPrefs && localPrefs.dev) out.dev = localPrefs.dev;
    return out;
  }

  // WHICH PLACE'S ROWS. Subscriptions are per (user, community) and delivery groups
  // by community, so the community is the right unit -- but resolving a ZIP to one
  // is a network call that can fail, and a failure must not render "no topics
  // selected" for a resident who has them (the UI-says-off/delivery-says-on
  // disagreement this model exists to end). So the id is a HINT, not the gate, and
  // the fallbacks are ordered by how directly each identifies the place.
  //
  // ⚠️ ZIP ALONE IS NOT ENOUGH, which is why it is second rather than first. Every
  // live community is a COUNTY with many ZIPs (Travis 85, Box Elder 18) while
  // users.zip_code holds exactly ONE of them -- the last one written. A resident who
  // signed up on 84302 and opens the Alerts page for 84312 is the same identity with
  // the same delivery, and a ZIP-equality read would show them nothing.
  function selectPlaceRows(rows, opts) {
    const all = Array.isArray(rows) ? rows : [];
    const communityId = opts && opts.communityId;
    const zip = String((opts && opts.zip) || '').trim();
    if (communityId) {
      const byId = all.filter(r => r && r.community_id === communityId);
      if (byId.length) return byId;
    }
    if (/^\d{5}$/.test(zip)) {
      const byZip = all.filter(r => r && String(r.zip_code || '').trim() === zip);
      if (byZip.length) return byZip;
    }
    // One place on file: no ambiguity to resolve.
    const ids = [];
    all.forEach(r => { if (r && r.community_id && ids.indexOf(r.community_id) < 0) ids.push(r.community_id); });
    if (ids.length === 1) return all;
    // Several places and none identified. Showing one of them would attribute
    // another place's selections to this page -- worse than showing none.
    return [];
  }

  // APP-ONLY PICKS THAT NO SUBSCRIPTION BACKS. app_topic_prefs rows for the three deliverable
  // categories are not delivery (mergeCanonicalWithLocal ignores them), so a resident whose
  // save wrote the picks but never the subscription (the pre-2026-11-27 order, or a ZIP with no
  // community at the time) sees topics that were never active. This only FINDS them; it writes
  // nothing and never decides consent. The resident finishes them with one click (shell.js
  // HS.finishPendingAlerts), which runs the normal signup_complete path.
  //   localRows  app_topic_prefs rows [{category, topics, share_consent}]
  //   placeRows  the resident's rows on THIS ZIP's community (my_alert_subscriptions)
  //   offered    {gov:[...], meetings:[...], news:[...]} what this ZIP offers, word for word
  // Returns {cat: {topics, share_consent}} or null. null when the resident already has an
  // explicit subscription on this place (no prompt), or nothing pending. City picks
  // ("<communityId>|<topic>") are never offered here, and a topic the ZIP does not offer is
  // dropped (the database would refuse it).
  function pendingPicks(localRows, placeRows, offered) {
    const hasSub = (placeRows || []).some(r => r && r.origin === 'explicit' && STREAM_TO_CAT[r.stream]);
    if (hasSub) return null;
    const out = {};
    (localRows || []).forEach(row => {
      if (!row || DELIVERABLE_CATS.indexOf(row.category) < 0 || !Array.isArray(row.topics)) return;
      const allowed = (offered && offered[row.category]) || [];
      const topics = row.topics.filter(t => typeof t === 'string' && t.indexOf('|') < 0 && allowed.indexOf(t) > -1);
      if (topics.length) out[row.category] = { topics: topics, share_consent: !!row.share_consent };
    });
    return Object.keys(out).length ? out : null;
  }

  // WHAT A SAVE MAY SAY. "You will be alerted" is a promise of delivery, and the page can verify
  // delivery for exactly one thing: Upcoming Meetings in a community that has stored meetings
  // (meetingCoverage 'has_meetings' or 'no_meetings'). Government Notices and Local News have no
  // such evidence on the page, and meetings in a community with none are unverified too, so those
  // never get the promise. counts = {gov:n, meetings:n, news:n}; meetingsState = meetingCoverage's
  // state for the ZIP (or null/'unavailable').
  function savedMessage(counts, meetingsState) {
    const c = counts || {};
    const verified = meetingsState === 'has_meetings' || meetingsState === 'no_meetings';
    const m = verified ? (c.meetings || 0) : 0;
    const rest = ((c.gov || 0) + (c.news || 0) + (verified ? 0 : (c.meetings || 0)));
    const noun = n => n + ' Upcoming Meetings topic' + (n === 1 ? '' : 's');
    const NOTE = 'Alerts start only if verified coverage is added.';
    if (m && !rest) return { heading: 'Alerts saved', text: 'Saved. You will be alerted about ' + noun(m) + '.' };
    if (m && rest) return { heading: 'Saved', text: 'Saved. You will be alerted about ' + noun(m) + '. Alerts for the other topics start only if verified coverage is added.' };
    return { heading: 'Saved', text: 'Saved. ' + NOTE };
  }

  function topicPrefsFromRows(rows) {
    const prefs = {};
    (rows || []).forEach(row => {
      if (!row || !row.category) return;
      prefs[row.category] = {
        topics: Array.isArray(row.topics) ? row.topics.slice() : [],
        share_consent: !!row.share_consent
      };
    });
    return prefs;
  }

  function hydrateSignedInPrefs(serverRows) {
    return topicPrefsFromRows(serverRows);
  }

  function hydrateSignedInFailure() {
    return {};
  }

  function hydrateAnonymousPrefs(localPrefs) {
    return localPrefs && typeof localPrefs === 'object' && !Array.isArray(localPrefs) ? localPrefs : {};
  }

  function topicCount(prefs, category) {
    const pref = prefs && prefs[category];
    return pref && Array.isArray(pref.topics) ? pref.topics.length : 0;
  }

  // Local-News topic filter (Phase B). Pure so it is unit-testable off-DOM.
  // Semantics (per spec):
  //   * no saved selection (empty/falsy follows) -> show ALL Local News;
  //   * with a selection -> show a story when story.subtopics overlaps any selected
  //     canonical topic label (a multi-subtopic story appears if ANY selected matches);
  //   * untagged stories are hidden ONLY when a filter is applied (no overlap possible).
  // Canonical topic strings are compared verbatim — no second vocabulary.
  function filterNewsByTopics(items, follows) {
    const list = Array.isArray(items) ? items : [];
    if (!Array.isArray(follows) || follows.length === 0) return list.slice();
    const wanted = follows;
    return list.filter(function (it) {
      const subs = it && Array.isArray(it.subtopics) ? it.subtopics : [];
      for (let i = 0; i < subs.length; i++) {
        if (wanted.indexOf(subs[i]) !== -1) return true;
      }
      return false;
    });
  }

  // The saved News-tier follows for the current user, from hydrated topicPrefs.
  // Empty/absent -> [] (which filterNewsByTopics treats as "show all").
  function newsFollows(topicPrefs) {
    const pref = topicPrefs && topicPrefs.news;
    return pref && Array.isArray(pref.topics) ? pref.topics.slice() : [];
  }

  // Decision tree mirrored by shell.js::hydrateTopicPrefs (tested without DOM/Supabase).
  function resolveHydrate(opts) {
    const authenticated = !!(opts && opts.authenticated);
    if (!authenticated) return hydrateAnonymousPrefs(opts && opts.localPrefs);
    if (opts && opts.serverError) return hydrateSignedInFailure();
    return hydrateSignedInPrefs(opts && opts.serverRows);
  }

  // ---- SEVERAL GOVERNMENTS ON ONE ZIP (option 3, 2026-10-18) -------------------------
  // A pick for the chain root stays a plain label (every existing selection and cache is
  // unchanged). A pick for another government covering the ZIP is "<communityId>|<topic>",
  // and is filed on that community, because delivery matches content per community.
  const PICK_SEP = '|';
  function pickKey(communityId, topic, rootId) {
    return communityId && communityId !== rootId ? communityId + PICK_SEP + topic : topic;
  }
  function splitPickKey(key, rootId) {
    const k = String(key || '');
    const i = k.indexOf(PICK_SEP);
    // a community id is a uuid; a plain label never starts with one
    if (i === 36 && /^[0-9a-f-]{36}$/i.test(k.slice(0, 36))) return { communityId: k.slice(0, 36), topic: k.slice(37) };
    return { communityId: rootId || null, topic: k };
  }
  // prefs -> { communityId: { notices: [...], meetings: [...], news: [...] } }
  function splitPicksByCommunity(prefs, rootId) {
    const out = {};
    if (rootId) out[rootId] = { notices: [], meetings: [], news: [] };
    Object.keys(CAT_TO_STREAM).forEach(cat => {
      const stream = CAT_TO_STREAM[cat];
      ((prefs && prefs[cat] && prefs[cat].topics) || []).forEach(k => {
        // news is never per city: it stays on the root whatever the key says
        const p = stream === 'news' ? { communityId: rootId, topic: String(k) } : splitPickKey(k, rootId);
        if (!p.communityId) return;
        const t = out[p.communityId] || (out[p.communityId] = { notices: [], meetings: [], news: [] });
        if (t[stream].indexOf(p.topic) < 0) t[stream].push(p.topic);
      });
    });
    return out;
  }
  function pickCount(t) {
    return t ? (t.notices || []).length + (t.meetings || []).length + (t.news || []).length : 0;
  }
  function hadSelection(list, communityId) {
    return Array.isArray(list) && list.indexOf(communityId) >= 0;
  }
  // canonical rows of the OTHER governments -> rows whose topic is the qualified key
  function qualifyBodyRows(rows, bodyIds) {
    const want = {};
    (bodyIds || []).forEach(id => { if (id) want[id] = 1; });
    return (Array.isArray(rows) ? rows : [])
      .filter(r => r && want[r.community_id] && (r.stream === 'notices' || r.stream === 'meetings'))
      .map(r => Object.assign({}, r, { topic: r.community_id + PICK_SEP + r.topic }));
  }
  function communitiesWithSelection(rows) {
    const ids = [];
    (rows || []).forEach(r => {
      if (r && r.origin === 'explicit' && r.community_id && ids.indexOf(r.community_id) < 0) ids.push(r.community_id);
    });
    return ids;
  }
  function pct(share) {
    const n = Math.round(Number(share) * 100);
    return n < 1 ? 'under 1%' : n + '%';
  }
  // zipGovernment -> picker groups for one stream, or null when the ZIP has one
  // government (the picker then renders exactly as before). Shares are LAND AREA.
  // The saved-home columns the add-your-home flow writes from a geocode match
  // (docs/app-properties-place.sql). Nothing is written unless Census was asked.
  function placeColumnsFor(m, nowIso) {
    if (!m || m.placeChecked !== true) return {};
    const g = m.place && /^\d{7}$/.test(String(m.place.geoid || '')) ? String(m.place.geoid) : null;
    return { place_geoid: g, place_checked_at: nowIso };
  }
  // Where the resident's own saved home in this ZIP lies, when it is known:
  // { placeGeoid: '5373465' } inside a city, { placeGeoid: null } outside any city.
  // null when no checked home is in the ZIP, or when two checked homes there disagree
  // (the picker then claims nothing about "your home").
  function homePlaceFor(properties, zip) {
    const homes = (properties || []).filter(p => p && !p.sample && String(p.zip || '') === String(zip || '')
      && p.place_checked_at);
    if (!homes.length) return null;
    const ids = homes.map(p => p.place_geoid || null);
    return ids.every(g => g === ids[0]) ? { placeGeoid: ids[0] } : null;
  }

  function topicGroupsFor(gov, stream, home) {
    if (!gov || !Array.isArray(gov.bodies) || gov.bodies.length < 2) return null;
    const noun = stream === 'notices' ? 'notices' : 'meetings';
    // The one government whose land holds the saved home: its city, or the county when
    // the home is outside every city. Only from the geocoder's answer, never guessed.
    let homeBody = null;
    if (home) {
      homeBody = home.placeGeoid
        ? gov.bodies.find(b => b.placeGeoid === home.placeGeoid && !(b.kind === 'county' && b.isRoot)) || null
        : gov.bodies.find(b => b.kind === 'county' && b.isRoot) || null;
    }
    return gov.bodies.map(b => {
      let note;
      if (b.kind === 'county' && b.isRoot) {
        note = 'County government for all of this ZIP'
          + (b.share != null && b.share > 0 ? ' · ' + pct(b.share) + ' of its land is outside any city' : '');
      } else {
        note = (b.share == null ? (b.measured ? 'Part of this ZIP' : 'Share of this ZIP not measured')
          : pct(b.share) + ' of this ZIP\'s land');
      }
      const labels = (b[stream] || []);
      if (!b.communityId || !labels.length) note += ' · HomeSignal is not reading this city\'s ' + noun + ' yet';
      if (b === homeBody) note = (home.placeGeoid ? 'Your home is in this city' : 'Your home is outside any city, so the county governs it') + ' · ' + note;
      return { name: b.name, note: note, home: b === homeBody,
               items: labels.map(t => ({ key: pickKey(b.communityId, t, gov.rootId), label: t })) };
    });
  }

  HS.topicPrefsUtil = {
    pickKey,
    splitPickKey,
    splitPicksByCommunity,
    pickCount,
    hadSelection,
    qualifyBodyRows,
    communitiesWithSelection,
    topicGroupsFor,
    placeColumnsFor,
    homePlaceFor,
    TOPIC_PREF_CATS,
    CAT_TO_STREAM,
    STREAM_TO_CAT,
    DELIVERABLE_CATS,
    topicPrefsFromCanonicalRows,
    selectPlaceRows,
    pendingPicks,
    savedMessage,
    mergeCanonicalWithLocal,
    topicPrefsFromRows,
    hydrateSignedInPrefs,
    hydrateSignedInFailure,
    hydrateAnonymousPrefs,
    topicCount,
    resolveHydrate,
    filterNewsByTopics,
    newsFollows
  };
})();
