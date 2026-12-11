<!-- CLAUDE.md lines 1735-1793 | piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | chunk 3 of 3 -->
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

<!-- END chunk 3 of 3 of piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | last chunk of this piece -->
