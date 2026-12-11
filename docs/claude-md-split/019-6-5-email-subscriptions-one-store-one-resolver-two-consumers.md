<!-- CLAUDE.md lines 1497-1793 -->
## 6.5 EMAIL SUBSCRIPTIONS: ONE STORE, ONE RESOLVER, TWO CONSUMERS ⚖️ FOUNDER-APPROVED (2026-09-21)

**`public.user_subscriptions` is the ONE mutable subscription store.** Grain
`(user_id, community_id, stream, topic)`, plus `origin` and `sort_order`, with
`pipeline_type` GENERATED and `(stream, topic)` foreign-keyed to
`public.alert_topic_catalog`. One resolver — `public.alert_subscription_state.subscribed`
/ `public.is_subscribed()`. Two consumers that BOTH read it: `public.digest_recipients`
(delivery, `homesignal-ingest/digest.py::_recipients`) and `public.my_alert_subscriptions`
(the UI, `shell.js::hydrateTopicPrefs`). **UI = DELIVERY is the contract**: the page cannot
show a topic as on while the digest treats it as off, because there is no second answer to
disagree with.

SQL of record: `docs/alert-subscription-canonical-a1.sql` … `-a12.sql`, plus
`docs/alert-subscription-canonical-CURRENT-STATE.sql` — a dated **read-back** from
`pg_get_viewdef` / `pg_get_functiondef`, not a hand-written copy. **Read CURRENT-STATE
before touching any of it.** Since 2026-09-25 each quoted definition in it carries its
production md5, so the read-back can be checked rather than trusted.

**Five streams, and notices/meetings NEVER collapse** — `notices | meetings | news |
global | emerging` (six since A12 below, which added `maps`). The predecessor unique key was
`(user_id, community_id, pipeline_type, topic)` and notices+meetings share
`pipeline_type='government_notice'`, so **one of the two selections was silently
overwritten**. That is why the migration moved 120 → 155 rows: **+35 recovered meetings
selections**, per-stream before→after otherwise identical, fingerprint
`fb43a08716a1a8d73072dea830b79088` unchanged.

- ⚖️ **FOLLOWING IS NOT ENROLLMENT** (founder contract A). `origin='follow_floor'` is a
  pre-staged follow and is **never** `subscribed`; only `origin='explicit'` is a selection.
  ⛔ **Never infer consent from a follow, a subscription row, an account, a ZIP, an email
  address, or an existing follow-floor row.**
- ⚖️ **`alert_email_consent` is modelled SEPARATELY from `marketing_consent`** (founder
  contract F) and is what delivery gates on. No legal conclusion is drawn from the split.
- **Per-place unsubscribe is preserved** (contract G): `users` is keyed
  `(email, community_id)`, so one place stopping never stops another.

### A12 — A SIXTH STREAM, `maps`: "What is changing in my zip code?" ⚖️ FOUNDER (2026-09-25) — ✅ APPLIED 2026-09-25

A button on Map 1 (`homesignalmap.html`, ZIP mode) signs a resident up for **email copies of
the Bluesky MAPS posts about that ZIP**. Approved plan: *"Add MAPS as a new type in the
existing subscription system rather than building a separate signup."* So it is a stream in
the one store, written by the one additive writer — `docs/alert-subscription-canonical-a12.sql`.
✅ **APPLIED 2026-09-25 on the founder's "go"**, with its delivery half. Ledger:
`20260925231226 alert_subscription_canonical_a12_maps_stream` and
`20260925231403 maps_email_delivery` (homesignal-ingest), each through `apply_migration` from
the committed file.
- **No DDL dry run touched production (§7.11).** Instead the pg suite's fixture was first proved
  to BE production for everything the two files touch: all **20** fingerprints it carries
  (function bodies, views, constraints, the generated expression, the unique index, the
  trigger) matched production byte for byte. So CI's 25 checks and 12 killed mutations are a
  result about production, not about a stand-in.
- **After:** production equals that replica with both files applied, on all **24** fingerprints
  (combined md5 `3551a7571400fa623a04e5c941f624e0` on both sides). `user_subscriptions` is
  still 155 rows with an unchanged row fingerprint; `users` is 13 with an unchanged consent
  fingerprint; the catalog gained exactly its one `maps` row; `maps_zip_scope_trigger` = 1.
- **Today's callers still work:** a live call with the six named arguments the site sends
  today resolved to the new writer and stopped at its first check (no JWT), before any write.
- `CURRENT-STATE.sql` was re-read the same day; every quoted definition is md5-equal to
  production.
