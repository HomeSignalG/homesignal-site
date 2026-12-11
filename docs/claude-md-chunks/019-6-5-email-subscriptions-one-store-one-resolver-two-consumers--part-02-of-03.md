<!-- CLAUDE.md lines 1589-1734 | piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | chunk 2 of 3 -->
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

<!-- END chunk 2 of 3 of piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | continue with the next chunk -->
