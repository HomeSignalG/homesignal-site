<!-- CLAUDE.md lines 1921-1952 | piece 023-7-04b-every-development-alert-subscriber-s-zip-is-on-the-map | chunk 1 of 1 -->
## 7.04b EVERY DEVELOPMENT-ALERT SUBSCRIBER'S ZIP IS ON THE MAPS POST LIST ⚖️ FOUNDER (2026-11-09)

"when a new subscriber signs up for the development map alerts we need to add their zip code to the bluesky post.
otherwise they will never get any emails. even if they add an address we need to add their zip code."
The MAPS email only sends published Bluesky MAPS posts about the subscriber's ZIP, and drafts for chosen ZIPs come from
`public.maps_zip_order` (All Maps list), so a subscriber whose ZIP is not on it never gets an email (85083 and 64166,
added by hand 2026-11-09). SQL of record `docs/maps-zip-order-subscriber-zips.sql`.
- **One rule, `public.maps_zip_order_sync_subscribers()`:** appends at the END of the list every ZIP with an active maps
  subscriber (`alert_subscription_state`, stream `maps`, `subscribed`) not already on it. The ZIP is the subscription's
  own ZIP community, so it is the same whatever page the resident signed up from. Append only: the founder's order never
  changes and nothing is removed.
- Runs after any write to `user_subscriptions`, after `users.unsubscribed` / `alert_email_consent` / `community_id`
  changes, at the end of `hs_set_maps_zip_order` (an upload that leaves out a subscriber ZIP gets it appended), and once
  on apply. The triggers never block a sign-up (a failure is a WARNING).
- It does not create drafts: "Create + refresh drafts" in All Maps still does that.
- Test: `test/maps_zip_order_subscribers_pg` (`maps-zip-order-subscribers-suite.yml`; 15 checks incl. S00a/S00b, which
  pin the fixture's resolver view and list table to production's fingerprints; 6 mutations; `replay_guard.sh`).
- **Audit follow-ups (same day, founder "all"):**
  - ⛔ **`docs/maps-zip-order.sql` still carries the OLD `hs_set_maps_zip_order`** (drops subscriber ZIPs). It now runs as
    one transaction and REFUSES, changing nothing, when `maps_zip_order_sync_subscribers()` exists. On a fresh database it
    applies as before (old body md5 `7eca7b45…`); apply the subscriber file after it.
  - **The hourly monitor pages** (`maps_subscriber_zips`, `docs/maps-subscriber-zips-monitor.sql`, a splice of
    `pipeline_health_tick()`): fewer than 2 rule triggers, a subscriber ZIP missing from the list, or a ZIP whose non-test
    maps subscriber has waited over 7 days with no published, un-withdrawn MAPS post (so no email). Test-only ZIPs (every
    subscriber `referral_source = 'admin_test'`) are counted, never paged. Test: `test/maps_subscriber_zips_monitor_pg`.
    Measured 2026-11-09: 68 ZIPs, 65 test-only, 97702 posted, 85083 and 64166 inside the 7 days.
  - **Map 1 offers the sign-up after an address search too**, for the ZIP the geocoder names, only when that ZIP has its
    own ZIP page (`HS.data.zipCommunity`), with the line "This address is in ZIP <zip>." (`body.addrzip`,
    `offerZipEmailForAddress`). Before, the button was ZIP-mode only, so an address searcher could not sign up at all.
    Browser test `test/maps-zip-email.browser.test.mjs` §5.
  - The two 85083/64166 identities created 2026-11-09 14:41:49Z are an `admin_test` account, not new residents.

<!-- END chunk 1 of 1 of piece 023-7-04b-every-development-alert-subscriber-s-zip-is-on-the-map | last chunk of this piece -->
