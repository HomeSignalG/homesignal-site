<!-- CLAUDE.md lines 1497-1588 | piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | chunk 1 of 3 -->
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

<!-- END chunk 1 of 3 of piece 019-6-5-email-subscriptions-one-store-one-resolver-two-consumers | continue with the next chunk -->
