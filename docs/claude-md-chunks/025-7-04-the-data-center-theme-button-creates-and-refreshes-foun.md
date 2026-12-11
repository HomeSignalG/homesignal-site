<!-- CLAUDE.md lines 1967-2104 | piece 025-7-04-the-data-center-theme-button-creates-and-refreshes-foun | chunk 1 of 1 -->
## 7.04 THE DATA CENTER THEME BUTTON CREATES **AND** REFRESHES ⚖️ FOUNDER REQUIREMENT (2026-09-21)

**The Acquisition Dashboard's "Create + refresh drafts" action does both halves: it creates
eligible MAPS drafts that do not exist, and refreshes eligible existing UNPUBLISHED drafts
through the current composer and claim-validation rules.** The run reports **created /
updated / unchanged / held-with-a-reason / awaiting-or-requiring-a-new-image**, and
⚖️ **"workflow completed" must not mean "every post is ready."**

**The engine half lives in `homesignal-ingest`** (`bluesky/lib/maps-refresh.mjs`, shared by
the generator and the standalone recompose workflow so the two cannot disagree about what a
draft should say). That repo's CLAUDE.md carries the full record. **This repo changed three
things and no more:**

1. **`acquisition.html` copy** — the button label, the confirm dialog (it promised creation
   only), the accepted-run message, and the claim-contract alert that used to name the manual
   `Actions → Recompose MAPS drafts` route as the ONLY way to refresh a stale draft. That last
   line was the gap stated in-product.
   - ⚠️ **THE ACCEPTED-RUN MESSAGE IS DELIBERATELY NOT REASSURING.** It says outright that
     finishing is not the same as being ready to approve, and points at the run's own summary
     for anything held or awaiting a Map screenshot. A held draft and one owed a capture both
     finish the run without being publishable.
2. **`docs/maps-dc-generation-request.sql`** — the DDL of record gains **one jsonb key**,
   `'refresh', 'true'`, in the dispatch inputs. ✅ **APPLIED 2026-09-21** (see below).
3. **Nothing else.** The page holds the anon key and a founder session; it still creates
   nothing and refreshes nothing itself. No new table, no new RPC, no copy rule in the browser
   — a privileged SQL path is the wrong place to decide what a post says.

- ✅ **THE MIGRATION IS APPLIED (2026-09-21), AND THE ORDER WAS NOT FREE — THE INGEST
  CHANGE WENT FIRST.** Migration `maps_dc_generation_request_refresh_input_20260921`
  (version `20260921161153`), applied from `docs/maps-dc-generation-request.sql`; the
  status RPC was untouched (md5 `44480c69095567b7176179a7d12e3248` before and after).
  - 🔑 **THE FUNCTIONAL DELTA IS EXACTLY ONE jsonb KEY, AND THE RAW NUMBERS SAID
    OTHERWISE.** `pg_get_functiondef` md5 `d83cf657…` (2,283 chars) → `83bc3a56…`
    (**3,753** chars) — **+1,470 for a one-key change**, because the previously applied body
    (20260920160834) was comment-light and replaying the file also stored ~1,451 characters
    of COMMENTS. Inert in plpgsql, but not "one key", and reporting it as one would have
    been an assertion contradicted by the character count beside it. **Proof on the BODY**
    (`pg_proc.prosrc`, stored verbatim), comments stripped and whitespace collapsed:
    1,775 → 1,794 chars, **+19 = exactly `, 'refresh', 'true'`**, and excising precisely
    that string reproduces the prior md5 `42ed11d5f84f2f8791f00246fe1a90e7` byte for byte.
  - ⚠️ **DO NOT RUN THAT COMPARISON OVER `pg_get_functiondef` — it manufactures a diff.**
    It re-renders the HEADER in uppercase and as `TABLE(net_request_id …)`, so a token-wise
    compare shifts by one and reports ~40 differing positions that are **entirely the
    instrument**. That is what the first pass reported, and it read exactly like a body that
    had changed everywhere. The body is the only comparable half.
  - 🛑 **"SAFE EITHER WAY" WAS WRONG, and this bullet used to claim it. An independent
    review found it.** A `workflow_dispatch` carrying an input the target workflow does
    **not DECLARE** is rejected with **422 "Unexpected inputs provided"**, and this RPC
    dispatches `ref: 'main'`. So applying the SQL **before** `homesignal-ingest`'s `refresh`
    input reached its `main` **would have broken the button outright** — the one ordering a
    human running a parked migration by hand would actually hit. **Ingest merged first**
    (#540), and `refresh:` was re-verified on `origin/main` (`type: boolean`,
    `required: false`, `default: true`) immediately before and after the apply. The runner
    adds `--no-refresh` only when the input is literally `"false"`, so an omitted key still
    refreshes.
