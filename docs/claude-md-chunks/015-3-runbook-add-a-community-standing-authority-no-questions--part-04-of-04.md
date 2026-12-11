<!-- CLAUDE.md lines 1220-1304 | piece 015-3-runbook-add-a-community-standing-authority-no-questions | chunk 4 of 4 -->
  requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county,
  `government_topics=[]`) inheriting via cascade. The ZIP→city→county crosswalk was generated
  from the **`zipcodes` PyPI package v3.0.0** (§12.0), not hand-typed; USPS city names used
  verbatim. All 592 input ZIPs were entered as leading-zero MA ZIPs (zero-padded from the
  request list, e.g. `2138`→`02138`). **No collisions** — all 592 ZIPs mapped to exactly one MA
  county, **0 quarantined**, and MA had zero rows pre-seed (prior states are UT/CO/MI/WA/IL/TX/MN
  ZIP ranges). County slugs carry a `-ma` suffix (`middlesex-county-ma`, … — Bristol/Essex/
  Middlesex/Norfolk/Plymouth are all shared with other states, so the suffix prevents a
  cross-state slug clash). Two crosswalk notes: `05501`/`05544` (Andover IRS ZIPs) map to Essex;
  `02212` (a Boston P.O. block) is Suffolk County's only ZIP here while `02238` (a Cambridge P.O.
  block) maps to Middlesex. City councils / town meetings (Boston, Worcester, Springfield,
  Cambridge, Lowell, Brockton, Quincy, Newton, …) intentionally **deferred** to the ingest step.
  Full tree: `docs/massachusetts-communities-seed.sql`. Resolution probe passed (12-ZIP sample
  all resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat —
  confirm on the real site (`?zip=02138` → pick a topic → sign up).
- 🟢 **The 42 REMAINING STATES per-ZIP build is LIVE — 9,729 rows (405 county roots + 9,324 ZIP
  pages)** (DB-verified). The largest batch by far and the one that **completes all 50 states**
  (the 8 prior builds — UT/CO/MI/WA/IL/TX/MN + MA — cover the rest). Top-10 counties per state
  across AL, AK, AZ, AR, CA, CT, DE, FL, GA, HI, ID, IN, IA, KS, KY, LA, ME, MD, MS, MO, MT, NE,
  NV, NH, NJ, NM, NY, NC, ND, OH, OK, OR, PA, RI, SC, SD, TN, VT, VA, WV, WI, WY — **same model,
  no new fork**. Each county root = the 6 canonical topics; every ZIP is a `level=zip` page named
  `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The
  ZIP→county crosswalk came from the uploaded **U.S. Census 2020 ZCTA5→County Relationship File**
  (an authoritative §12.0 dataset), **not** hand-typed; county identity is keyed on **`county_fips`**
  with **`Census_County_Name`** for display. The dataset's free-text `County` column was
  **contaminated** (RI/CT/DE/HI planning regions like "Narragansett Bay Area"/"Blackstone Valley";
  AK boroughs/LA parishes/independent cities mislabeled "County") and was **ignored** — fips is the
  truth (new standing answer, §9 + community-build-source-of-truth §9). Consequently **independent
  cities and Alaska boroughs/census areas are distinct county-equivalent roots by fips** — Baltimore
  city vs Baltimore County, St. Louis city vs St. Louis County, Fairfax city vs Fairfax County,
  Virginia Beach city, Anchorage Municipality, Valdez-Cordova split into Chugach + Copper River —
  which is why AK/MD/MO/VA show 11 roots (not a bug). USPS city labels from the **`zipcodes` PyPI
  v3.0.0** package; 450 ZCTA-only ZIPs absent from that package fall back to the Census county-name
  label (authoritative, not guessed). Two cross-state border ZCTAs — `20135` (Bluemont) and `82701`
  (Newcastle) — were each listed under two states by the CSV's ZCTA overlap; each resolves to its
  authoritative USPS state (VA Loudoun, WY Campbell). **No collisions** with the 8 existing states
  (disjoint ZIP ranges — 0 ZIP overlap, 0 dup slugs). City councils intentionally **deferred** to
  the ingest step. Full tree: `docs/remaining-states-communities-seed.sql`. Resolution probe passed
  (most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm on the
  real site (`?zip=35801` → pick a topic → sign up).
- ⚠️ **Delivery split is the open cross-repo item.** Notices and Meetings are separate
  *tiles*, but making them independently *deliverable* — and the email structure (default:
  two emails, one 5 PM Central window, news rides with notices — a **founder** call) —
  lives in `homesignal-ingest` `digest.py`. Spec: `docs/notices-vs-meetings-delivery-handoff.md`.
- 🗺️ **Government CONTENT is the real frontier — mapped in `docs/state-notice-portals.md`.**
  Pages are pure data everywhere; government Notices/Meetings content exists for **only 3 Utah
  communities** (Utah County, Box Elder, Eagle Mountain — DB-verified). Standing answer for
  scaling it (so no session re-derives): **adding a state's government content is NOT pure data.**
  `ingest.py`'s `source_type=html` handler is **Utah-PMN-specific** (`is_pmn_body_url()` hard-checks
  `"utah.gov/pmn"`; `parse_pmn_body/notice/date` assume its exact HTML) — so each new portal format
  needs its own **parser adapter in `homesignal-ingest`** (CI-verified; sandbox has no egress).
  Of all 50 states, only ~4 besides Utah have a first-party statewide portal that carries **local**
  city/county bodies (NV, RI, ND, OH⚠️demoted); 21 are first-party but **state-agency-scoped**, 16
  are **aggregator-only (barred — press associations)**, 8 have **no statewide system**. The real
  unlock is therefore a **civic-agenda VENDOR adapter, not per-state portals**: **Granicus**
  (`<entity>.granicus.com/ViewPublisher.php?view_id=N`) hosts county/city agendas nationwide, so one
  adapter widens coverage across every state at once (then CivicPlus/Legistar/PrimeGov for the tail).
  Full registry + recommended wire order: `docs/state-notice-portals.md`.
- 🟢 **Government content is LIVE across 13 non-Utah counties / 8 states (675 meetings) + 4 Utah
  communities** (DB-verified). From Utah-only at the start of this build to: **Clark NV (104), Multnomah
  OR (101), Wake NC (102), Hennepin MN (100), Douglas NV (100), Genesee MI (25), Mecklenburg NC (25),
  Washoe NV (24), King WA (24), Ramsey MN (21), Pima AZ (19), Oakland MI (15), Travis TX (15)** — plus
  Salt Lake County UT (15, CivicClerk). All anchored to their county root under `County Commission &
  county business`, all first-party, all title-verified as the correct board, all correctly dated
  (adapters drop undated/unsourced items — no fabrication). Proven via **three vendor adapters**:
  state-agnostic **Granicus RSS** (`parse_granicus_rss` — Douglas/Clark/Wake/Hennepin/Multnomah), the
  existing **Legistar** (`adapters/legistar.py` — Genesee/Mecklenburg/Washoe/King/Pima/Ramsey), and the
  new **CivicClerk** (`adapters/civicclerk.py`, reads the `<sub>.api.civicclerk.com/v1/Events` OData API
  behind the portal SPA — Oakland/Travis/Salt Lake). **Widening is now pure data**: add a feed row per
  county — Granicus `rss → <entity>.granicus.com/ViewPublisherRSS.php?view_id=N&mode=agendas`, Legistar
  `html → <client>.legistar.com/Calendar.aspx`, or CivicClerk `html → <sub>.portal.civicclerk.com/` —
  keyed to its root; a wrong URL yields 0, never fake data.
- 🔑 **The frontier blocker is the `feeds.csv` → `public.feeds` sync, not the adapters** (learned this
  build). Config is **DB-first** (`load_config`), so a feed added only to `feeds.csv` never runs on the
  schedule (that's why Genesee sat at 0 despite a "LIVE" note). Wire pattern that works: dry-run
  (`dryrun-feed.yml`, read-only) → insert the row into `public.feeds` → `golive-feed.yml`
  (`ONLY_FEED` single-feed live ingest) OR a full ingest → verify meeting **titles** in the DB (confirm
  the right body, not a sub-committee). Adapters now exist for **Granicus RSS, Legistar, CivicClerk,
  iQM2, CivicPlus AgendaCenter** — the four dominant civic-agenda vendors, so most US counties are now
  reachable as pure data. Known gaps: bespoke county systems (Wayne MI = YouTube/PDF, Cuyahoga/Hamilton
  OH = own portals, Maricopa AZ AgendaCenter needs the right category CID). Full registry, wire order,
  and per-county receipts: `docs/state-notice-portals.md`.

---

<!-- END chunk 4 of 4 of piece 015-3-runbook-add-a-community-standing-authority-no-questions | last chunk of this piece -->