- ✅ **The email half went live on 2026-09-26, before this button existed.** Ingest #600 merged
  (`cc0d2dd`), then `deploy-edge-function.yml` (run `36249476811`, which checks out `ref: main`)
  deployed `confirm-alerts`. Read back with `get_edge_function`: **version 3**, updated
  2026-09-26 14:43:54Z, and its source has the approved MAPS wording and the claim's `streams`
  field. So the confirmation email knows about MAPS before anyone can press the button. The
  version it replaced (v2) was also safe: it ignored the `streams` column.
- ✅ **The button went live on 2026-09-26, measured on the live site.** #1352 merged on the
  founder's "go merge" (`a584ce3`), and `pages` run `36252240912` deployed it at 15:33:53Z.
  The session sandbox cannot reach homesignal.net (the proxy refuses it, and so does
  WebFetch), so the live files were fetched through `pg_net` (requests 22617 and 22618, both
  HTTP 200): `homesignalmap.html` 327,194 bytes, md5 `45c569816f16d9363140a95ec0d1e4bf`, and
  `shell.js?v=d5a2b311` 124,136 bytes, md5 `29616dfc2269c4b1506f65e99af9014c`. Both are
  byte-identical to `a584ce3`.
  - ⚠️ **A live verifier started by the same push can pass against the OLD deploy.**
    `verify-property-page`, `verify-alerts-page`, `verify-representative-zips` and
    `verify-communities` read https://homesignal.net and start on the same push as `pages`.
    On `a584ce3` the first two finished at 15:32:36 and 15:32:50, more than a minute before
    the deploy landed, and the third ran across it. So those three greens said nothing about
    the new code. **Compare a live verifier's finish time with the deploy time before
    counting it.** `verify-map1-card-grain` is not affected: on a push it serves the
    checked-out tree over localhost.
  - `verify-communities` also started first, but its walk ran from 15:32:14 to 16:01:11, so
    only the first 1m39s of 29 minutes came before the deploy. It passed: **12,722**
    materialized pages checked on https://homesignal.net, **0** failed, **0** cross-state
    ZIP violations (run `36252240925`).
  - After the deploy, the three were dispatched again from `main`, with
    `verify-map1-card-grain` also pointed at the live site (`site_base`):
    `verify-property-page` run `36252815834` ✅, `verify-alerts-page` run `36252814629` ✅,
    `verify-representative-zips` run `36252813295` ✅, `verify-map1-card-grain` run
    `36252817410` ✅. The card-grain run's one LATENT line (TxDOT rows repeated past the
    12-row cap) is identical in the 2026-09-25 run, before #1352.
  - Not fixed here: making these verifiers wait for the deploy (for example, triggering them
    when `pages` completes) changes four workflows and belongs in its own PR.

- 🔑 **A `maps` selection is filed on the ZIP's OWN community row, not the chain root.** Every
  other stream anchors at the root (§ "Signup wiring restored", DECISIONS.md 2026-07-16); a MAPS
  post is about exactly one ZIP (`social_posts.zip`), so a root anchor could never be matched to a
  post. The database refuses it (`user_subscriptions_maps_zip_scoped`), and the integrity view
  reports that guard (`maps_zip_scope_trigger` MUST be 1). Filing per ZIP also means one email
  can follow several ZIPs in one county — each is its own identity, its own unsubscribe.
- **Alert consent only.** `enable_area_email_alerts` gained `p_marketing_consent` (default
  `true` = every existing caller unchanged); Map 1 passes `false` (contract F). A false tap
  never REVOKES marketing consent given elsewhere. It also records the first-touch referral.
- **Nothing is written on the county identity** — no follow floor, no reconcile-to-exact
  `signup_complete`. The ZIP is saved to My Places by `persistCommunityFollow`, which is also
  what keeps a brand-new resident out of the non-dismissible onboarding overlay.
- The sign-in resumes the sign-up after the 6-digit code (`HS.requireAuth(label, afterAuth)`);
  every other open of the sign-in clears the pending action, so it can never fire on a later,
  unrelated sign-in.