- ⚠️ **THE BUTTON REMAINS BLOCKED ON SOMETHING ELSE ENTIRELY: `vault.github_actions_pat` is
  DEAD** (HTTP 401 since 2026-09-15, per `public.pipeline_health_check`). No dispatch of any
  shape succeeds until the founder re-mints it. This change neither fixes nor works around it.
- ✅ **RESOLVED 2026-09-21 — THE PAT WAS RE-MINTED AND THE DIGEST IS SENDING. The bullet above
  is the dated receipt; DO NOT act on it as a current blocker.** Measured live, not recalled:
  `public.pipeline_health_check` reads `github_credential` **ok = true, detail `HTTP 200`**,
  healthy `since` **2026-09-20 18:10:00Z**, and `digest_delivery` **ok = true** with newest
  delivery **2026-09-20 23:42:44Z**. `public.email_deliveries` holds **73 rows (+27 since the
  gap, all on 2026-09-20)**, so the "46 rows ever / nothing since 2026-08-01" figure carried in
  `homesignal-ingest/CLAUDE.md` is superseded too. pg_cron job 1 `homesignal-digest-5pm-et` is
  **`active = true`** (`0 * * * *`). All **10** health checks read `ok`.
  - ⚠️ **A "THIS IS BLOCKED" NOTE IS THE MOST EXPENSIVE KIND OF STALE, which is why this
    correction is worth its space.** A stale coverage number makes a report wrong; a stale
    blocker stops work that is no longer blocked, and sends the next session to chase a fixed
    problem — or to hold back a change that would ship fine. This one sat for ~26 hours across
    BOTH repos. **Re-read `public.pipeline_health_check` before quoting any blocker from this
    file**; it is one query and it is the difference between a receipt and a standing fact
    (Rule #0a).
- 🔑 **A COPY REFRESH COSTS NO SCREENSHOT, and `lib/maps-capture-binding.js` is why.** That
  module deliberately EXCLUDES `post_text` from the capture key — *"the wording of a sentence
  does not change a screenshot of a map… Including it would recapture every draft on every
  recompose."* So the 2026-09-21 date-first copy rewrite, which changes every dated draft's
  text, invalidates NO image. **The engine reports image state without recomputing that key**
  (it compares the draft's stored map-view evidence against the live record as VALUES), because
  a second copy of the key is the one disagreement neither the capture job nor the Approve gate
  could detect on its own — which that module's own header says.
- **The mandatory-image rule is still SCOPED to the Data Center Theme** and still the
  dashboard's (`dcThemeImageMandatory`). A general MAPS post publishes the Map 1 link card,
  whose image belongs to the destination page.
  - 🛑 **CORRECTED 2026-09-21 — this bullet used to end "; an absence post can never have
    one."** That clause is false and is superseded by §7.06 below: an absence post's picture
    is its ZIP's own Map 1 page, which renders whether or not a data centre was ever filed
    there. The SCOPE half of the sentence still stands — the theme is still the boundary,
    and an ordinary MAPS post is still not image-mandatory.
- 🔑 **"AWAITING A SCREENSHOT" AND "REFUSED, RECORDED ON THE ROW" ARE DIFFERENT STATES, AND
  READING ONE AS THE OTHER INVENTS A BLOCKER (measured 2026-09-21).** Of **26** Data Center
  Theme drafts: **7** carry an image (`REAL_MAP_VISUAL`, 4 of them with `capture_policy`),
  **18** are ABSENCE posts with no image, and **1** is project-backed with no image (ZIP
  64165). 7 + 18 + 1 = 26 exact; controls MAPS drafts 55, non-DC 29, MAPS rows NOT `draft` 0.
  All **19** imageless rows carry `visual.state = CAPTURE_INELIGIBLE`.
  - ⚠️ **I reported this as "20 of 26 blocked on missing screenshots" and as "a queue-drain
    rate problem the next capture run clears." Both halves were wrong**, the second in the
    reassuring direction — a drain reading predicts the count FALLING on its own, which is
    the reading that stops anyone looking. The 18 absence posts are **exempt** from the
    mandatory-image rule above (nothing to photograph), so they are approvable now; and
    `CAPTURE_INELIGIBLE` is a refusal the capture job WRITES, returned at its first gate
    every time, so the number cannot fall with more runs. **Read `visual.state` before
    calling a draft blocked.**
  - 🛑 **SUPERSEDED THE SAME DAY, AND ONLY ON ONE CLAUSE — the measurement above stands in
    full.** *"The 18 absence posts are **exempt** from the mandatory-image rule above
    (nothing to photograph), so they are approvable now"* was true of the rule as it stood
    when that was written and was overturned hours later by the founder: **every MAPS post
    gets a map, even when there is no data centre** (§7.06 below). Those 18 rows are now
    image-MANDATORY and are **not** approvable until their captures land — and their
    `CAPTURE_INELIGIBLE` stamps are stale refusals from the removed rule, which
    `mapsCaptureState` now discounts rather than reads back.
    - 🔑 **THE SENTENCE IT CORRECTS AND THE SENTENCE THAT SUPERSEDES IT ARE THE SAME
      SUBSTITUTION, ONE LEVEL APART, WHICH IS WHY THIS IS WORTH THE SPACE.** That bullet is
      right that `CAPTURE_INELIGIBLE` is a written refusal rather than a queue, and right
      that **"read `visual.state` before calling a draft blocked"**. What it inherited from
      the rule it was reading is *why* the refusal was written: "nothing to photograph"
      means no PROJECT, and was taken to mean no MAP. This is the sixth place that
      substitution was written down, and it landed 39 minutes after the correction to the
      other five (Rule #0a — two sessions write this repo).
    - **64165 is untouched by the ruling.** It is project-backed with an upstream `geo`
      blocker, so the bullet below it stands exactly as written.
  - **64165 is correctly stuck and must not be chased from the capture path.** Its project is
    absent from `geo.zip_authoritative_membership` under every `zcta5`, because it was
    ingested AFTER the serving generation's watermark — which is `#1275`'s `ACTIVE_LEGACY`
    condition (`CURRENT = NO`, cutoff 2026-09-01, 20.13 days), already owned there. Retrying
    cannot clear an upstream `geo` blocker, and a newer generation reaching `ACTIVE` is
    dispatch-only with `CONSUMER_CUTOVER_AUTHORIZED = NO`. Its fallback is honest.
  - ⚠️ **QUOTE THE GENERATION CUTOFF, NEVER `completed_at` — I used the write clock and
    understated staleness by 4.3 days, an error `docs/n5-generation-contract.sql` already
    names in as many words.** Also: `app_projects.zip` is SOURCE-STATED and is not a
    membership claim — in 64165 it places 117 development rows where membership holds 29, and
    **84 of the difference sit in neighbouring ZCTAs**, which is `FIX 29` working, not a
    defect. Full receipt, including what was deliberately NOT measured:
    `docs/maps-dc-draft-population-2026-09-21.md`.

---


<!-- END chunk 1 of 1 of piece 025-7-04-the-data-center-theme-button-creates-and-refreshes-foun | last chunk of this piece -->