- **The Alerts page's "Save alerts" resumes the same way (2026-09-26).** The MAPS confirmation
  email links "Sign up for those alerts" to `alerts.html?zip=<ZIP>`. A resident who opened it
  signed out met two faults, both found by `test/alerts-save-topics.browser.test.mjs`:
  - **The sign-in opened BEHIND the topic picker and could not be clicked.** Every overlay has
    `z-index:100`, so the later one in `partials/shell.html` paints on top, and the picker
    comes after the sign-in. `HS.openAuth` now moves the sign-in to the end of its parent,
    so it is always above whatever asked for it.
  - **A verified code dropped the save.** `saveTopics` called `requireAuth` with nothing to
    resume, so the page went to `location.pathname`, losing `?zip=` and the ticked topics.
    It now resumes itself (`HS.requireAuth('save-topics', HS.saveTopics)`): the picks are
    still in the open picker, and the save lands on the page's ZIP.
  - The test drives it signed out in Chromium and checks the save (`signup_complete` once, on
    97702's government community, with the ticked topic, after the code), the unchanged URL,
    and the "saved" message. Both halves were broken on purpose and each was caught.
  - ✅ **LIVE 2026-09-26 22:13Z** (`pages` run `36275409104`, `554c9d2`, the #1366 merge).
    Fetched through `pg_net` 30 seconds later (requests 24237–24239, all HTTP 200):
    `alerts.html` 20,154 bytes, md5 `636d6c55…`, linking `shell.js?v=9d7b871e`; that
    `shell.js` 125,076 bytes, md5 `45badcc7…`, carrying both fixes; `homesignalmap.html`
    328,157 bytes, md5 `fc69d8e4…`. All three are byte-identical to `554c9d2`.
- Pinned: `test/maps-zip-email.test.mjs` (site contract) and `test/maps_zip_email_pg/`
  (the SQL against a disposable Postgres 17, every prohibited mutation killed). **Two
  workflows, split by repo** — the `check-alert-subscription-parity.yml` precedent:
  `maps-zip-email-suite.yml` here runs A12 alone (the delivery checks print SKIP), and
  homesignal-ingest's `check-maps-email-pg.yml` clones this PUBLIC repo and runs both halves
  with `REQUIRE_DELIVERY=1`. ⚠️ The reverse is impossible — homesignal-ingest is private, and
  the first version of this job tried to check it out and failed with "Not Found".
- ⚖️ **THE WORDING IS FOUNDER-APPROVED (2026-09-26) AND LOCKED (Rule #0):** the button
  ("What is changing in my zip code?"), the consent line, "✓ You're signed up", and both error
  messages. Each is pinned WHOLE in `test/maps-zip-email.test.mjs` §5b (the button in §5); a
  fragment match would let the rest of a sentence change and still pass. Each pin was broken
  on purpose (5 mutations) and each failure exited 1. The email side's approved wording is
  pinned the same way in homesignal-ingest.
  - ⚖️ **THE BUTTON NOW READS "Sign up for emails on what is changing in this zip code"**
    (founder, 2026-09-26, later the same day: *"Change the text in the button to Sign up for
    emails on what is changing in this zip code"*). Word for word, including the lowercase
    "zip code". It is set in two places in `homesignalmap.html` — the button and
    `ZIP_EMAIL_LABEL`, which paints the label back — and both are pinned whole (§5, §5b; a
    one-letter change to "ZIP code" was caught). **Only the LABEL changed.** The topic the
    sign-up stores, `HS.MAPS_EMAIL_TOPIC` = "What is changing in my zip code?", is what links
    a sign-up to the MAPS posts and the email, so it stays as it was, and §5b pins that the
    button no longer reads it.
  - ⚖️ **THE CONSENT LINE FITS ON ONE LINE ON DESKTOP** (founder, 2026-09-26: *"this should fit
    on one line. fix it"*). The words are unchanged; the layout was the defect. `.zip-email`
    was capped at 640px and the sentence needs ~660px at 12.5px, so "anytime." wrapped. The cap
    is gone, and nothing forces `nowrap`, so a phone still wraps it instead of scrolling
    sideways. Checked from the rendered line boxes in Chromium: 1 line at 1280px (browser test
    1c2), wrapped with no overflow at 390px (1c3). Restoring the cap fails 1c2; adding `nowrap`
    fails 1c3.
  - ⚖️ **THE UNSUBSCRIBE PAGE HAS THE FOUNDER'S TEXT FOR A MAP SIGN-UP** (2026-09-26, *"change
    the text to this"*): *"You're unsubscribed from Development alerts"*, *"You'll no longer
    receive Development email alerts for ZIP code <ZIP>."*, *"This only changes the Development
    alerts you signed up for from the map. If you also receive Government Notices, Upcoming
    Meetings, or Local News emails, those subscriptions are separate and will continue as
    usual."*, *"You can sign up for Development alerts again anytime from the HomeSignal map."*,
    and a *"Return to the <ZIP> map"* link to Map 1.
    - **Shown only when homesignal-ingest's `unsubscribe` function answers `maps_only: true`**
      with a 5-digit `zip`. It answers that when the identity it just turned off carried
      nothing but the map sign-up, decided with the confirmation email's own `isMapsOnly`.
      That is exactly when "those subscriptions are separate" is true: an unsubscribe turns
      off one identity (email + community), and the other alerts live on other identities.
      Every other answer keeps the general page, unchanged.
    - "Sign up again from the map" is true as well: `enable_area_email_alerts` sets
      `unsubscribed = false` on the identity it writes.
    - Pinned in `test/unsubscribe-page.test.mjs` (offline) and
      `test/unsubscribe-page.browser.test.mjs` (Chromium renders each answer). The text is
      shared from `test/lib/unsubscribe-founder-copy.mjs`. 8 deliberate breaks each failed on
      exit code.
    - 🔑 **The function turns the identity off FIRST and asks for its streams AFTER**, so this
      page works only while `public.alert_identity_streams` still answers for an unsubscribed
      identity. It does: the resolver view exposes `unsubscribed` as a column and filters only
      on `origin = 'explicit'`, and no trigger clears a selection on unsubscribe (both read
      live 2026-09-26). A view that hid unsubscribed people would look like a tidy-up and would
      quietly drop every MAPS unsubscribe to the general wording, so the SQL suite pins it:
      **D10** in `test/maps_zip_email_pg/suite.sql` (2026-09-26), killed by the mutation
      `identity-streams-hide-unsubscribed`; the suite's check floor is now 28.

### 🔑 A6–A10 EXIST BECAUSE A3's FOREIGN KEY TURNED A SILENT DROP INTO A HARD ABORT

A1 seeded `alert_topic_catalog` from `digest.py::CANONICAL_TOPICS` alone; A3 then added the
`(stream, topic)` FK. **A community offering a label the catalog has never seen therefore
stopped being a quiet omission and became a signup-time abort.** Measured live in a
rolled-back transaction, with a control that passes:

```
community under test: Box Elder County
catalog rows for the newly offered topic ........ 0
RESIDENT SELECTS THE NEWLY OFFERED TOPIC ........ FAILED
  -> violates foreign key constraint "user_subscriptions_topic_catalog_fk"
CONTROL, catalogued topic, same user + community . SUCCEEDED
```

Exposure when found: **18 live communities offering a `City government (X)` label absent
from the 58-row catalog** (Orem, Provo, Lehi, Spanish Fork, Saratoga Springs … — Utah
County cities), across **25 ZIP pages**.

- **A6 repaired the snapshot**, computing the set in the database — the 18 are named
  nowhere, so a replay on a moved population is correct rather than stale (claims rule 7).
- ⛔ **A6 ALONE WAS NOT ENOUGH, AND A CI GATE ALONE CANNOT BE.** A community seed is a
  **migration**; it lands between two runs of a daily check, and in that window a resident
  on the new ZIP cannot subscribe. Same reasoning as `canonical_zip_registry`: *the drift
  arrives through a migration, so an application-side guard could never catch it.*
- **A8 is the DB-side preventer, and it REFUSES NOTHING.** Two statement-level triggers on
  `communities` absorb any offered topic into the catalog, `ON CONFLICT DO NOTHING`, landing
  `active=false`. ⛔ **Do not "strengthen" it into a trigger that REJECTS an uncatalogued
  topic** — that converts a silent signup break into a **blocked community build**, which is
  worse and contradicts §0 ("a new community must be addable as pure data — zero
  engineering").
- 🔑 **OFFERABLE IS NOT DELIVERABLE, and the split is deliberate.** New catalog rows are
  `active=false`: whether a topic can be **emailed** is a decision about
  `digest.py::CANONICAL_TOPICS`, and making it as a side effect of seeding a community is
  exactly how a resident comes to pick a topic nothing will ever send. `active` gates
  nothing today (`digest_recipients` does not join the catalog); it is what makes an
  undeliverable pick **observable** via `stored_undeliverable` instead of invisible.
- **A7 is the detector** — `public.alert_subscription_integrity`, one row, every defect
  count beside a control. `uncatalogued_offerings` MUST be 0.
- 🔑 **A10 EXISTS BECAUSE DROPPING A8's TRIGGERS MOVES NO NUMBER.** `uncatalogued_offerings`
  would stay 0 until the next community build, then break signup — a guard that stops
  guarding with nothing failing. The view therefore reports its own preventers:
  `absorb_triggers` MUST be 2, `freeze_trigger` MUST be 1, `snapshot_retained` MUST be true.

### ⚠️ A9 — THE APPROVED DESIGN'S LAST STEP HAD NOT SHIPPED, AND ITS NAME HID THAT

Founder **mandatory change 1** reads: *"Do not drop `topics_pre_migration` … Freeze it
read-only as proposed and retain it after production cutover."* **That presupposes a rename
that never happened.** A5 was re-scoped mid-flight to append `sort_order` to the state view
(`create or replace view` can only APPEND columns) and the rename went with it. Measured:
`users.topics` still existed, under its old name, **writable** — so the three-store
divergence this workstream exists to end still had one store open while every report called
it frozen. **A report can be internally consistent and still describe work that did not
happen; check the column, not the plan.**

A9 renames it to `users.topics_pre_migration` and freezes it **with a trigger, not a
column-privilege revoke** — making one column read-only by privilege means revoking
table-level UPDATE and re-granting every other column, which silently stops covering a
column added later. Verified live with the controls that matter (a freeze that also blocked
ordinary `users` writes would break signup, and a BEFORE INSERT trigger is exactly the shape
that does it): frozen write REFUSED · ordinary UPDATE SUCCEEDED · INSERT without the column
SUCCEEDED · INSERT carrying it REFUSED · digest recipients 8 → 8.

### The gates, and which repo holds which half

| half | where | what it proves |
|---|---|---|
| structural | `scripts/check-alert-subscription-parity.mjs` + `check-alert-subscription-parity.yml` (this repo) | the UI reads canonical; no second mutable store; a6/a8/a9 are EXECUTABLE, not prose |
| offline delivery | `homesignal-ingest/tests/test_alert_confirmation_contract.py` | one resolver, no duplicated eligibility gate |
| **live** | `homesignal-ingest/scripts/check_alert_subscription_live.py` + `check-alert-subscription-live.yml`, **daily** | the invariant in PRODUCTION, including `uncatalogued_offerings` and A10's three guard columns |

- ⚠️ **THE LIVE HALF LIVES IN THE INGEST REPO ON PURPOSE.** The first version checked the
  sibling repo out here, could not (no cross-repo token), and then reported **three negative
  assertions as PASS against a file that was not there** — an absence reading as an answer.
  The structural gate now **SKIPs** a missing input rather than passing it.
- **The live gate FAILS CLOSED and says why**: absent credentials, a non-2xx read, zero
  rows or a zero control are refusals, never a quiet pass. It runs with the service key
  because `alert_subscription_integrity` is `security_invoker` — under `anon`, RLS correctly
  hides other people's rows and `subscription_rows` would read 0.

### 🔑 WHICH PLACE'S ROWS THE ALERTS PAGE SHOWS — `selectPlaceRows`

**Subscriptions are per `(user, community)` and delivery groups by community, so the
community is the unit.** But resolving a ZIP to one is a network call, and letting it
DECIDE means a transient failure renders *"no topics selected"* for a resident who has
them — UI-says-off while delivery-says-on, the exact disagreement this model exists to
end, reintroduced through an error path. So `shell.js::hydrateTopicPrefs` does **one**
read (RLS already scopes `my_alert_subscriptions` to the resident) and picks the place
**in memory**, with the resolved id as a HINT: community match → exact ZIP match → the
single community on file → **nothing**.

⚠️ **ZIP EQUALITY ALONE IS WRONG AND WAS SHIPPED FOR ONE ITERATION OF THIS AUDIT.**
Measured: **every live community is a COUNTY with many ZIPs** (Travis 85, Box Elder 18,
Chester 39) while `users.zip_code` holds exactly **one** of them — the last one written.
A resident who signed up on 84302 and opens the Alerts page for 84312 is the same
identity with the same delivery, and a `.eq('zip_code', …)` read showed them **nothing**.
The structural gate now fails on that shape by name.

⚠️ **The refusal branch is deliberate and is the accepted cost:** several places on file,
none identified (i.e. the lookup failed AND the current ZIP is a sibling), shows no
topics rather than another place's. Attributing one place's selections to another page
is worse than showing none, and reaching it needs a network failure.

### Still open, measured and deliberately not done

- 📌 **`app_topic_prefs` survives as the `dev` (development-tracker) preference store
  only**, and `lib/topic-prefs.js::mergeCanonicalWithLocal` lets local prefs supply nothing
  else — a stale client cache can never add a deliverable topic. Retiring the table is
  allowed only once every reader and writer has demonstrably moved.
- 📌 **`alert_topic_catalog.active` is informational, not a delivery gate.** An inactive
  topic still reaches `digest_recipients.topics`; it simply matches no `alerts.category`.
  Making it gate delivery is a founder decision, not a tidy-up.
---

