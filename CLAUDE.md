# CLAUDE.md — HomeSignal site

HomeSignal is a **civic-alerts service**: residents follow their community and get
alerts about government notices, meetings, permits, and environmental/quality news
that affect their home. This repo is the **static front-end** (plain HTML + vanilla
JS, no build step) served from GitHub Pages at **jodytracks.com** (the brand contract's current identity; `CNAME` and every public URL are
rewritten to it at deploy time by `scripts/brand_stage.py`, so the committed `homesignal.net` strings are the *pre-migration source form*, not what
production serves). `homesignal.net` now only redirects. Dated receipts below that quote `homesignal.net` are left as written.
It reads live data from Supabase; the alert *content* is produced by a separate
engine repo. There is **no bundler, no framework, no `package.json`** — what's in
the repo is what ships.

---

## Claims discipline — verify the field, attach the evidence (read before asserting)

Most broken rules are just claims that weren't verified. Operational, not abstract:

1. **A count / grep is a LEAD, not a fact.** `grep -c "x"` proves a word *appears*, not
   what it *means* — parse the actual field and read the value before you assert.
   *(A real miss: "we have ~10 Google feeds" was shipped from a substring count; all 10
   were notes saying "NO Google." The real count was zero.)*
2. **Evidence rides WITH the claim, or the claim is marked UNVERIFIED.** State a fact about
   data/state only next to the query + result that proves it. No receipt → say "unverified"
   or go verify first. Never a naked assertion.
3. **Quote the source; don't recall it.** For a DB value / file line / doc, show the exact
   row or line — never from memory.
4. **"Rows match" ≠ "rows do X."** Matching a term isn't doing the thing; check the column
   that actually drives behavior (e.g. `source_type`/`source`, not `notes`).

If you can't produce the evidence in the same message, you don't yet know it — so don't say it.

---

## CONCURRENCY CHECK — REQUIRED BEFORE EDITING (founder, 2026-09-06)

**Many sessions write this repo at once. Check before you build, or you will build something that
already exists.** This supplements the shared-data "re-read before write" rule (#0a): that one
covers TABLES, this one covers FEATURES, which is where the collisions have actually happened.

*Measured 2026-09-06: eleven `claude/*` branches pushed within two hours, and **four separate
sessions independently built the same Map 1 two-mode clarity feature** — #1068, #1069, #1070 and
#1071. #1069 merged and deployed at 18:53:05Z; #1072 then reverted it as out of scope, so within
about twenty minutes the same feature was built four times, shipped, and removed. Three of the
four builds were wasted, and each was proven with its own live production run before anyone
noticed the others.*

**Before changing a customer-facing feature, page, UI label, control, navigation behaviour, test,
workflow, or any implementation that can overlap across sessions:**

1. **Fetch current `main`.** Read the tip you actually have, not the one your session started on.
2. **Search open and recently merged PRs** for the same outcome, feature, wording, element id,
   page, user journey, acceptance criterion, or affected file. Search the thing a resident would
   notice, not your branch's vocabulary — the four duplicates above carried four different branch
   names and one feature.
3. **Check active branches/sessions** for work implementing the same outcome:
   `git for-each-ref --sort=-committerdate --format='%(committerdate:iso8601) %(refname:short)' refs/remotes/origin | head`
4. **Assign and record exactly one verdict BEFORE editing:**
   - **ALREADY IMPLEMENTED** — the acceptance criteria are already merged or deployed. Do not make
     a competing implementation. Verify and report the existing result.
   - **DUPLICATE IN PROGRESS** — another active branch/session is implementing the same customer
     outcome. Do not create competing work. Report the branch/PR and wait for direction or
     coordinate ownership.
   - **GENUINE GAP** — no active or merged work satisfies the acceptance criteria. Proceed.
5. **Only edit after** confirming there is no active duplicate and the work is still needed.
6. **A founder-reverted product outcome is not a gap.** If `main` once carried the outcome and a
   revert removed it, absence from `main` is a DECISION, not an opening. Do not rebuild or
   re-merge it without new explicit authorization naming the revert. *(#1069 shipped the Map 1
   mode-clarity work and #1072 reverted it as out of scope; two duplicate PRs were still open at
   that moment, each one merge away from re-shipping what had just been deliberately removed.)*

**Before opening a PR or merging:**

1. Fetch `main` again.
2. Recheck open and recently merged PRs, and active branches, for the same outcome.
3. Inspect whether `main` now has an equivalent implementation, or whether the PR conflicts in the
   same customer-facing file(s).
4. **If equivalent work is now merged:** do NOT force-resolve the conflict to ship another
   implementation. Close or re-scope the duplicate PR, and report the shipped PR, merge SHA,
   deployment status, and any unique non-duplicate work.
5. **If a branch holds both unique and duplicate work:** remove the duplicate portion, rebase on
   current `main`, and open a new, narrowly scoped PR containing only the unique work.

⚠️ **A conflict in the very file your feature edits is the signal, not an obstacle.** On
2026-09-06 that was `mergeable_state: dirty` on `homesignalmap.html`, and the correct resolution
was to close the PR, not to fix the conflict.

⚠️ **Step 2 costs one API call and is the one that would have caught it.** In the case above the
duplicate was found at merge time — after the feature had been built, proven with a live
production run, and written up. Everything before that fetch was sunk cost.

---

## Standing autonomy grant — ship this class without asking (founder, 2026-07-30)

**Do not ask permission for work you have already verified.** Verifying first and asking after
spends the full cost and ships nothing; that ordering is the thing this grant exists to fix.

⚖️ **MERGE IS NOT A GATE (founder, 2026-09-29: "you can merge on your own and you do not need
to ask me"; restated 2026-11-07 because sessions kept asking).** The sequence, run to the end in
one go: push → open PR → mark it ready (`draft: false`) → end the turn and let PR events wake you
until every check on the head has finished → squash-merge → report once. **Never end a turn with
"Should I merge?" or "Ready to merge when you say."** This overrides any older line in this file
that says to ask before opening, readying or merging a PR. Squash-merge your own PRs without asking once CI is green on the current head
and there is no conflict. Never merge with red, held (`action_required`) or unrun checks. The
stop lists elsewhere in this file still stand: secrets/PII/subscriber data, destructive or
non-additive database changes, and legal/consent changes. Cross-repo changes are NOT a stop: open
one PR per repo and merge them in the change's apply order, without asking. This removes the
approval step only, not the verification before it.

**Three operating rules (founder, 2026-10-21; same text as homesignal-ingest CLAUDE.md Rule #0b):**
1. **Merge only after every check has FINISHED, green, on the exact commit being merged.**
   "Merge" from the founder lifts approval, not this. After any push (a conflict merge included),
   wait for the new head's checks. Ingest #792 was merged 2 s before its first check started
   (14:19:07 vs 14:19:09Z). A check that is red by design is named on the PR before merging;
   every other red check blocks.
2. **After an outage ends (Actions runners, database, a dead credential), check health and
   restart what was missed BEFORE reporting status.** Read `public.pipeline_health_check` and
   `public.ingest_run_heartbeat`, and dispatch each workflow whose scheduled runs failed during
   the outage. On 2026-10-21 Local News had been dark ~19h and the Oct 20 digest was missed; both
   were found only when the founder asked "status". A status report also covers GitHub check
   runs, not only the health table: a daily check failing in GitHub is not "healthy".
3. **Before dispatching an expensive workflow by hand, check for one already queued or running**
   (queued / in progress, or started in the last hour). On 2026-10-21 two Local News recovery runs
   started 14 minutes apart and both ran to completion. Here this also covers the full-corpus
   verifiers (§5: run them one at a time).

**Autonomous — implement, PR, merge, deploy, then report — when ALL of these hold:**

1. **`jurisdiction-registry.json` only.** No other file.
2. **Strictly additive** — 0 keys removed, 0 values re-cased, every pre-existing list preserved
   verbatim as a prefix. Assert it programmatically before committing; do not eyeball a diff.
3. **Every key byte-verified against the live endpoint, in the connector's own scope** (Rule 13
   below).
4. **Every value self-describing** — `Approved`, `Denied`, `Submitted`. Never an opaque code.
5. **Full unit suite green.**

**Still gated — stop and ask (narrowed 2026-11-07 by the founder: "claude.md says merge on their
own. why are they still asking me?"):** an opaque-coded registry value, or a change that alters a
published coverage claim the founder has not ruled on. A code change, a resident-visible change or a
new scheduled job is built, PR'd, marked ready and **merged without asking** once every check on the
head is green. Never end a turn with "should I merge?".

**Unblocking exception.** A *gated* change may proceed without approval when it is the **minimum
necessary to unblock an instruction already given**, is **additive**, has **no behavioral
surface**, and is **disclosed plainly in the same report**. Applying a gate so mechanically that
it blocks the instruction that created it is a failure of the gate, not compliance with it.

*The case that produced this rule:* branch protection requires the `unit` check on every PR, but
no workflow path filter matched root-level `CLAUDE.md` — so the PR adding this very section could
never register the check and could never merge. Adding `CLAUDE.md` to `unit-tests.yml`'s path
lists is a workflow change (gated), and it shipped anyway: one additive line, no job, no
schedule, no step, no behavior. It also removed a real hole — **no check had ever run on a change
to this file**, the one file that tells every future session how to behave.

### Rule 13 — probe the question the connector asks

A probe whose scope differs from the connector's answers a **different question**. Use the same
`extra_where`, the same `recency_days` window, the same status field. Unsafe in BOTH directions:
**too narrow invents absences, too wide invents drift.** State the probe scope alongside every
vocabulary finding.

*Three real misses:* UDOT (probed the in-scope subset → wrongly concluded keys existed nowhere) ·
Denver (probed unwindowed → wrongly concluded the layer had flipped to UPPERCASE; it stores both
cases split by vintage and production was never broken) · the nightly drift check itself (probed
unwindowed, so it would have reported 61 entries' history as drift forever).

### An instrument must prove it ran before its silence counts as evidence

"No match" and "did not run" must never be indistinguishable. A green check that never executed,
a `grep` that silently skipped a file it treats as binary, a suite no runner references — each
produces success-shaped output while attesting to nothing. When a check reports clean, confirm it
actually ran over what you think it ran over (e.g. the CI log's own file count).

### A provenance field records what was actually done

Never write a provenance claim you did not perform — that is fabrication in the one field that
exists to prevent it. **"Not yet asked" is a valid and required value.** If a source could not be
read, record what was attempted, what was found, and why it failed (naming the document and its
id), rather than implying an answer.

### After a squash merge, reset the designated branch — do not re-merge the stale tip

**After a PR is squash-merged, reset the designated branch to `origin/main` with
`--force-with-lease` and commit forward from there.** The precondition is checked, never assumed:
`git diff origin/main origin/<branch>` must be empty AND no file may exist on the branch that is
not on `main`. If either check fails, STOP and ask — the branch holds unmerged work. If the lease
itself refuses the push, stop and report; never escalate to a plain `--force`.

*Why:* squash-merging orphans the push branch every time, so the next commit can only reach the
remote by force-push or by re-importing dead history. The alternative — merging the stale tip back
in to avoid a force-push — puts already-squashed commits into the next PR's commit list, which
happened in #665: the diff was correct (two files) but the commit list carried six, including
#663's and #664's already-shipped work. A reviewer reading that list sees work that already landed.
A verified force-push that discards provably-redundant history beats knowingly repeating a known
error.

---

## Maps / ingest go-live — READ THE GOVERNANCE DOC FIRST

**`docs/maps-go-live-governance.md` is binding for all Maps / ingest state work. Read it
before planning or implementing a state build** — before proposing an approach, before
touching the registry or a connector, before answering a question about what was decided.

It holds the durable rules ported out of the founder's workbook
(`00NNMaps IngestFeedInventory.xlsx`, Instructions tab) so no session depends on an upload
being present: the goal and the LIVE-is-not-COVERED distinction, the state tier order, the
7-phase go-live playbook and its Phase 7 founder gate, the autonomy envelope, the known
environment blockers and their established workarounds, queue discipline and Rules 14–16,
settled decisions, and the workbook editing conventions.

**Division of record — three files, three jobs, do not mix them:**

| File | Holds |
|---|---|
| **`QUEUE.md`** (repo root) | **In-flight work** — items, states, gates, dependencies. Claude Code owns it; it must never drift from reality. |
| **`docs/maps-go-live-governance.md`** | **The durable rules** — playbook, tiers, autonomy envelope, blockers, settled decisions. |
| **The workbook** | The founder's **measured per-ZIP and per-source record**, plus worked examples. |

**Do not mirror queue items into the workbook or into this file** — two queues drift, which is
the exact problem `QUEUE.md` exists to end.

---


## NATIONAL SOURCE POLICY ⚖️ FOUNDER DECISION (2026-11-01) — NO PER-SOURCE APPROVAL, ANYWHERE

**Official government development records flow into maps, feeds and Development Activity Reports without owner approval.**
Record of the decision, in the founder's words: `docs/national-source-policy-2026-11-01.md`. Removal plan and audit:
`docs/national-source-eligibility-architecture-2026-11-01.md`.
- **A record needs its source family and its official record link**, plus the existing accuracy rules. A record with no
  source family is left out (provenance) and the report says so; trace it and restore its family rather than dropping data.
- ⛔ **Do not reintroduce** a per-source allowlist, a terms check, a "silent or permissive" check, a class approval or a
  review queue. `supabase/functions/_shared/report-rights.json`, `scripts/build-report-rights.mjs` and the R7 tests are
  deleted; `test/no-source-allowlist.test.mjs` fails if any comes back.
- **Adding a source is its registry entry.** No rights file edit, no fingerprint, no founder approval, and no N5
  classification migration: each generation's open gives every source without a `geo.n5_accepted_source` row its Map 1
  treatment from the publisher's own layer (`scripts/n5_classify_sources.py`; non-ArcGIS or ArcGIS Table -> PROVEN, ArcGIS
  layer with geometry -> RECOVERY, unreadable metadata -> asked again next open). Existing rows always win. Preview with
  `n5-generation.yml` mode `classify` (writes nothing).
- **Credit lines** a publisher requires live in `supabase/functions/_shared/source-attribution.json` (3 today). Absence
  means "no credit", never "excluded". Add a line only with the publisher's own evidence on file.
- **Known legal restrictions still apply:** a source whose own written terms forbid commercial use is not wired (NDDOT work
  zones). Nobody has to go looking for terms.
- Superseded and kept as history, each with a notice: the R7 ruling, the September rights audit, the clearance template.

## INDEX-ALL POLICY ⚖️ FOUNDER RULING (2026-10-26) — SUPERSEDES RULE F / RULE D ROBOTS GATING

**Every public page on JODY TRACKS is allowed to be indexed. No automated quality-based indexing exclusions.**
- `gen_zip_pages.py` emits `index, follow` for every `/community/<zip>/`, `/map/<zip>/` and `/community/<zip>/projects/` document, every one
  self-canonical, and lists every ZIP page, map page and project-list page in a family sitemap (`zip`, `map`, `project-list` are new families,
  declared in `robots.txt`). The flat master `sitemap.xml` has a hard cap check at the 50,000-URL limit.
- Rule F / Rule D, the focus-sitemap eligibility filter and the thresholds are no longer read for robots or sitemap membership. Quality scoring may
  exist internally but must never gate indexing. `app_community_meta.indexable` still exists in the DB but is unread for SEO.
- Runtime JS (`homesignalmap.html setIndexable`, `shell.js renderZipCoverage`) no longer lowers robots on a `/map/<zip>/` document.
- `noindex` remains ONLY on non-public pages (app, auth, admin, redirect aliases, `/404.html`), listed in `scripts/audit_index_all.py` NON_PUBLIC.
  **Do not add a noindex rule or an exclusion criterion without explicit founder approval.**
- Gate: `scripts/audit_index_all.py` runs in `pages.yml` against `_site` (public noindex, robots block, non-self canonical, missing from sitemap).

### DEVELOPMENT MAP INDEXING PILOT (2026-11-11) — DEPLOYED 2026-11-11 19:29:35 UTC (f65a0f7, #2808)
Baseline (deploy, IndexNow receipt, the 200 URLs with their lastmods, what a Bing result can and cannot show):
`docs/seo/map-indexing-pilot/baseline-2026-11-11.md`. The controls were not submitted; IndexNow HTTP 200 is receipt, not indexing.
Every `/map/<zip>/` document kept its whole page inside an inert `<template>` (6 visible words in the first HTML), and
`page_semantics.projection` drops `<template>`, so a map's records never moved its fingerprint, `lastmod` or IndexNow.
`scripts/map_zip_summary.py` writes `#hs-map-zip-summary` OUTSIDE the template from the Rule D plane count and the ZIP's
project pages (links to `/project/…/`, `/community/<zip>/`, `/community/<zip>/projects/`); the runtime moves it under the
map; treated project-list pages link back to the map. Who gets it: `data/seo-map-pilot.json` (`pilot` = 100 treatment
ZIPs; `all` = nationwide rollout, not enabled; `off` = rollback; unreadable = off). Controls are byte-identical to a
pilot-off build. Selection, audit, deployment, rollback and monitoring: `docs/seo/map-indexing-pilot/README.md`.
Tests: `test/map-zip-summary.test.mjs`, `test/map-zip-summary.browser.test.mjs`. ⛔ Do not request indexing for either arm.

### GOOGLE SEARCH CONSOLE: GIVE THE FOUNDER FULL https://jodytracks.com URLS (founder, 2026-10-29)
**The founder's Search Console box does not accept a bare path.** Every sitemap or page address given to the founder for
Search Console is the full URL on the live host, one per copy block, e.g. `https://jodytracks.com/sitemaps/map.xml`. Never
`sitemaps/map.xml`, and never `homesignal.net` (it only redirects; `robots.txt` names it in the repo, but the deploy rewrites it).
- Sitemaps the build writes: `https://jodytracks.com/sitemap.xml` and `https://jodytracks.com/sitemaps/<family>.xml` for
  zip, zip-alerts, zip-development, city, project, guide, map, project-list, plus the focus files pierce-county-wa and
  washington-state.
- Measured 2026-10-29 from the founder's screenshot: only `sitemap.xml` (last read Oct 20, 29,551 pages, before `/map/<zip>/`
  pages were listed), pierce-county-wa and washington-state were submitted. `map.xml` and `project-list.xml` were not, so Google
  had not been given the map pages in any sitemap it had read.
  Test: `test/index-all-audit.test.mjs`. The older sections below that describe Rule F/D robots gating are the dated record.

## GEOGRAPHIC SEARCH FOCUS: PIERCE COUNTY, WA HAS ITS OWN SITEMAP (founder, 2026-10-23)

Pierce County WA (65 ZIP pages) is the first geographic marketing focus. National SEO is unchanged: `sitemap.xml`, the six family
sitemaps, every page's robots directive and Rule F / Rule D are exactly as before.

- **`/sitemaps/pierce-county-wa.xml`** (public host `https://jodytracks.com`) is a SUBSET view of `sitemap.xml`, written by
  `gen_zip_pages.py::write_focus_sitemaps` from `data/seo-focus-areas.json`. Members are derived at build time from each page record's
  `state` + `county`; a member is listed only if it is in the same `indexable` set (Rule F OR Rule D) that `sitemap.xml` advertises, so it
  can never disagree with the national sitemap. It is outside `SITEMAP_FAMILIES` on purpose (it overlaps the ZIP families).
- **`lastmod`** is the page-semantics lastmod only (`page_semantics.finalize`), omitted when unknown. **No `changefreq` and no `priority`**
  (`_url_el(bare=True)`; the national sitemaps still carry theirs, deliberately untouched).
- **Deploy gate** (`pages.yml`): the file equals its eligible ZIPs, is a subset of `sitemap.xml` and of the indexable set, every listed page
  is `index, follow` and self-canonical, member count equals `expected_zips` (65, a tripwire pinned to the committed seed by
  `test/focus-sitemap.test.mjs`). `robots.txt` lists it beside the national sitemap.
- **`/sitemaps/washington-state.xml`** (founder, 2026-10-23) is the same mechanism with no `county`: every WA ZIP page is a member (362 in the registry on 2026-10-23, Supabase), and only index-eligible ones are listed. It does not force any page to be indexed; Rule F / Rule D still decide that, and the build report names each excluded page.
- **A new focus area is one JSON entry**, not code. Do not list ZIPs by hand.
- **Live proof:** `verify-focus-area-live.yml` (dispatch, read-only, runner egress) prints per-ZIP HTTP status, redirect, canonical, robots
  meta + X-Robots-Tag, sitemap membership and inbound internal links. Run it after a deploy, then submit the sitemap in Search Console.
- **Measured 2026-10-23 (Supabase, control 12,722 registry ZIPs):** 65 Pierce ZIP communities, all 65 in `canonical_zip_registry`, 64 with
  `app_community_meta.indexable = true`, 98397 Longmire false. ⚠️ That flag is the Map 1 gate, NOT the page's robots decision (Rule F or D, built
  at deploy), so eligibility for the sitemap comes from the build, never from this flag.

## THE ZIP UNIVERSE GROWS PAST 12,722 — FIRST FOUR ALASKA ZIPS (founder, 2026-10-26)

The founder ruled that ZIP pages increase from 12,722. The registry still decides which pages exist, and production
still never creates one by itself. **12,744** with 99519 on 2026-10-27 (12,743 after the second batch, 12,726 after the first). Earlier "12,722" figures in this file are dated
receipts.
- **Added:** 99827 Haines (new root Haines Borough) · 99743 Healy and 99704 Anderson / Clear (new root Denali Borough)
  · 99790 Livengood (new root Yukon-Koyukuk Census Area).
  - Counties come from the ZCTA polygon against TIGERweb county polygons. 99790 is 100% Yukon-Koyukuk; USPS's
    "Fairbanks" is only its mailing city.
  - Names come from `geo.zcta_place_overlap`: 99704 lies 100% in the City of Anderson.
- **Order is fixed:**
  1. The Gold Master workbook in homesignal-ingest (`scripts/add_gold_master_zips.py`). That PR also moves the SEO plane's
     `CANONICAL_ZIP_N`.
  2. `docs/alaska-zip-expansion-2026-10-26.sql`. It refuses unless the other 12,722 still fingerprint `af48c604…`.
  3. This repo's count checks: `verify-zip-universe` default, production-environment C1b, `gen-gov-notice-coverage`.
     The coverage artifact is then regenerated from production.
- **99790's development centre is its ZCTA's own point (65.4280, −148.0882).** The `zipcodes` point is in downtown
  Fairbanks (inside 99701).
- **Second batch, same day: 17 more ZIPs, 12,726 → 12,743** (`docs/alaska-zip-expansion-batch2-2026-10-26.sql`, migrations
  `alaska_zip_expansion_batch2_20261026` + `canonical_zip_guard_selftest_expects_12743`): Unalaska 99685, Dutch Harbor 99692,
  Nome 99762, Utqiagvik 99723, Kotzebue 99752, Dillingham 99576, Petersburg 99833, Skagway 99840, Wrangell 99929, Yakutat
  99689, Prudhoe Bay 99734, Naknek 99633, King Salmon 99613, Craig 99921, Metlakatla 99926, Cold Bay 99571, Sand Point 99661,
  under 12 new county roots. 99613 is filed under Bristol Bay (where King Salmon is) though 81% of its land is Lake and
  Peninsula. Development centres are each town's Census place point; most `zipcodes` points for these PO-box ZIPs lie
  outside their own ZCTA. ⚠️ **The Prudhoe Bay CDP point and the oil-field core lie in ZCTA 99519, not 99734**, so the
  99734 page is centred on the nearest point of its own ZCTA and does not cover the field's core.
- **Third, 2026-10-27 (founder "yes fix add"): 99519 Prudhoe Bay, 12,743 → 12,744**
  (`docs/alaska-zip-expansion-prudhoe-2026-10-27.sql`, under the existing North Slope root). Measured: the CDP's Census
  point (+70.3658576, −148.7498043, pg_net 8925) is in 99519, 12 km outside 99734; the CDP's land splits 469 km² (99519)
  / 457 km² (99734); 99519 is 100% North Slope Borough (pg_net 8927); USPS calls it an Anchorage PO-box ZIP.
- **Headings name the ZIP once (founder, 2026-10-27).** ZIP page names are "<place> (<ZIP>)", so "<ZIP> · <name>, <st>"
  read "99827 · Haines (99827), AK" and "ZIP 99827 (Haines (99827), AK)". `gen_zip_pages.py place_label` and
  `lib/community-page.js HS.placeOnly` drop only an exact trailing " (<this ZIP>)" (test `zip-heading-place`). Titles and
  og:title keep the full name. It changes almost every community page, so its first build's IndexNow run is a held mass
  change; it was released with `indexnow-resubmit allow_mass_change=true`.
- **Map 1 status for the four arrives with the next N5 generation.** The serving one predates them.

## THE ZIP-LESS DEVELOPMENT MAP LANDING PAGE IS INDEX-ELIGIBLE FROM ITS FIRST BYTE (founder, 2026-10-26)

`/homesignalmap.html` (public host jodytracks.com) used to ship `noindex, nofollow` and let its runtime promote itself.
Google does not render a page whose initial robots says noindex, so a script could never have promoted it. Now:
- **Default `index, follow`**, one self-referencing canonical (`https://<origin>/homesignalmap.html`), a landing-specific
  title and description, and a crawlable "About the Development Map" section (`#hs-map-about`) in the INITIAL HTML, outside
  the `<template>` (template content is inert before JavaScript). The runtime moves it under the map; it is the same text for
  people and crawlers. It is hidden in embeds and in every non-landing state.
- **Every non-landing state is `noindex, nofollow`**: a head script (before paint) lowers robots for `?zip=`, `?addr=`,
  `?address=`, `?lat=`, `?lng=`, `?embed=`, `?preview=`, and the runtime does the same (`leaveLanding()`) for an in-page address
  search, a lat/lng point, a property record, a ZIP, and the homepage's sessionStorage hand-off. The landing document can never
  be promoted by a ZIP's own evidence (`setIndexable`): that decision belongs to that ZIP's own `/map/<zip>/` document.
- **The `/map/<zip>/` documents are unchanged.** `MapTemplate` strips the landing copy from them and keeps the robots tag
  in its old position, so their semantic fingerprints (and therefore IndexNow notifications and sitemap lastmod) did not move;
  checked by rendering the same three ZIP cases from the previous source and the new one (identical fingerprints).
- **Sitemap:** `scripts/gen_sitemap.py` STATIC lists `/homesignalmap.html` once (`--static-only` keeps the committed
  `sitemap.xml` equal to it). No `homesignalmap.html?…` URL is ever advertised.
- **Not done, on purpose:** a link from every `/community/<zip>/` document's initial HTML. It changes all ~12,000 community
  pages' fingerprints, which trips the IndexNow mass-change hold. Those pages reach the landing page through the shell's
  Development Map nav item (rendered) and through their `/map/<zip>/` link; add the raw link only with an
  `allow_mass_change` resubmit decision.
- Tests: `test/map-landing-seo.test.mjs` (the BUILT Jody artifact's files) and `test/map-landing-seo.browser.test.mjs` (the same
  artifact in Chromium). Production check: dispatch `verify-map-landing-live.yml` after a deploy.
- Search Console state is not readable from this repo; inspect `https://jodytracks.com/homesignalmap.html` there and request indexing.

## Permanent historical intelligence — preserve the longitudinal asset

**HomeSignal's longitudinal development history is a core company data asset. Current product
state may change; historical evidence must survive.** This rule governs every ingest,
deduplication, classification, refresh, archive, retirement, merge, cleanup, migration and
storage-optimization decision involving development, regulatory or environmental records.

1. **Never destroy historical observations or change events.** Customer-facing removal,
   archival, source retirement, disappearance from current source data, or cleanup must not
   delete the historical record.
2. **Preserve before-and-after evidence.** A meaningful change must retain the prior facts,
   new facts, changed fields, observation time, publisher/source evidence and the applicable
   derivation/facts version.
3. **Retrieval is not real-world change.** Refresh timestamps, collection times, parser changes,
   classifier changes, ZIP rematerialization and other technical metadata must never be reported
   as project change.
4. **Maintain durable source-record identity.** A source record must remain linkable across
   observations. ZIP-page copies are memberships/attributes, not separate real-world projects.
5. **Build toward permanent canonical real-world project lineage.** Filing, zoning, approval,
   permit, construction, completion, environmental, enforcement and related records that are
   proven to concern the same real-world development must be linkable under a HomeSignal-minted,
   immutable canonical project ID. **Do not infer or merge lineage without sufficient evidence.**
6. **Identity decisions must be auditable and reversible.** Preserve the evidence and
   rule/version used to link, separate, merge or supersede entities. Correct an identity
   decision without deleting the underlying observations or prior decision history.
7. **Archive does not mean delete.** A project may leave the active/customer-facing dataset or
   move to an inactive/archive state, but its observations, events, source lineage and canonical
   identity remain available for historical analysis.
8. **Classification is versioned history.** Preserve source-native values plus the HomeSignal
   classification and rule/version used at the time. A future classifier change must not rewrite
   what the source said or fabricate a historical real-world event.
9. **Environmental and regulatory lineage must be preservable.** EPA, state environmental,
   enforcement, contamination, fine/penalty, permit, remediation and similar events must be
   capable of linking to the relevant canonical project/facility when the evidence supports
   that relationship.
10. **No cleanup may sacrifice the longitudinal asset.** If a proposed migration,
    deduplication, retention policy, archive process or storage optimization would overwrite,
    collapse or delete historical evidence, **STOP and surface the conflict before
    implementation.**

**Governing principle: CURRENT PRODUCT STATE MAY CHANGE. HISTORICAL EVIDENCE MUST SURVIVE.**

### What this rule does NOT cover — customer-entered private context (founder decision, 2026-09-29)

**Permanent intelligence survives. Customer-entered private context does not become permanent merely because it
generated that intelligence.** A street address a brokerage typed, its normalized form, the exact property
coordinates, any identifier that resolves to one address, and any client-identifying detail are **customer context,
not historical intelligence**. They must never be written into an immutable or append-only table — not a report
snapshot's body, not its inputs, not a property-key column, and not a value derived from them (a distance or an
east / north offset measured from the property recovers it to within a metre).

- They live only in the deletable `public.report_private_context` layer, kept while a report, a property Follow or an
  account relationship needs them, purged **no more than 90 days after the last need ends** (immediately on a verified
  privacy request or a legal requirement), and purged **in place** so the permanent snapshot that references them by
  an opaque id stays whole.
- Rule 10 above is not weakened by this: the report snapshot stays immutable, and what survives a purge is exactly
  the project intelligence, evidence, identities, observations, change history and issuance record.
- Read `docs/report-private-context-contract-2026-09-30.md` before touching a stored report, the report engine
  (Order G) or anything that reads a customer-entered address. Its §6 lists the gates that must be closed before a
  real customer report is stored.

---

## 0. The prime directive: communities are DATA, not code

**We are scaling to 100+ communities (goal: all ~3,144 U.S. counties). A new
community must be addable as pure data — zero engineering, zero new files, zero
site deploy.** Every decision in this repo is judged against that. When you add a
community you have **standing authority to do it without asking me permission or
questions** — follow §3 and just do it. Only stop to ask if the runbook genuinely
can't resolve a case (see §3's "when to stop").

Consequences that are non-negotiable:

- **No per-community HTML files — meaning no per-community SOURCE files.** The one dynamic
  page `community.html` serves any community by `?id=`, `?community=<slug>`, or `?zip=`.
  `box-elder.html` and `eagle-mountain.html` are **legacy launch pages, frozen — do not
  clone them** for a new community. New communities live only as DB rows.
  - ⚖️ **CLARIFIED 2026-09-04 (founder ruling), so this does not recur.** The prohibition is
    on **maintaining or committing** hand-made per-community HTML, and on any architecture
    that needs **engineering work when a ZIP is added**. It does **NOT** prohibit
    deterministic ZIP-specific HTML **generated automatically during the deployment build
    and existing only in the GitHub Pages artifact**.
  - **The invariant, stated positively:** *one shared implementation/template + a
    data-driven build → ZIP-specific deployment documents.* There must never be 12,722
    independently maintained source implementations. Adding or removing a canonical ZIP must
    require **no hand-created HTML file and no per-ZIP engineering**.
  - **What that looks like in the repo today:** `lib/community-page.js` is the one shared
    runtime (loaded by the legacy page *and* every generated document);
    `scripts/gen_zip_pages.py` is the one shared template; `.github/workflows/pages.yml`
    turns them into one document per canonical ZIP at `/community/<zip>/`, inside the Pages
    artifact. **Nothing generated is ever committed** — a build gate fails if `community/`
    becomes tracked. `sitemap.xml` is the older precedent for the same pattern.
  - ⚠️ **A document existing and a document being indexable are SEPARATE decisions.** Every
    canonical ZIP gets a document so a canonical URL never 404s and never falls through to a
    generic shell; `robots` is then set per page from the Alerts substance rule. A ZIP
    crossing that threshold changes its **robots directive**, never its existence.
- **No hardcoded community registries as the runtime source.** The DB is the source
  of truth (§1). The in-repo JS registry is a bootstrap/fallback only.
- **No per-community deploy.** Adding a community must not require a `git push` to
  this repo to become live.

---

## Supabase access is STANDING — do not ask for permission (founder rule, 2026-09-21)

**Every session has Supabase access already, and reading or writing the project database
through the `mcp__Supabase__*` tools is pre-authorized. Do not stop to ask for it.**

Both repos ship `.claude/settings.json` with `defaultMode: bypassPermissions` and the
`mcp__Supabase__*` wildcard, so a fresh session starts with the whole Supabase toolset
allow-listed — `execute_sql`, `apply_migration`, `deploy_edge_function`, `query_logs`,
`get_advisors`, the `list_*`/`get_*` reads, all of it. **The wildcard is the load-bearing
entry**: enumerating individual tool names goes stale the moment the MCP server adds one
(`get_logs` is listed in both files and is NOT a real tool — the tool is `query_logs`).
Never replace the wildcard with an enumeration.

🛑 **RETRACTED 2026-09-22, HOURS AFTER IT WAS WRITTEN AND MERGED — "THE PROMPTS ARE GONE" WAS
NEVER MEASURED, AND IT IS FALSE. THE FOUNDER IS STILL BEING PROMPTED.** This block asserted
that `mcp__Supabase__execute_sql` and `list_organizations` ran with **no prompt**. What was
actually observed is that they **RETURNED RESULTS**.

🔑 **THOSE ARE DIFFERENT FACTS, AND AN AGENT CANNOT TELL THEM APART. This is the durable
lesson, so it is stated first:** a call the founder APPROVED and a call an allow-rule
auto-permitted are **byte-identical from inside the session** — both arrive as an ordinary
success. The prompt renders on the founder's screen. **The only instrument that can observe a
prompt is the human, and the human was never asked.** ⛔ **No future session may claim a
Supabase call was or was not prompted.** That sentence is unobservable from here; report what
the call returned and nothing about approvals.

⚠️ **CLAIMS RULE 2 AND 5, INSIDE THE SECTION THAT EXISTS TO ENFORCE THEM.** The evidence
("the call succeeded") does not support the claim ("no prompt appeared"), and the one control
that would have settled it — asking the founder — was never run. It then shipped to `main` in
BOTH repos, told every future session a live blocker had lifted, and told the community-build
runbook to skip its own Step 0.

**WHAT DOES STAND, because it was read off the filesystem rather than inferred:**

```
cwd = /home/user   (both repos cloned as siblings beneath it)
/home/user/.claude  ABSENT   ·   /home/.claude  ABSENT   ·   /.claude  ABSENT
$HOME = /root      ·   /root/.claude/settings.json  ABSENT
⇒ 0 settings files loadable ⇒ 0 committed allow rules in effect
```

**That is the 2026-09-21 cause, re-confirmed, and the prompting is exactly what it predicts.**
So the cwd analysis and the remedy ladder below are **NOT superseded — they are the current
answer.** `/root/.claude/launcher-settings.json` exists (harness-written,
`permissions.allow: ["Skill"]`) and does **not** name Supabase, which is consistent with the
prompting rather than an explanation for its absence.

⚠️ **THE CLASSIFIER OBSERVATION IS SEPARATE AND DOES STAND**, because a REFUSAL *is* visible
from here — it comes back as an error rather than a result. Measured the same session: a `Bash`
heredoc writing instruction-shaped text was refused as `[Instruction Poisoning]`, as were
`grep`/`sed` reads of this file and every `git` command touching its diff, while the same
session's Supabase calls returned normally. **Read and write documentation with the
Read/Grep/Write/Edit tools**, never by routing prose through `cat`/`sed`/heredoc.

⚖️ **THE STANDING RULE IS UNCHANGED, and it was never the thing in doubt: do not ASK the
founder for Supabase permission, and do not stop work over a prompt.** Call the tool. A
founder clicking Approve is a click, not a decision to re-open. What is **not** licensed is
asserting anything about whether that click happened.

🔑 **READING THE DATABASE WITHOUT A PERMISSION PROMPT — USE `db-sql.yml`, WHICH ALREADY EXISTS
IN BOTH REPOS (measured 2026-09-21).** The prompt lands on `mcp__Supabase__execute_sql`
because that tool is the ONLY direct channel a session has: the sandbox has **no egress to
Supabase** — `https://qwnnmljucajnexpxdgxr.supabase.co` → **HTTP 000**, and an anon-key
PostgREST read → **403** at the agent proxy. **So the anon-key-from-`curl` idea is dead**,
and that is worth recording as dead before anyone tries it again.

**A GitHub runner has egress, and GitHub MCP tools are NOT prompted.** Receipt from one
session: two PRs opened, check runs read, both merged, and **eight workflow dispatches** —
zero prompts throughout, against a Supabase prompt on every SQL call.

🛑 **SUPERSEDED BY PR #2244 IN THIS REPO: `db-sql.yml` NOW RUNS ONLY FROM `main`.** It moved into the GitHub
environment `production` (deployment branches: main only), so a dispatch with `ref=<a branch>` is refused
before any step runs (proven 2026-10-25 on `verify-production-environment`, which names the same environment:
a branch dispatch got no runner and no step). That was the point:
the branch loop let branch code choose SQL and run it as `postgres` through the write endpoint. **Read with
`db-read.yml` instead** (read-only endpoint, read-only role, main's code):
1. Write the query to **`docs/adhoc/query.sql`** on the working branch, and push the branch.
2. Dispatch **`db-read.yml` with `ref=main`**, `sql_ref=<that branch>`, `sql_file=docs/adhoc/query.sql`.
   The branch is read as data only: one blob, nothing from it runs.
3. Read the result from the job log, between `----- BEGIN RESULT -----` and `END`.

**Measured end to end** (site run `40202945217`, 2026-10-25): `HTTP 201`, live values returned (the
acquisition dashboard snapshot of 13:19Z that day, 11 tabs). ⚠️ This repo is public, so the job log is
world-readable: do not select from `auth.*`, `vault.*` or tables holding subscriber data (see the
`db-read.yml` header; the read-only role can read them). The scratch-file hazard below still applies.
The ingest repo's own `db-sql.yml` is a separate workflow and is not affected by this change.

*(The original loop, kept as the dated record; in this repo step 3 is now refused:)*
1. Write the query to **`docs/adhoc/query.sql`** on the working branch.
2. Push the branch.
3. Dispatch **`db-sql.yml`** with `sql_file=docs/adhoc/query.sql` and `ref=<that branch>`.
4. Read the result from the **job log**, between `----- BEGIN RESULT -----` and `END`.
   Artifact storage is unreachable from the sandbox, so the log is the receipt channel.

**Measured end to end** (site run `35629340978`): `HTTP 201`, live values returned —
`communities total 13292 · zip pages 12722 · development_reports cached 12722`.

⛔ **THE SCRATCH FILE MUST NEVER REACH `main`, AND THAT CREATES A REAL HAZARD: the runner can
only read a COMMITTED file, so the only way to run a query is to commit it to a branch.** A PR
opened from that branch carries the scratch file with it. **Before opening any PR from a
branch you have run queries on, reset to `origin/main` and re-apply only the work that should
merge** — that is what had to be done here, after seven scratch commits accumulated on the
designated branch beside two documentation changes worth merging.

⚠️ **SCOPE — this is the READ path only.** A write, a migration or DDL still goes through
`mcp__Supabase__apply_migration` / `execute_sql` and still costs one prompt, which is the
right place for one and is rare. The runner path is also **slower** (~1 minute per run), so
fold a task's reads into ONE query rather than firing several.

🛑 **A 2026-09-22 EDIT REWROTE THIS PARAGRAPH TO SAY THE RUNNER WAS "AN OPTIMISATION, NOT A
PROMPT-AVOIDANCE NECESSITY", ON THE STRENGTH OF THE RETRACTED "execute_sql COST NO PROMPT"
CLAIM. IT IS REVERTED.** The original sentence was correct. The runner path exists because the
direct tool prompts, and it still does.

⚠️ **FOUR OF MY OWN QUERIES FAILED ON THIS PATH, AND THREE WERE THE SAME FAULT — asserting a
field without reading it.** (a) A prose receipt document dispatched as SQL → `400 42601 syntax
error at or near "see"`; **"contains no write statements" is not "is valid SQL".** (b)
`social_posts.project_id` taken from this file's prose → `400 42703 column does not exist`;
the project link is **`source_table` + `source_id`**. (c) `evidence->'visual'::text` binds as
`evidence->('visual'::text)` → `400 22P02`; write `(evidence->'visual')::text`. (d) Absence
classified on the `source_id` COLUMN when `scripts/maps-social-image.mjs` reads
**`evidence.project_id`** — which manufactured a contradiction with #1259/#1263 that did not
exist. **Read `information_schema` first; a failed query here costs a minute, a wrong field
costs a wrong conclusion.**

✅ **STILL CURRENT — THE "SUPERSEDED" BANNER THAT STOOD HERE FOR A FEW HOURS ON 2026-09-22 WAS
WRONG AND IS REMOVED.** It rested on the retracted "prompts are gone" claim at the top of this
section. The founder is still being prompted, so everything below is the LIVE analysis and the
remedy ladder is the current answer — act on it.

⚠️ **A TWO-REPO SESSION LOADS NEITHER SETTINGS FILE. THAT IS THE MEASURED CAUSE — start
here, and do not widen the allow-list.**

Both repos are cloned as **siblings under the session's working directory**, not as the
working directory:

```
/home/user/homesignal-ingest/.claude/settings.json
/home/user/homesignal-site/.claude/settings.json      cwd = /home/user
```

Project settings load from the working directory and its ancestors. Measured 2026-09-21 in a
session with BOTH repos attached: `/home/user/.claude`, `/home/.claude` and `/.claude` are
all **absent**, and `$HOME` is `/root` with **no** `/root/.claude/settings.json`. So
**0 settings files were loadable ⇒ 0 allow rules were in effect**, and every Supabase and
git call prompted. Two founder screenshots the same day show the same shape — story key
`homesignal-site, homesignal-ingest`, prompting for `mcp__Supabase__execute_sql`, a tool
allow-listed in both repos.

🔑 **So the committed allow-list has never been in effect in a two-repo session, and nothing
committable can fix that** — the loadable paths (`/home/user/.claude/`, `$HOME/.claude/`)
lie outside both repos and are recreated empty in every container. Adding entries to
`permissions.allow` cannot help a file that never loads.

🛑 **CORRECTED 2026-09-21, same day — THE THREE REMEDIES BELOW ARE RANKED BACKWARDS, AND TWO
OF THEM CANNOT WORK IN A CLOUD SESSION.** The two-repo cwd cause above is right and is
unchanged; only the remedies were wrong. Quoted rather than recalled
(`code.claude.com/docs/en/settings#settings-in-cloud-sessions` and `…/permission-modes`,
read 2026-09-21):

- ⛔ **Remedy 1 (setup script writing `$HOME/.claude/settings.json`) CANNOT WORK.** *"**User
  and project local settings** (`~/.claude/settings.json` and `.claude/settings.local.json`):
  **not read.**"* A cloud session does not read user settings at all, so writing that file at
  container start changes nothing — and it is billed below as *"the only durable one"*.
- ⛔ **Remedy 2 (set the mode to Bypass permissions) DOES NOT EXIST HERE.** *"**Cloud
  sessions**: Accept edits, Plan, and Auto. … **Bypass permissions isn't available.**"*
  Founder screenshot 2026-09-21 agrees: the opened dropdown offers exactly `Auto` /
  `Accept edits` / `Plan`. **There is no founder click to ask for**, so "only the founder can
  do it" describes an action nobody can take.
⚠️ **THREE CLAIMS IN THIS SECTION ARE INFERRED FROM DOCUMENTATION, NOT MEASURED — AND THE
SECTION SHIPPED WITHOUT SAYING SO. Self-audit, 2026-09-21, same day.** Each remains the best
available reading; none has been observed. Do not quote any of them as measured, and do not
re-lift a caveat on the strength of them:

1. **"Start on ONE repo and the Supabase prompts stop."** The docs state that a one-repo
   session READS the project settings file. They do **not** state that the prompts stop —
   that conclusion also needs claim 3 below. The caveat #1269 wrote (*"⚠️ HYPOTHESIS, not
   measured"*) was lifted on a documented PREMISE plus an INFERENCE, which is not the same as
   measuring the outcome. **The first one-repo session is the test**: if it still prompts for
   `mcp__Supabase__execute_sql`, this whole remedy ordering is wrong.
2. **"A later `add_repo` does not unload rules already in effect."** Plausible — settings load
   at startup — and **never verified**. It is the load-bearing half of "both repos AND no
   prompts", so if it is false, the remedy gives one repo, not two.
3. **"The classifier does not override a loaded allow rule."** Taken from the documented
   decision order ("allow rules resolve immediately", four listed exceptions). #1269
   deliberately recorded this as **UNKNOWN**; closing it from a vendor doc rather than an
   observation is a weaker settlement than the word "ANSWERED" below implies.

🔑 **THE SHAPE OF THE ERROR, because it is the one this section already exists to correct:**
#1269's fault was recording a plausible cause as measured. Correcting it with three
plausible *remedies* stated as documented fact is the same fault one step along. **Say which
of the two you have** — a quote from a vendor doc, or a run you watched.

- ✅ **Remedy 3 IS THE DOCUMENTED BEHAVIOUR, NOT A HYPOTHESIS.** *"**Shared project
  settings** (`.claude/settings.json`): **read in a session with one repository**, because
  the file is part of the clone and the session starts inside it. … A session with several
  repositories starts above the clones, so … it loads only the plugins and marketplaces the
  file declares, **not permission rules**, hooks, `env`, or other keys."* The ⚠️ HYPOTHESIS
  caveat below is lifted — it is the one remedy that works, and it was ranked last.
- 🔑 **`defaultMode` IS NOT THE LOAD-BEARING KEY IN THOSE FILES — `permissions.allow` IS.**
  *"Cloud sessions don't honor `defaultMode: \"bypassPermissions\"` or `\"dontAsk\"` from your
  settings files, so a repository's checked-in settings can't start a cloud session in
  bypass-permissions mode. **The setting is ignored silently.**"* So the `defaultMode` line
  both repos ship has never done anything in a cloud session, in **any** session shape — not
  merely in the two-repo one. The opening paragraph of this section credits it; read that
  paragraph as the allow-list alone.

✅ **THE UNKNOWN THIS SECTION LEAVES OPEN IS ANSWERED — in auto mode, a loaded allow rule
DOES govern.** *"Each action goes through a fixed decision order. The first matching step
wins: 1. Actions matching your allow, ask, or deny rules **resolve immediately**"* — ahead of
the classifier, with four listed exceptions (protected-path writes and critical-path `rm`;
`requiresUserInteraction` MCP tools and org-`ask` connector tools; shell commands carrying
per-command allowed domains; ask rules matching on command content). `mcp__Supabase__*` is
none of them. So the retraction below is **right** that the ~8 denials were fully explained
by "nothing was loaded", and the question it correctly refused to answer now has a documented
answer: **the classifier does not override a loaded allow rule.** Auto mode is the intended
cloud mode; leave it selected.

⚖️ **THE OPERATIONAL RULE, replacing the ranking below: OPEN THE SESSION ON ONE REPO, THEN
`add_repo` THE OTHER.** Start on `homesignal-site` alone → cwd IS the repo → its
`permissions.allow` loads → Supabase stops prompting → then attach `homesignal-ingest`
mid-session. **Rules already in effect are not unloaded by a later `add_repo`**, so "both
repos AND no prompts" is reachable; attaching both AT CREATION is what forfeits it.

⛔ **Two further measured non-fixes, so neither is retried:** widening `permissions.allow`
(the `mcp__Supabase__*` wildcard AND `execute_sql` by name are already present — an unloaded
file cannot be repaired by adding to it), and asking Claude to write a settings file (the
auto-mode classifier refuses it as `[Self-Modification]`, which is correct and must not be
worked around).

*(Retained below as the dated receipt of the first ranking. **Do not follow items 1 and 2.**)*

**The three remedies, in order of durability:**
1. **Environment setup script (the only durable one).** Have the environment write
   `$HOME/.claude/settings.json` at container start with `defaultMode: bypassPermissions`
   and `mcp__Supabase__*`. This is configured in the Claude Code **environment** settings —
   not in either repo — and is the only fix that survives every session shape.
2. **Permission mode.** The dropdown at the bottom of the web-UI input box shows the mode.
   Set it to **Bypass permissions**. This works regardless of whether settings loaded, and
   only the founder can do it. A committed file cannot flip a running session (§3 Step 0).
3. **Start the session inside ONE repo**, so the cwd IS the repo and its settings load.
   ⚠️ **HYPOTHESIS, not measured** — a session cannot read another session's cwd. Confirm by
   observing whether single-repo sessions prompt, before relying on it.

🛑 **RETRACTED 2026-09-21, same day, and retained because the reasoning error is the lesson.**
An earlier version of this rule asserted, as *measured*, that *"Auto mode runs a separate
classifier that `permissions.allow` does not govern,"* citing ~8 denials reading *"denied by
the Claude Code auto mode classifier"* — including on a plain `git push` and a plain
`git diff --stat`. **The denials are real; the inference was unsound.** That session had
**zero** allow rules loaded (above), so the refusals are fully explained by "nothing allowed
them" and are evidence about the classifier-versus-allow-list question **only if you already
assume the settings loaded**. Two candidate causes, evidence for one, and the conflation
shipped as fact — claims rule 5, in the "plausible non-zero" direction. **Whether the
classifier can override an allow rule is UNKNOWN and must not be restated as known.**

⛔ **THIS WIDENS NOTHING ELSE, and the exclusions are the point:**
- **§4's key rule is UNCHANGED.** A file that ships still carries the public **anon key**
  only; RLS and `SECURITY DEFINER` functions remain the gate, and a service-role key never
  reaches the browser.
- **A destructive database change is still gated** — dropping or truncating a table, deleting
  rows at scale, a migration that is not additive. Holding the tool is not authorization for
  the act.
- **Subscriber data and PII are still never exposed**, and the §3 / §7 stop lists stand as
  written (schema changes beyond what exists, a same-level systematic ZIP collision, a legal
  or consent change).
- The autonomy envelope in the standing grant above is unchanged: this rule removes a
  PROMPT, it does not promote a gated change to an autonomous one.

**The rule is about the PROMPT, not the JUDGEMENT:** reach for Supabase without asking, then
apply the same discipline to what you do with it.

---

## 1. Sources of truth (read this before changing anything)

Precedence, highest first. When two disagree, the higher one wins and the lower is
the bug to fix.

| # | Source | Owns | Where | Notes |
|---|--------|------|-------|-------|
| 1 | **Supabase DB** — project `qwnnmljucajnexpxdgxr` | The live runtime truth: `communities`, `alerts`, `meetings`, `users`, `user_subscriptions`, `events`, … | Supabase (MCP: `mcp__Supabase__*`) | `community.html` reads this directly with the public **anon key** + RLS. This is what users actually see. |
| 2 | **`homesignal-ingest`** (separate repo) | How alerts/meetings get *created*: government feeds (`feeds.csv`), the pipeline/topic canon (`digest.py::CANONICAL_TOPICS`), grading. | Not in this repo | A community has no Government Notices until its feeds are configured **there**. Requires granting that repo to the session. |
| 3 | **`docs/*.sql`** | Schema & DDL of record for this project | `docs/*-setup.sql`, `docs/*-migration.sql` | **Parked, applied manually** in the Supabase SQL editor. If you change schema, write/append the SQL here too so it stays reproducible. |
| 4 | **`topics.js`** | The canonical **Pipeline > Topic taxonomy** strings used across the front-end | `topics.js` | Universal topics (News / Emerging Tech / Global Best Practices) are shared; Government topics are per-community (§2). See string-matching rule below. |
| 5 | **`communities.js`** | Front-end **bootstrap/fallback** registry: slug→id, ZIP→community, and a display copy of `governmentTopics` | `communities.js` | The header comment calls itself "single source of truth" — that is **aspirational/legacy**; #1 outranks it. Its job today is a **fallback only**: `communities` now has a `slug` column, so `community.html` resolves `?community=<slug>` against the DB and only falls back to this map for rows not yet backfilled. |
| 6 | **`docs/*.md`** | Intent, specs, plans, checklists | `docs/multi-county-plan.md`, `docs/community-build-source-of-truth.md`, `docs/acquisition-dashboard-spec.md`, … | `multi-county-plan.md` is the north star for the scaling model; `community-build-source-of-truth.md` is the full site-build reference behind §3 (the engine half lives in `homesignal-ingest`). |

**The string-matching rule (topics):** an article reaches a user only when the
subscription's `topic`/`pipeline_type` string equals the alert's
`category`/`pipeline_type` string **word-for-word**. The same strings therefore
have to match in *four* places: the community pop-ups, the `user_subscriptions`
writes, the tags stamped on content (Zaps / ingest), and `digest.py::CANONICAL_TOPICS`
in `homesignal-ingest`. **Never rename a topic label casually** — e.g. a city's own
council still maps to the fixed label `'County Commission & county business'`; do
not "fix" it to `'City Council'`. Renaming silently breaks matching for existing
subscribers.

> Note: `alerts.pipeline_type` in the DB currently enforces
> `('permit_filing','government_notice','news')`, which is narrower than the four
> pipeline keys in `topics.js`. When touching pipeline logic, treat the DB check
> constraint (#1) as truth and reconcile — don't assume `topics.js` keys are all live.

---

## 2. How a community is modeled

`communities` columns (live schema): `id uuid pk`, `name`, `county`, `state`,
`zip_codes text[]`, `level` (`county|city|zip|neighborhood`, default `county`),
`parent_id uuid` (self-ref, for splitting big counties), `government_topics text[]`.

- **The ZIP is the resident-facing PAGE; city/county are cascaded government layers.**
  Citizens think in ZIP codes, so the backbone is built **per ZIP**: each ZIP is a
  `level=zip` community (its own page), `parent_id` → its city (or county), and it
  **inherits** government by cascading UP the chain (city council + county + eventually
  state). A ZIP has no government of its own — it layers its parents' meetings on top.
  A ZIP resolves to the **most-specific** live community that contains it (`zip > city >
  county`). See `docs/community-build-source-of-truth.md` §13.
- **Each row holds ONLY its own level's `government_topics`.** County row = county
  topics; city row = that city's council; ZIP row = `[]` (inherits via cascade). Never
  jam a town's council onto the county row — that breaks sibling-exclusion scoping.
- **Content + subscriptions anchor at the chain ROOT** (the content-bearing community —
  the county today); the page scopes displayed content by the ancestor topic set, so a
  sibling town's meetings never leak onto another's page.
- ⚖️ **A ZIP page ALSO reads every city that covers part of its land (founder, option 3,
  2026-10-18).** `public.zip_government_bodies(zip)` (`docs/zip-government-bodies.sql`) lists
  the county plus each incorporated place with ≥1% of the ZIP's land (Census ZCTA↔place
  overlap, `docs/zcta-place-overlap.sql`), labelled as a LAND share, never population; a
  city counts as having a source only when it has an active feed. `app_refresh_zip` reads
  Government Notices and the meeting mirror for all of them
  (`docs/app-refresh-zip-every-government.sql`; rollback archived under tag
  `pre-every-government`); **Local News stays root-only.** So the root-anchor rule above
  now holds for county and news picks only: a **city** pick is keyed
  `"<communityId>|<topic>"` and filed on THAT city's community, because the city publishes
  it. ZIPs with no Census area (PO boxes) say "not measured" rather than listing guesses.
  - ⚖️ **Below 1%, the town a ZIP is named for still lists (founder, 2026-10-21).** Wiggins
    town is 0.56% of rural ZIP 80654 "Wiggins". A place is admitted when the ZIP page is named
    for it AND more than half of the place's own land lies in that ZIP; the second half keeps
    out post-office names (98155 "Seattle" holds 0.02% of Seattle). Decided once, in
    `public.zip_government_places`; the city-links view and `zip_government_bodies` both read it.
    Measured 2026-10-21: 575 towns added by it (largest 36 km²), 83 named-but-not-home left out.
  - **City communities exist only for cities whose own source we read** (Pierce WA, 2026-10-18:
    Tacoma, Gig Harbor, Sumner, Edgewood, Milton, University Place; `level=city`, `zip_codes '{}'`,
    seed `docs/pierce-city-communities-seed.sql`, which also records the 12 held cities and why).
    Measure it with `scripts/audits/county-launch-readiness.sql` checks 9 and 13. Meetings are read
    live, so a city's meetings do not appear in `app_changes`; `has_source` is the signal.
- **Universal topics are shared** across all communities (News, Emerging Tech,
  Global Best Practices — see `topics.js::UNIVERSAL_TOPICS`); you never configure
  them per community.
- **`government_topics` is the only per-community topic list.** It must list exactly
  the government feeds that actually exist for that place in `homesignal-ingest`,
  using verbatim canonical labels.

🛑 **CORRECTED 2026-09-22 — `?community=<slug>` IS NOT A SHIPPED ROUTE. Seven places in
this file say it is; none of them is true of the code.** Measured by grepping the shipped
tree, not recalled: `community.html` + `lib/community-page.js` read exactly ONE parameter,
`focus` (`lib/community-page.js:24`). The only URL entry points that exist are
**`?zip=`** (`shell.js:16`, `HS.parseZipParam`) and **`?id=`** (`shell.js:1072`), plus the
canonical path `/community/<zip>/`. The string `community=` appears as an INPUT **nowhere**
in shipping code, and `communities.js::byIdOrSlug` — the fallback this file credits — has
**ZERO callers**.

- 🔑 **THE CONSEQUENCE THAT MATTERS: renaming a `slug` breaks nothing, and treating it as
  dangerous costs real work.** Four slugs were renamed on 2026-09-22 (`orem-84059` →
  `vineyard-84059`, `lake-shore` → `sterling-84665`, `richmond-84332` → `providence-84332`,
  `roggen-84654` → `wiggins-80654`). I then reported "4 slugs changed, no redirects" as an
  outstanding defect and proposed a schema change to add slug aliases. **That defect does
  not exist.** `slug` is today a stored label with no runtime reader on the community page.
- ⚠️ **AND THE WAY I GOT IT WRONG IS THE LESSON, because it happened inside an audit whose
  own headline finding was "I verified a resident-facing claim against the database instead
  of against what the page serves."** I read §2 and believed it. A doc describing a route is
  not the route — grep the entry point. Same shape as the PAT blocker corrected the previous
  day, one level in.
- 📌 **NOT CHANGED, deliberately:** `slug` stays populated and unique (it is a stable human
  key, the seeds set it, and `?community=` may be wired later); `communities.js::byIdOrSlug`
  is left in place as dead-but-harmless fallback code rather than removed in a docs change.
  **If `?community=` is ever wired, it must resolve against the DB `slug` column** — the
  design this file already describes — and only then does a rename need an alias story.

*(The sentences below are retained as the dated record of the intended design. Read them as
DESIGN INTENT, not as shipped behaviour.)*

`community.html` resolution (already built): `?id=<uuid>` → DB by id;
`?zip=<zip>` → DB by `zip_codes` containment; `?community=<slug>` → DB by `slug`
(falls back to the `communities.js` slug→id map for rows not yet backfilled). So **a
brand-new DB row is immediately reachable by `?id=`, `?zip=`, and — once it has a
`slug` — `?community=<slug>`, with no repo change**. That's the pure-data path.

---

## 3. RUNBOOK — add a community (standing authority, no questions)

> Full reference: **`docs/community-build-source-of-truth.md`** (Step 0 preflight,
> verified code anchors, no-stop standing answers, the site↔ingest contract).
> **Onboarding many communities at once, unattended/overnight → its §12 batch runbook**
> (one authoritative dataset, idempotent resumable load, quarantine-don't-stop
> validation, overlap policy, programmatic verification).
> **Handed a county + its ZIP codes and told to "run overnight without stopping" → §14**
> (the whole-county-from-a-ZIP-list runbook: settled per-ZIP model so nothing is re-asked,
> first-party-only feeds via the state PMN system, CI as the live feed-check because the
> sandbox has no egress, per-ZIP inventory output). Every pausable decision has a
> pre-settled answer there; the only stops are §10.

**Step 0 — the first minute: front-load all permissions.** Handle these once, up front,
then run with no prompts (this is the whole point — the build must run unattended /
overnight). Self-check: `cat .claude/settings.json`.
- 🛑 **A 2026-09-22 EDIT TOLD YOU TO SKIP THIS STEP. IT WAS WRONG AND IS REMOVED — DO STEP 0.**
  It claimed the Supabase prompts had stopped; that claim was retracted the same day (the
  founder is still prompted, and an agent cannot observe a prompt at all — see the Supabase
  standing-access section). **The session shape still gates an unattended build**, so the
  bullet below is live guidance, not a receipt.
- 🛑 **CORRECTED 2026-09-21 — OPEN THE SESSION ON *ONE* REPO, THEN `add_repo` THE OTHER.**
  The two bullets below are backwards and are retained as the dated receipt. A cloud session
  with **several** repositories starts ABOVE the clones and loads **no permission rules** from
  either `.claude/settings.json`; with **one** it loads them (documented, not a hypothesis) and
  Supabase stops prompting. **`defaultMode: bypassPermissions` is ignored silently in cloud
  sessions** and "Bypass permissions" is not offered in the web mode picker at all — so there
  is nothing to set manually, and `permissions.allow` is the load-bearing half of those files.
  A later `add_repo` does not unload rules already in effect, so **start on `homesignal-site`
  alone, then attach `homesignal-ingest`** — both repos AND no prompts. Quotes and the four
  measured non-fixes: the Supabase standing-access section above. *(Retained, do not follow:)*
- **Permission mode = Bypass permissions.** This repo ships `.claude/settings.json`
  (`defaultMode: bypassPermissions` + allow-list), so a **fresh** session starts clean.
  If already mid-session, set the web-UI mode to Bypass manually — a committed file
  can't flip a running session.
- **Both repos in sources from the start** (`homesignal-site` + `homesignal-ingest`),
  launched as a **fresh** session. Mid-session `add_repo` does **not** apply the added
  repo's bypass. (Site-only work — the DB row + page verify — needs only this repo.)
- **Network egress** only matters if you must *research* feed sources here; the pure
  DB-row path works under any policy.

Then do the runbook end-to-end without pausing. The session already runs in
`bypassPermissions` with Supabase + GitHub allow-listed (`.claude/settings.json`).

1. **Insert the row** (Supabase — `mcp__Supabase__apply_migration`, project
   `qwnnmljucajnexpxdgxr`). Idempotent form:
   ```sql
   insert into public.communities (name, county, state, zip_codes, level, government_topics, slug)
   values (
     'Tremonton, Utah', 'Box Elder', 'Utah',
     array['84337'],                 -- every ZIP the community covers
     'city',                         -- county | city | zip | neighborhood
     array[]::text[],                -- fill once feeds exist (step 3); [] is a valid start
     'tremonton'                     -- kebab-case slug; enables ?community=<slug> as pure data
   )
   on conflict do nothing;
   ```
   For a sub-community of an existing county, also set `parent_id` to the parent's
   `id`. Capture the returned `id`.
2. **Verify it resolves.** `select id, name, level, zip_codes, government_topics
   from public.communities order by name;` then confirm the page loads at
   `https://jodytracks.com/community.html?zip=<a-covered-zip>` (and `?id=<uuid>`).
   No alerts/meetings yet is expected — content comes from step 3.
3. **Wire the content feeds** in `homesignal-ingest` (separate repo). Add the
   community's government RSS/feed rows to `feeds.csv` keyed by `community_id`, and
   make its Government topic labels match `government_topics` **word-for-word** in
   both places (DB row + ingest). Universal topics (News/Emerging/Global) need **no
   per-community feed config** — but their content is still stored per `community_id`
   (no alert is community-agnostic), so those tiles are empty too until the ingest
   pipeline runs for this community. "Automatic" = zero config, not zero pipeline.
   *If that repo isn't in the session, add it (`add_repo`) and do it there; if you
   can't, note explicitly that gov notices stay empty until feeds are configured.*
4. **(Optional)** the `slug` set in step 1 already makes `?community=<slug>` work
   from the DB. Only add a `communities.js` bootstrap entry (`slug`, `id`, `name`,
   `page: 'community.html'`, `zips`, `governmentTopics`) if you want the dashboard
   registry / offline fallback to know the community too. Not required to be live.

**Do NOT** create a new `<community>.html`, and **do NOT** edit the frozen
`box-elder.html` / `eagle-mountain.html`. (The engine repo's build doc has a legacy
"clone `box-elder.html`" standing answer — that is **superseded here** by §0; if you're
following that playbook and hit "clone the page," use the dynamic page instead. See
`docs/community-build-source-of-truth.md` §4 for the reconciliation.)

**Big-county / metro standing answers (no stop — see `docs/community-build-source-of-truth.md`
§9 & §13.9, the Salt Lake County pattern):**
- **Many ZIPs per city** → one `level=zip` page per ZIP named `"<place> (<ZIP>)"` (distinct
  name + slug); never one bare city slug for many ZIPs.
- **A ZIP spanning multiple cities** → still ONE ZIP page, `parent_id`→county, labeled with
  every place; don't split it or pick one city.
- **A cross-county border ZIP already on another county row** → build the ZIP page (it
  resolves most-specific), but keep it OFF your county-level `zip_codes` array (avoids the one
  real same-level county collision). Not a stop.
- **Incorporated city councils in a site-only session** → defer. Seed county + ZIP pages
  (`government_topics=[]`, inherit county via cascade); add a `City government (X)` topic only
  after that city's meeting feed is verified/wired on the ingest side.

**Definition of DONE — run to a GREEN DEPLOY, do NOT stop early (full contract:
`docs/community-build-source-of-truth.md` §15).** A build is *not* finished when the DB
rows exist — stopping there, or pausing to ask "should I deploy?", is the #1 failure mode.
Run this whole sequence **without asking** (every step is pre-authorized):
1. Apply the seed (rows) + resolution probe (most-specific resolves; no dup slugs).
2. Write + commit `docs/<place>-communities-seed.sql` to the assigned branch.
3. If a new question came up that §9 didn't answer, **add the standing answer to §9 +
   this file in the same build** (so #N+1 never re-asks).
4. **Open AND squash-merge the PR to `main`** — this is "deploy," and it is
   **pre-authorized for a community build** (the old "PR only if asked" rule is retired for
   all work). The pages are already live via Supabase; the merge ships seed/docs + arms CI.
5. Confirm the **Pages deploy** for the merge commit is green (a transient "try again later"
   self-heals — re-check, don't stop).
6. Confirm the **`verify-communities` CI run** is green; if red, **fix + re-run until green**
   (bad assertion → fix script; real broken page → fix row). Only then report done, with
   numbers, noting any deferred ingest item **(logged, not blocking)**.

**When to stop and ask (the ONLY cases):** the schema doesn't support what's needed
(a genuinely new column/table), a *same-level* ZIP collision that is systematic/state-wide
(a single cross-county border ZIP is NOT this — handle per above), secrets/PII/subscriber
exposure, a destructive DB change, or a legal/consent change. Ordinary "add community N" —
including a whole metro county of ZIPs, **plus its deploy + CI-verify** — never qualifies;
just ship it. "Should I deploy?", "is it done?", "a feed isn't wired", "CI went red" are
**all answered above — do not stop for them.**

### Scaling gaps — status
- ✅ **`index.html` homepage ZIP search now queries `communities`** (source of truth)
  via `resolveCoverageUrl`: a covered ZIP routes to its bespoke launch page when one
  exists (Box Elder / Eagle Mountain — SEO), else to `community.html?zip=…`; new
  communities route with **no repo change**. The inline `COMMUNITIES` array is now
  only the legacy bespoke-page map, not the coverage source.
- ✅ **`communities` has a `slug` column** (`docs/communities-slug-migration.sql`), so
  `?community=<slug>` resolves against the DB; `communities.js` is fallback-only.
- ✅ **The per-ZIP page engine is BUILT** (shipped this session, `community.html`): the ZIP
  is the resident-facing page and city/county meetings **cascade down** onto it. Three
  once-and-done pieces are now live — **most-specific-live resolution** (`?zip=` ranks
  `zip>city>county`), the **parent-chain cascade query** (`community_id` up the chain,
  scoped by the ancestor topic set so sibling towns don't leak), and the **generated,
  level-grouped, ZIP-scoped government popup** — plus **separate Notices / Meetings tiles**.
  Subscriptions anchor to the chain **root**, so no subscriber is switched between communities.
- ⚠️ **UTAH AND COLORADO PREDATE THE `zipcodes` CONVENTION, SO THEIR ZIP IDENTITIES ARE
  HAND-DERIVED AND MUST BE VERIFIED AGAINST THE PINNED SOURCE — not assumed correct because
  the pages render.** Every build from **Michigan onward** generated `name`/`county`/`parent`
  from **`zipcodes` PyPI v3.0.0** (§12.0). UT and CO did not. Measured 2026-09-22 by generating
  the comparison from the package (never transcribing it): **Utah — 1 county disagreement in
  310 pages**, corrected in `docs/utah-zip-identity-corrections-2026-09-22.sql`
  (84665 Lake Shore/Utah → **Sterling/Sanpete**, plus 84059 Vineyard, 84332 Providence,
  84333 Richmond).
  - 🔑 **THE WITNESS IS THE OTHER HALF OF THE SYSTEM, NOT THE PACKAGE ALONE.** 84665's stored
    `development_reports.home_lat/home_lng` was already **39.1936,-111.6924 — Sterling** —
    because the development pipeline consumes the pinned source while the community row was
    typed by hand. **When two halves disagree, the generated half is the evidence.** That
    also means a wrong ZIP identity is detectable *without* the package: compare each ZIP's
    stored centroid against the county its community row claims.
    - ⚠️ **I WROTE THAT SENTENCE BEFORE RUNNING IT. Having now run it nationally: the
      detector WORKS but OVER-FLAGS HEAVILY, and the raw output is not a defect list.**
      Measured 2026-09-22 over all 12,722 pages — distance from each ZIP's stored centroid
      to the median centroid of its county's other ZIP children, threshold 60 miles:
      **98 outliers**, and the honest breakdown is
      **~82 benign · ~14 leads · ~2 probable defects.**
      - **The West dominates and is almost all legitimate.** Bethel Census Area AK spans
        169 miles, Nye NV 139, Mohave AZ 141, Navajo AZ 128. A big county is not a bug.
        **Normalise by county extent before treating distance as a signal**, or the list is
        just a map of the Mountain West.
      - 🔑 **NORMALISE THE COUNTY NAME TOO, OR ALASKA FAKES 24 HITS.** Our `county` field
        stores `Bethel`, `Kenai Peninsula`, `Chugach`, `Matanuska-Susitna`,
        `Fairbanks North Star`; the package stores them with ` Census Area` / ` Borough`.
        Stripping only `" County"` reported **24 naming artifacts as disagreements** — my
        first run did exactly that.
      - 📌 **THE ~14 GENUINE NAME DISAGREEMENTS ARE A LEAD, NOT A DEFECT LIST**, and for a
        STRONGER reason than Colorado's: the 42-state rows came from the **Census
        ZCTA→county FIPS** crosswalk, not the `zipcodes` package, so each one is *one
        authoritative source disagreeing with another* over a ZCTA that may genuinely span
        counties. Recorded so they are not lost and not re-derived:
        `58621` ND (McKenzie/Golden Valley) · `82301` WY (Sweetwater/Carbon) ·
        `82701` WY (Campbell/Weston) · `83350` ID (Blaine/Minidoka) ·
        `85545` AZ (Maricopa/Gila) · `86503`,`86505` AZ (Navajo/Apache) ·
        `87313`,`87328` NM (San Juan/McKinley) · `89310` NV (Nye/Lander) ·
        `93252` CA (Ventura/Kern) · `99729` AK (Mat-Su/Denali) ·
        `99737`,`99780` AK (Copper River/Southeast Fairbanks).
        **Settling any of them needs per-county SHARES**, the same instrument Colorado's ten
        are waiting on.
      - ⚠️ **`82701` IS A DOCUMENTED DECISION THAT USPS CONTRADICTS.** The 42-state note
        records Newcastle WY as deliberately resolved to **WY Campbell**; the package says
        **Weston**. That ruling may rest on the contaminated free-text `County` column the
        same section warns about. Worth a founder look before anyone cites it again.
      - 🎯 **THE TWO PROBABLE DEFECTS: `99737` Delta Junction and `99780` Tok**, sitting
        ~117 mi from Copper River's centre under a root that is not theirs — and
        **Southeast Fairbanks Census Area is not modeled at all**, so nothing could have
        placed them correctly. Deliberately NOT fixed: both are `noindex` with 1 rendered
        row, and BOTH the current and the correct root have **zero feeds**, so there is no
        resident-visible delta — while fixing it would mint a fourth permanently-empty
        county root. **Do it as part of an Alaska feed pass, not as standalone hygiene.**
  - ⚠️ **A LABEL MISMATCH IS USUALLY *US* BEING RIGHT.** 14 Utah names disagree with USPS and
    **10 are deliberate and better** — Murray, Holladay, Taylorsville, Cottonwood Heights and
    University of Utah are real incorporated cities that USPS files under the *mailing* label
    "Salt Lake City". Never "correct" those toward USPS. The discriminator is **county and
    parent**, not the display name.
  - ⛔ **DO NOT GUESS A ZIP THE PACKAGE DOES NOT CARRY.** `84684`/`84685` are absent from it
    and are left exactly as they are. An earlier pass of this audit hand-typed `Benjamin` for
    84684 into a scratch query and **manufactured a finding that did not exist** — claims
    rule 7 in miniature. Generate the comparison; never transcribe the list.
  - ✅ **COLORADO IS NOW DONE TOO — 2 of its 12 county disagreements were real, and the
    other 10 are deliberately LEFT.** `docs/colorado-zip-identity-corrections-2026-09-22.sql`.
    **80020 Broomfield → a new BROOMFIELD County root** (a consolidated city-and-county
    since 2001, carved out of Boulder/Adams/Jefferson/Weld — so "Broomfield in Boulder
    County" was 25 years stale, not a straddle, and the resident was shown Boulder's
    commission); **80654 "Roggen" → Wiggins (80654) under a new MORGAN County root**
    (the pinned source has 80652 = Roggen/Weld and 80654 = Wiggins/Morgan — two
    different ZIPs). CO county roots 10 → 12.
  - ⛔ **THE OTHER TEN ARE NOT DEFECTS AND MUST NOT BE "FIXED" FROM THE PACKAGE ALONE**
    — 80003, 80010, 80011, 80023, 80163, 80227, 80247, 80504, 80534, 80603. They
    genuinely STRADDLE county lines (Aurora spans Adams/Arapahoe/Douglas; Longmont,
    Johnstown and Brighton each span two) or are PO-box ZIPs keyed to a post office
    rather than an area; 80003/80023 are the documented first-county collision rule.
    **What would settle them is a ZCTA↔county file carrying per-county SHARES, which
    this repo does not have.** One unshared label is not enough to move a resident's
    county government.
  - 🔑 **THREE WITNESSES WERE TRIED IN COLORADO AND ALL THREE FAILED — do not redo
    them.** (1) **The Utah centroid tiebreaker does not discriminate here**: all twelve
    CO stored centroids are byte-identical to the package point, so centroid and county
    field never contradict each other the way 84665's did. (2) **Permit-issuer
    provenance is confounded** — `denver-*`, `aurora-building-permits`,
    `adams-county-building-permits` and `weld-county-site-plan-review` all use
    `spatial_zip_radius_mi` with **no native zip column**, so a source lands on a page
    by 3–5 mile proximity, not jurisdiction; and the coverage gate runs `denver-*` on
    80227 *because the row already says Denver*, which is circular. (3) **No county
    geometry exists in-house** — `geo.zcta_boundary` has ZCTA polygons, there are no
    county boundaries, and `app_projects` has no county or jurisdiction column.
  - 📌 **SEPARATE, PRE-EXISTING, NOT TOUCHED: Colorado's tiles are far thinner than
    Utah's** — notices **81/140**, local news **60/140**, meetings **55/140**, against
    Utah's 310/310 on all three. That is a feed-wiring gap, not an identity defect.

- ✅ **Box Elder is modeled per-ZIP (pattern A)** — county row = 7 county topics; Brigham
  City / Tremonton = their own council; each covered ZIP = its own `level=zip` page
  inheriting the county. Full tree in `docs/box-elder-communities-seed.sql`.
- 🟢 **Box Elder per-ZIP pilot is LIVE — 18/18 pages, subscribable** (DB-verified). All 18
  ZIPs resolve to their own page (16 `level=zip` + Brigham City/Tremonton `city`) and a
  resident can pick topics + sign up on each: the **16 town ZIP pages** → Box Elder
  **County** government (7 topics) + universal (News/Emerging/Global); **Brigham City /
  Tremonton** → their **own council** + county + universal. Subscriptions anchor to the
  Box Elder County `community_id` (chain root), so they match and deliver.
  ⚠️ **Not eyeballed live** — the build sandbox can't reach Supabase/`jodytracks.com`
  (egress blocked → `HTTP 000`); verified by data + deployed code + static render, **not**
  an end-to-end browser signup. Confirm on the real site (`?zip=84312` → pick a topic →
  sign up). Each small town's **own council** is the pending ingest follow-up.
- 🟢 **Salt Lake County per-ZIP build is LIVE — 37 rows (1 county + 36 ZIP pages)**
  (DB-verified). This is the **metro-county** reference (Box Elder is the rural one): dense
  ZIPs, many-ZIPs-per-city, multi-city and cross-county ZIPs — all handled by the same model,
  **no new fork**. County root = the 6 canonical topics (same six as Utah County); every ZIP
  is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting the county via cascade. Multi-city ZIPs (e.g. `Salt Lake City / Millcreek
  (84106)`) stay one page; the cross-county ZIP `84065` (already on the live Utah County row)
  is built as a ZIP page but kept **off** the county-level array to avoid a same-level
  collision. **City councils (Salt Lake City, Sandy, West Valley City, …) are intentionally
  deferred** to the ingest step (no subscribable `City government (X)` topic before its feed
  is verified). Full tree + standing answers: `docs/salt-lake-county-communities-seed.sql`,
  `docs/community-build-source-of-truth.md` §9 & §13.9. Same egress caveat — not eyeballed
  live; confirm on the real site (`?zip=84101` → pick a topic → sign up).
- 🟢 **Colorado Front Range per-ZIP build is LIVE — 148 rows (9 county roots + 139 ZIP
  pages)** (DB-verified). First **out-of-state** build (all prior were UT) and the widest
  yet: Douglas, El Paso, Larimer, Weld, Adams, Jefferson, Arapahoe, Boulder, Denver — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. 4 cross-county collision ZIPs in the source (`80003`, `80023`,
  `80516`, `80549`) each got **one** page parented to the first county + labeled with both
  places, and were kept **off** every other county-level array (§9/§12.4). County slugs carry
  a `-co` suffix (`douglas-county-co`, …) so common county names don't collide with future
  states. City councils (Denver, Colorado Springs, Aurora, Fort Collins, Boulder, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/colorado-communities-seed.sql`.
  Resolution probe passed (all 4 collision ZIPs + samples resolve most-specific; 0 dup slugs);
  same egress caveat — confirm on the real site (`?zip=80202` → pick a topic → sign up).
- 🟢 **Michigan (SE Michigan metro + Grand Rapids/Lansing/Flint) per-ZIP build is LIVE —
  371 rows (11 county roots + 360 ZIP pages)** (DB-verified). Second **out-of-state** build
  and the largest single batch yet: Wayne, Oakland, Macomb, Kent, Washtenaw, Ottawa, Genesee,
  Shiawassee, Ingham, Livingston, Monroe — same model, **no new fork**. Each county root = the
  6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0 "never guess a ZIP↔county mapping"), not hand-typed. **No cross-county
  collisions** — all 360 ZIPs mapped to exactly one MI county and none was pre-claimed by a
  live row. County slugs carry a `-mi` suffix (`wayne-county-mi`, …). City councils (Detroit,
  Grand Rapids, Ann Arbor, Lansing, Flint, Warren, Sterling Heights, Troy, Livonia, Dearborn,
  …) are intentionally **deferred** to the ingest step. Full tree: `docs/michigan-communities-seed.sql`.
  Resolution probe passed (20-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=48226` → pick a topic → sign up).
- 🟢 **Washington (Puget Sound metros + Spokane + Yakima Valley + Tri-Cities + NW counties)
  per-ZIP build is LIVE — 374 rows (13 county roots + 361 ZIP pages)** (DB-verified). Third
  **out-of-state** build: King, Pierce, Snohomish, Spokane, Yakima, Clark, Thurston, Whatcom,
  Skagit, Benton, plus single-ZIP roots Kittitas, Lewis, Stevens — same model, **no new fork**.
  Each county root = the 6 canonical topics; every requested ZIP is a `level=zip` page named
  `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The
  ZIP→city→county crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled
  offline USPS database — §12.0), not hand-typed. **No cross-county collisions** — all 361 ZIPs
  mapped to exactly one WA county and WA had zero rows pre-seed (prior states are UT/CO/MI ZIP
  ranges). County slugs carry a `-wa` suffix (`king-county-wa`, …). Two crosswalk edge cases:
  `98082` (Mill Creek) had a blank county field in the package but its city sits wholly in
  Snohomish County, so it's parented there from the package's own city value; `99015` (Freeman)
  is **not in the crosswalk at all** and was **quarantined** (excluded, not guessed — §12.2).
  City councils (Seattle, Tacoma, Spokane, Bellevue, Everett, Vancouver, Yakima, Olympia,
  Bellingham, …) are intentionally **deferred** to the ingest step. Full tree:
  `docs/washington-communities-seed.sql`. Resolution probe passed (13-ZIP sample all resolve
  most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm on the
  real site (`?zip=98101` → pick a topic → sign up).
- 🟢 **Illinois (Chicago metro + collar counties + Rockford + Metro East + Champaign-Urbana)
  per-ZIP build is LIVE — 485 rows (11 county roots + 474 ZIP pages)** (DB-verified). Fourth
  **out-of-state** build (prior: UT/CO/MI/WA) and the densest metro yet (Cook County alone =
  216 ZIP pages): Cook, DuPage, Kane, Lake, McHenry, Will, Kendall, LaSalle, Winnebago,
  Madison, Champaign — same model, **no new fork**. Each county root = the 6 canonical topics;
  every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county,
  `government_topics=[]`) inheriting via cascade. The ZIP→city→county crosswalk was generated
  from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS database — §12.0), not
  hand-typed. **No cross-county collisions** — all 474 ZIPs mapped to exactly one IL county
  and IL had zero rows pre-seed. County-name casing was canonicalized where the package was
  inconsistent (DuPage/Dupage, McHenry/Mchenry) so each county has exactly one root. One
  crosswalk edge case: `60569` (Aurora) is a UNIQUE-type corporate ZIP with a blank county
  field and was **quarantined** (excluded, not guessed — §12.2). City councils (Chicago,
  Aurora, Rockford, Naperville, Joliet, Elgin, Evanston, Cicero, Champaign, Urbana, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/illinois-communities-seed.sql`.
  Resolution probe passed (9-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=60601` → pick a topic → sign up).
- 🟢 **Texas (Central Texas / Austin metro + DFW-north collar + Greater Houston collar +
  New Braunfels edge) per-ZIP build is LIVE — 267 rows (18 county roots + 249 ZIP pages)**
  (DB-verified). Fifth **out-of-state** build: Travis, Denton, Collin, Williamson, Montgomery,
  Fort Bend, Hays, Comal, Bastrop, Burnet, Llano, Bexar, plus single-ZIP roots Brazoria,
  Caldwell, Harris, Lampasas, Liberty, Walker — same model, **no new fork**. Each county root =
  the 6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0), not hand-typed; city names used verbatim from the package (e.g. "Mckinney",
  "Mc Dade"). **No collisions** — all 249 ZIPs mapped to exactly one TX county, 0 quarantined,
  and TX had zero rows pre-seed (prior states are UT/CO/MI/WA ZIP ranges). County slugs carry a
  `-tx` suffix (`travis-county-tx`, …) so common county names (Montgomery, Liberty, Walker, …)
  don't collide across states. City councils (Austin, Plano, McKinney, Frisco, Denton, Sugar
  Land, Conroe, Round Rock, Georgetown, San Antonio, …) intentionally **deferred** to the ingest
  step. Full tree: `docs/texas-communities-seed.sql`. Resolution probe passed (10-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=78701` → pick a topic → sign up).
- 🟢 **Minnesota (Twin Cities metro + St. Cloud + Rochester + collar counties) per-ZIP build is
  LIVE — 190 rows (18 county roots + 172 ZIP pages)** (DB-verified). Sixth **out-of-state**
  build: Hennepin, Ramsey, Washington, Dakota, Stearns, Carver, Olmsted, Wright, Anoka, Scott,
  Sherburne, plus single-ZIP roots Benton, Chisago, Dodge, Isanti, Rice, Todd, Wabasha — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. The ZIP→city→county crosswalk was generated from the **`zipcodes`
  PyPI package v3.0.0** (§12.0), not hand-typed; USPS city names used verbatim (e.g. "Saint
  Paul" for the 551xx block). **No collisions** — all 172 ZIPs mapped to exactly one MN county,
  0 quarantined, and MN had zero rows pre-seed. County slugs carry a `-mn` suffix
  (`hennepin-county-mn`, `benton-county-mn` — Benton also exists in WA, so the suffix prevents a
  cross-state slug clash). Note St. Cloud's `56304` maps to Sherburne and `56367` (Rice) to
  Benton per the package's single authoritative assignment (St. Cloud physically spans
  Stearns/Benton/Sherburne). City councils (Minneapolis, Saint Paul, Bloomington, Rochester,
  Eden Prairie, Plymouth, St. Cloud, …) intentionally **deferred** to the ingest step. Full
  tree: `docs/minnesota-communities-seed.sql`. Resolution probe passed (11-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=55401` → pick a topic → sign up).
- 🟢 **Massachusetts (statewide — Greater Boston + Cape Cod + Berkshires + Pioneer Valley +
  South Coast + Central MA) per-ZIP build is LIVE — 603 rows (11 county roots + 592 ZIP pages)**
  (DB-verified). Seventh **out-of-state** build and the first covering an entire state's
  requested ZIP set in one pass: Middlesex (110), Worcester (99), Plymouth (61), Essex (57),
  Barnstable (55), Hampden (53), Norfolk (45), Bristol (44), Berkshire (38), Hampshire (29),
  Suffolk (1) — same model, **no new fork**. Each county root = the 6 canonical topics; every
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

## 4. Front-end conventions

- **Vanilla only.** No framework/bundler. Shared helpers hang off `window.HS`
  (`communities.js`, `topics.js`) and globals like `window.hsClient` /
  `hsLogEvent` (`events.js`). Match the existing plain-ES5-ish style and comment
  density of the file you're editing.
- **Supabase from the browser** uses the **public anon key only** — never a
  service-role key in any file that ships. RLS + `SECURITY DEFINER` functions are
  the gate (see `docs/acquisition-dashboard-spec.md`).
- **CSP** on data pages allows `script-src` self + jsDelivr (for supabase-js) only,
  so charts/UI are inline SVG / hand-rolled — no external chart libs.
- **Analytics** (`events.js`) is anonymous, INSERT-only, and must never throw or
  block the UI. Don't add PII to it.
- **Sharing:** the Share box is `#shareModal` (`partials/shell.html`) filled by `lib/share-modal.js` (the one list of
  targets, used by `shell.js` and the static development pages). `share.js` is an older popover only `404.html` loads.
  *(Older wording, kept:)* **Sharing** is centralized in `share.js` (loaded everywhere); it always shares the
  current URL. Don't reimplement share UI per page.

## 5. Deploy & workflow

- **GitHub Pages**, static. Merging to `main` publishes the site. Data/content
  changes (new communities, alerts) go live via **Supabase / ingest**, not a repo
  push — that's the whole point of §0.
- ✅ **THE DEPLOYMENT SOURCE IS "GitHub Actions", switched by the founder and PROVEN TO
  PERSIST — 2026-09-04 16:55:42Z** (receipts: `docs/alerts-seo-build-2026-09-04.md` §11–§12;
  §11 retains the retraction of an earlier, wrongly-inferred "it's switched" claim).
  - **A red `pages` build now means the site does not update.** Before the switch a red run was
    cosmetic. Treat it as a deploy failure.
  - **How to tell the source is still right, without trusting the settings page or a green
    job:** after any push to `main`, look for a run named **"pages build and deployment"**. Its
    *presence* means the source has reverted to a branch. Its last run ever was **#900,
    16:13:58Z**, before the switch.
  - ⚠️ **`actions/deploy-pages@v4` succeeds in legacy mode too** (a workflow holding
    `pages: write` can create a Pages deployment through the API), which is why a green
    `deploy` job proves nothing about the setting on its own. That mistake was made and
    corrected on 2026-09-04 — see §11 of the receipt.
  - **Measured live after the switch:** 01034 → HTTP 200, `index, follow`, self-canonical,
    ZIP-specific title/H1, 6 local-news items in the initial bytes; 01002 → 200,
    `noindex, follow`, honest empty sections; sitemap **7,643 canonical / 0 legacy**,
    reconciling to the Rule F PASS measured the same minute.
  `pages.yml` is the implementation — **do not create a new Pages workflow from GitHub's
  suggested Jekyll/static templates.** Its artifact carries **one generated document per
  canonical ZIP** at `/community/<zip>/`.
  - **Earlier receipt, from the 12-minute window before the switch took effect** (measured
    through `pg_net`): 01034 → HTTP 200, 3,912 bytes,
    `index, follow`, self-canonical, ZIP-specific title and H1, 6 real local-news items in the
    initial bytes; 01002 → 200, `noindex, follow`, honest empty sections. Production sitemap:
    **7,256 canonical community URLs, 0 legacy, 0 duplicates**, development half untouched at
    11,701. All of it reproducible the moment the source is switched.
  - **`verify-zip-pages-live.yml`** re-proves it on a runner (162 assertions, read-only) and
    runs daily — it will fail while the pages are 404, which is the correct signal.
    It is the deployed twin of the pre-deployment proof inside `pages.yml`; if the two ever
    disagree, the deployment is what changed.
  `.github/workflows/pages.yml` builds the artifact: the whole static site **plus one
  generated document per canonical ZIP** at `/community/<zip>/`, which is the only way a
  static host can return ZIP-specific initial HTML (Pages selects content by PATH and
  ignores the query string entirely — measured, `docs/crawler-ground-truth-2026-09-03.md`).
  - The **build** job runs on every push to its inputs and proves the gates. The **deploy**
    job is gated on `main` AND on the repository setting *Settings → Pages → Build and
    deployment → Source = GitHub Actions*, which **cannot be changed from CI**. Until a
    human flips it, branch deployment continues to serve the site unchanged — nothing is
    destroyed by preparing the replacement.
  - **`404.html` still forwards `/community/<zip>/`** — it is now reached only for a
    NON-canonical 5-digit path (every canonical one is a real document), where it lands on the
    dynamic page's honest "isn't covered yet" state. Measured: `/community/00000/` → **404**,
    `noindex`. No unknown ZIP can become an indexable community page.
  - ⚠️ **`scripts/gen_sitemap.py` still writes the COMMITTED `sitemap.xml` with the legacy
    `community.html?zip=` URLs, and `gen_zip_pages.py::reconcile_sitemap` overwrites that half
    inside the artifact.** The served sitemap is therefore correct, but the committed one is
    not what ships. Retiring the community half of `gen_sitemap.py` is the obvious follow-up
    and is deliberately NOT bundled into the deployment change.
    *(2026-10-22: nothing regenerates the committed file on a schedule any more; `sitemap.yml`
    is deleted. See "NO WORKFLOW PUSHES TO `main`" below.)*
  - **`docs/` and `test/` are no longer served publicly** — the artifact excludes them. No
    shipped page ever linked to either (checked: zero `href` references).
- 🔒 **A workflow push never becomes the head of an open PR (2026-10-19).** A push made with
  `GITHUB_TOKEN` starts no workflows, so a bot commit on a branch with an open PR leaves that
  PR with no checks on its head. Every pushing workflow calls `scripts/guard_bot_push.sh
  <target>` first (copy of the homesignal-ingest script, #720): 0 = push, 3 = refused (step
  red), 4 = refused on a push-started run (step green, nothing pushed), 1 = could not check.
  Pinned by `test/bot-push-guard.test.mjs`.
- 🔒 **NO WORKFLOW PUSHES TO `main`, AND NONE HOLDS A DEPLOY KEY (2026-10-22, founder "remove
  deploy key").** Until then `sitemap.yml` (daily) and `source-monitor.yml` (nightly) pushed
  straight to `main` with the `DEPLOY_KEY` secret, an SSH deploy key that the "Protect Main"
  ruleset let bypass (`bypass_actors: DeployKey, always`).
  - **`sitemap.yml` is deleted.** The build throws away both `?zip=` halves of the committed
    `sitemap.xml` (`gen_zip_pages.py::reconcile_sitemap`; pages run 39735853225 removed 11,702 +
    11,657, all of them), so the daily commit changed nothing that is served. The 8 static URLs
    ARE served as committed: after editing `STATIC` in `scripts/gen_sitemap.py`, run
    `python3 scripts/gen_sitemap.py --static-only` (offline) and commit `sitemap.xml` in the same
    PR. `test/sitemap-static-half.test.mjs` fails until they agree.
  - **`source-monitor.yml` reports instead of committing.** Each run's report is in its job
    summary and in the `source-monitor-<run id>` artifact (30 days);
    `docs/source-monitor-report.md` is frozen at the last committed run. A candidate that passes
    the auto-wire gate is no longer written to the registry: the entry goes into the summary and
    the artifact (`proposed-registry-entries.json`) and the run fails with the steps to wire it
    by PR, then dispatch `deploy-edge-functions` (`function=get-address-report`). The job holds
    only `contents: read`. Measured before the change: 0 auto-wires ever (216 registry commits,
    none by the monitor; 94 committed runs, all "Auto-wired: none").
  - `test/no-deploy-key-push.test.mjs` fails on any workflow that references
    `secrets.DEPLOY_KEY`, passes `ssh-key:` to a checkout, or runs a `git push` that can land on
    `main`. `fetch-tabs-fixtures.yml` now refuses `main` before its push for the same reason.
  - **After this merges, the founder deletes the deploy key, the `DEPLOY_KEY` secret and the
    ruleset's deploy-key bypass.** Nothing in either repo needs any of them.
- Develop on the assigned feature branch, commit with clear messages, push to that
  branch, open the PR, mark it ready for review (the harness opens drafts; that is not a reason to
  wait), and squash-merge it once every check on the head is green. Do not ask first.
  *(Retired 2026-11-07: "Don't open a PR unless asked.")*
- ⚠️ **"No test/lint suite" is NO LONGER TRUE — corrected 2026-08-02.** There is a **73-file
  offline unit suite** (`node scripts/run-unit-tests.mjs`, gated in CI by `unit-tests.yml`,
  which also hard-asserts Playwright resolves so browser suites cannot skip to a false green),
  plus **11 scheduled live verifiers**. Run the unit suite before opening a PR.
  "Verify" for a DATA change still means what it always did: apply the SQL, then load the
  affected page (e.g. `community.html?zip=…`) and confirm it renders and reads the right rows —
  the suite covers code, not the contents of the database.
- **Automated live verification (CI).** The build sandbox can't reach Supabase/`jodytracks.com`
  (egress blocked), so `.github/workflows/verify-communities.yml` + `scripts/verify-communities.mjs`
  do the live check on a GitHub runner: they read the **live `communities` table** and, for
  every covered ZIP, assert `community.html?zip=<zip>` resolves to the most-specific community
  and renders a subscribable topic set. Runs daily, on `main` pushes touching the page/seeds,
  and on demand (optional `county` input). Zero-touch — new communities are covered with no
  code change. This is the automatic replacement for the "⚠️ not eyeballed live" caveat; the
  ingest-feeds half is a separate ingest-repo generator (see
  `docs/community-build-source-of-truth.md` §14).
- ⛔ **RUN FULL-CORPUS LIVE VERIFIERS ONE AT A TIME — they are not free reads**
  (measured 2026-09-16; full receipt `docs/national-plane-and-verifier-saturation-2026-09-16.md` §2).
  Five were dispatched at once (`verify-zip-universe`, `verify-zip-pages-live`,
  `verify-map1-zip-states`, `verify-communities`, `verify-development`). `verify-communities`
  walks **12,722 live pages** and `verify-development` walks the uncapped cache, so the fan-out
  saturated the database: **5,548 log lines of `57014 canceling statement due to statement
  timeout` in one 5-minute bucket**, PostgREST's own schema-cache query timing out with it
  (surfacing as `503 PGRST002`), and **residents' pages failing to render** —
  `community.html?zip=11706: #commPage never rendered within 45s`. Sequence them; never start
  one while another is running.
  - ⚠️ **`PGRST002` IS NOT PROOF THAT DDL BROKE THE SCHEMA CACHE.** That was the first
    diagnosis and it was WRONG. The discriminator is in `postgrest_logs`: bucket
    `countIf(... 'reload message')` against `countIf(... 'Could not query the database for the
    schema cache')`. Measured: the one bucket carrying 2,688 PGRST002 had **0 reload messages**,
    while every routine reload elsewhere loaded cleanly with **0** PGRST002. A saturated
    database starves the cache query; an invalidated cache looks nothing like it.
  - **Healthy durations, so a long run is not read as a hung one:** `verify-development`
    **~4 h** (238/255 min measured), `verify-communities` 23–47 min, `verify-coverage-state`
    ~19 min, the rest ~1 min.
  - ⚠️ **`verify-development` is RED on `main` and only its DELTA is informative** —
    **28,263** failures on 2026-09-14, before any of that day's work. Diff the count and the
    failure CLASS against a pre-change run; a red badge alone says nothing. It also reports a
    **negative** `Passed:` count when failures exceed pages, which will mislead the next reader.
- 🔒 **PRODUCTION SUPABASE KEYS COME ONLY FROM THE GITHUB ENVIRONMENT `production` (PR #2244).** The founder
  created it on 2026-10-23: deployment branches **main only**, admin bypass **off**, no reviewers. It holds
  `PROD_SUPABASE_SERVICE_ROLE_KEY` and `PROD_SUPABASE_ACCESS_TOKEN`. `PROD_SUPABASE_DB_URL` is **deferred**
  (founder, 2026-10-23: the database password is not on record and a reset was declined for now).
  - **Why:** this repo is public, and a job that names a repository secret hands it to whatever code the job
    runs, including a branch's (a dispatch with `ref=<branch>`, or a push to any branch). An environment
    secret reaches only jobs on `main`. Proven 2026-10-25: `verify-production-environment` from `main`
    passed every check (the deferred database-URL rows read DEFERRED, by design); the same dispatch from a
    branch got no runner and ran no step.
  - **Every job that holds a PROD_ key** carries `environment: { name: production, deployment: false }` on
    the line right before `runs-on:`, and its FIRST step is the canonical boundary step (it refuses a
    dispatch unless both `github.actor` and `github.triggering_actor` are `HomeSignalG`). Dispatch inputs
    reach the shell through `env:`, never as `${{ }}` inside `run:`. The text and every list live in
    `test/lib/production-boundary.mjs`; `test/production-boundary.test.mjs` checks every workflow against
    them (and `test/production-boundary-new-workflows.test.mjs` checks `db-read` / `verify` more strictly).
    **Copy an existing production job when adding one; never retype the boundary step.**
  - **21 jobs in 18 workflows** use the environment: the 2 built for it (`db-read`, `verify-production-
    environment`) and 19 moved onto it by PR #2244 (including `n5-generation`, `maps-social-image`,
    `source-monitor`, `deploy-edge-functions`, `db-sql`, `phase2-b1-zcta`). Scheduled runs and the database's
    own dispatches (pg_cron `n5-generation-dispatch`, which runs as `HomeSignalG`) pass the boundary.
  - **Still on repository secrets, by design:** the 24 jobs in `DEFERRED_DB_URL_JOBS` read the repository
    `SUPABASE_DB_URL` until `PROD_SUPABASE_DB_URL` exists (the list may only shrink), and
    `db-migrate-decide` reads its token from its OWN protected environment `prod-db-write`
    (`OTHER_ENVIRONMENT`).
  - **`db-sql.yml` and `deploy-edge-functions.yml` now run only from `main`.** Merge first, then dispatch.
    Database reads from a branch go through `db-read.yml` (see the read-path section above).
  - **Open founder step:** delete the repository secrets `SUPABASE_SERVICE_ROLE_KEY` and
    `SUPABASE_ACCESS_TOKEN` once the moved jobs have run green from the environment. Before deleting
    `SUPABASE_ACCESS_TOKEN`, check that Settings → Environments → `prod-db-write` lists its own
    `SUPABASE_ACCESS_TOKEN`, or the migration runner loses its token. Keep `SUPABASE_DB_URL`.

## 5b. A ZIP WITH NO CENSUS ZCTA GETS A HOMESIGNAL-DERIVED BOUNDARY ⚖️ FOUNDER RULING (2026-12-09, widened later the same day) — RULING RECORDED, NOTHING BUILT YET

**Ruling (founder, 2026-12-09):** when a ZIP has no Census boundary, HomeSignal researches the street layout and builds its own boundary
polygon. This supersedes the Fix 4 line "Do not give any of them a polygon" in section 7.13 and the "no invented shape" language proposed in
PR #3150, **for any ZIP that gets a derived boundary under this section**. A ZIP that does not get one stays `not_measured`, as before.

- **A polygon decides ZIP membership. A radius or bounding box may only fetch candidate records.**
  - A record belongs to a ZIP only if its point is inside that ZIP's polygon (Census or derived), through `geo.zip_point_membership_in`.
  - A centroid, radius, buffer or envelope never decides membership, never stands in for the ZIP, and never counts.
  - A radius or bounding box may be used to ask a source for candidates. Every candidate is then kept or dropped by the polygon.
- **Built one ZIP at a time.** Nothing is built until the founder approves the method for that ZIP.
  - First batch: 98013 Burton, 98397 Longmire, 98511 Tumwater, 98904 Yakima, 98920 Brownstown (PO-box ZIPs in zipcodes 3.0.0, a third-party dataset).
  - 98929 Naches joins only if USPS evidence confirms it exists. Its decommissioned flag is third-party, so until then it stays `verification_pending` and `not_measured`.
- **Evidence a shape may use:**
  - Street centerlines and address points whose own ZIP field is this ZIP.
  - USPS delivery data where one exists. USPS publishes no free ZIP polygons, so any licensed product used is named in the method record.
  - A person reviews each shape before it is stored.
- **Still banned:**
  - Neighbour copy: copying, clipping, buffering or nudging a neighbouring ZCTA.
  - Centroid, radius, buffer and envelope shapes as a boundary.
  - The 2010 delineation, a guess, or a fill-in so a page is not empty.
  - A job promoting a boundary on its own.
  - A ZIP with too little evidence stays `not_measured`. That is a correct outcome, not a failure.
- **Where it lives:** its own table, never `geo.zcta_boundary`. That table is md5-identical to Census TIGERweb's 2020 set and the
  generation checks (Part D, D11) compare it with the TIGER archive, so a derived row in it would read as drift.
  - Columns: `zip`, `geom`, `boundary_source = 'homesignal_derived'` (Census rows keep their own source value), `method`,
    `method_version`, `derived_on`, `evidence` (sources and counts), `reviewed_by`, `reviewed_on`.
  - Rows are append-only. A rebuild is a new row; the old one stays.
- **Marked and disclosed on the page:** every surface that draws or counts from a derived boundary says so.
  - Wording: "HomeSignal-derived boundary, built from <method> on <date>. It is not a Census ZIP area."
  - For a PO-box ZIP it also says the shape is the area HomeSignal associates with that post office, not a mail-delivery area.
  - Map 1 draws it in a style a Census outline does not use. The coverage panel keeps its approved wording and adds this line.
  - Any count taken inside it reads "within HomeSignal's derived boundary".
- **This section builds and wires nothing.**
  - No reader (`app_zcta_boundary`, `zip_scope_members`, the EPA ZIP-boundary read, N5) changes in this PR. Each is a separate PR.
  - Until a boundary is built, approved and wired, the ZIP stays `not_measured`.

---

## 6. Related repos & services
- **`homesignal-ingest`** — the alert engine (feeds, scraping, grading, topic
  canon). Separate repo; grant it to the session when working on content flow.
- **Supabase** `qwnnmljucajnexpxdgxr` — DB, auth (email OTP), RLS, RPC functions.
- **Zapier** — some content tagging Zaps write to `alerts` with canonical tags.
- Content taxonomy also lives in DB tables: `curation_rubrics`, `emerging_watchlist`.

> Heads-up (from a live DB advisory): `public.page_cache` has **RLS disabled** —
> anyone with the anon key can read/write it. Not caused by this doc; flag to the
> owner before relying on that table. Don't auto-enable RLS without policies (it
> would lock out all access).

---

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

## 7. Development tracker (`homesignalmap.html` + per-ZIP pages)

A second page type alongside the civic-alerts community pages: **"Development around your
home"** — what's built and what's proposed near an address/ZIP (EPA-registered facilities,
data-center activity, planning hearings, open comment windows), **every item linked to its
official public record.** Full runbook: **`docs/development-tracker-source-of-truth.md`**
(Step 0, the batch runbook, standing answers, the no-stop completion contract).

**Prime directive (stricter than the communities one, because this page makes factual
claims about named real facilities):** the page renders **only** what the
`get-address-report` edge function returns. The build **never** invents, infers, or
back-fills a development record. A source with no real feed yields an **empty** result,
never a plausible one. Every rendered marker traces to a `record_url`.

- **The Three.js `development-map-desktop*.html` is a FROZEN mock** (self-labeled
  "Illustrative sample data") — never copy its inline `sites`/`INTEL` arrays into a real
  page, seed, or the engine. The canonical page is the refined Leaflet page
  (`homesignalmap.html`).
- **Two layers, decoupled (same split as site ↔ ingest):** the **page** is a thin client
  (safe to batch-build overnight); the **`get-address-report` edge function** is the engine
  (coverage expansion is a separate ingest-style job — the page batch never blocks on it).
- **Two page modes, both kept:** ZIP mode = the crawlable SEO landing page (`?zip=`, cached
  aggregate, must stand alone as real content); the embedded **address box** = the live
  1-mile-around-my-home precision view (`{address, radius_mi}`, unchanged). A ZIP centroid
  is a page anchor, **not** a "your home" pin — no address marker until the resident searches.
- **Empty is valid; fabricated is a defect.** EPA FRS/ECHO (national, free) is the baseline
  floor — every ZIP ships at least a facilities view; planning notices are per-county
  enrichment and a county with no verified feed still ships (facilities-only). Never stop and
  never fabricate to fill a map.
- **Cache with RLS ON.** Pages read `development_reports` (per-ZIP cached engine output;
  `docs/development-reports-cache.sql`). Ship it with RLS **enabled** (public `select`,
  no anon writes) — **do not** model it on `page_cache`, which has RLS disabled (see the DB
  advisory above).
- **Legal framing is founder-signed-off ONCE** (§10 of the doc): render the public fact +
  link, never editorialize a named operator into wrongdoing; keep the "factual count… not a
  verdict on any operator" copy on every page.

**Standing authority / DONE / when-to-stop:** identical to the communities build — run to a
GREEN DEPLOY (reports cached → seed committed → PR squash-merged → Pages green →
`verify-development` CI green), no pausing for "should I deploy?", "is it done?", "this ZIP
has no records", or "a county has no feed." The only stops are: ZIP master dataset
unavailable/unverified; a schema need beyond the known cache columns (incl. anything ZIP-mode
needs beyond a query change); secrets/PII/subscriber-data or the cache RLS posture; or a
legal/framing change not covered by the one-time sign-off.

### New standing answers logged this build (so the mass build never re-asks — mirror in the doc §6)
- **ZIP mode is BUILT** as an additive branch in `get-address-report` (**v10**) — `{zip}` (or
  `{zip,lat,lng}`); address mode `{address,radius_mi}` is byte-for-byte unchanged (audited:
  address mode + all helpers identical to v8, incl. the `EPA FRS · registry` facility label).
  It filters to sourced sites only, so the cache is anti-fabrication-clean at the engine.
- **No ZIP polygon → approximate the ZIP as centroid + radius** (`ZIP_RADIUS_MI`, default 3 mi);
  polygon-precise clipping is a decoupled engine enrichment, not a page blocker. Not a stop.
- **ZIP centroid pinned to `zipcodes` PyPI v3.0.0** (bundled offline USPS dataset — same source
  the alerts builds pin). The batch passes `{zip,lat,lng}`; an unknown ZIP returns 422 (never a
  guessed point) → quarantine, not stop.
- **Canonical page absent from the repo → build it from the §3 data contract; not a stop.**
- **Sandbox has no egress → populate the cache server-side via `pg_net`** (`net.http_post` →
  upsert `net._http_response.content`); Postgres has egress even when the sandbox doesn't.
- **The engine is MULTI-COUNTY (v11).** `resolveCommunityIds(zip)` maps a ZIP to its own
  community chain (city + county) via `communities.zip_codes @> [zip]`, and `devSites` queries
  planning notices for THOSE ids — so each ZIP shows its OWN county's hearings, never a hardcoded
  one. A ZIP with no modeled community → `[]` → facilities-only (never another county's notices —
  that would be fabrication). Box Elder ZIPs resolve to `[Brigham City, Box Elder County]`; only
  the county carries content, so Box Elder output is byte-identical to v10 (regression-verified:
  84302 → facilities 23 · development 41). *(Superseded the earlier "hardcoded to Box Elder"
  note.)* **The coverage frontier is now which counties have planning FEEDS wired in ingest**
  (today: Box Elder + Utah County + Eagle Mountain); every other modeled ZIP is cacheable now as a
  facilities-only page (the national EPA floor). Address mode also resolves the county from the
  geocoded ZIP.
- **At batch scale the seed is a reproducible pg_net REFRESH SCRIPT, not a literal snapshot.**
  A one-ZIP literal is fine; a county/state is hundreds of KB of engine output, mostly repeated
  county notices — embedding it as hand-copied JSON is the "hand-authored site data" §0 warns
  against and no more reproducible. The seed pins the ZIP centroids (§7.1) and re-invokes the
  engine (fire via `pg_net` → upsert the 200s; retry any transient 503 cold-starts), so
  re-applying rebuilds from the source of truth.
- **Development ZIP pages are in the sitemap zero-touch** — `scripts/gen_sitemap.py` emits one
  `homesignalmap.html?zip=<zip>` per `development_reports` row (alongside the community pages), so
  newly-cached ZIPs are indexable with no edit; the daily `sitemap.yml` workflow republishes.
  *(2026-10-22: `sitemap.yml` is deleted, and the build drops these `homesignalmap.html?zip=` URLs
  from the served sitemap anyway (`gen_zip_pages.py::reconcile_sitemap`). See §5.)*
- **At batch scale the seed is a reproducible pg_net REFRESH SCRIPT, not a literal snapshot.**
  A one-ZIP literal is fine; a whole county (18 ZIPs × ~40-64 sites, mostly the same county
  notices repeated) is ~220 KB of engine output — embedding it as hand-copied JSON is the
  "hand-authored site data" §0 warns against and no more reproducible. The seed pins the ZIP
  centroids (§7.1) and re-invokes the engine, so re-applying rebuilds from the source of truth.
- **Development ZIP pages are in the sitemap zero-touch** — `scripts/gen_sitemap.py` emits one
  `homesignalmap.html?zip=<zip>` per `development_reports` row (alongside the community pages), so
  newly-cached ZIPs are indexable with no edit; the daily `sitemap.yml` workflow republishes.
  *(2026-10-22: `sitemap.yml` is deleted, and the build drops these `homesignalmap.html?zip=` URLs
  from the served sitemap anyway (`gen_zip_pages.py::reconcile_sitemap`). See §5.)*

## 7.03 EVERY MAP 1 VIEW DRAWS THE ZIP OUTLINE, FOR EVERY VISITOR ⚖️ FOUNDER (2026-11-09)

"put it on every map a zip boundary line"; "any time a zip code is entered and someone is viewing … a non signed user …
an address with a zip code or just a zip code it needs a boundary map." Before this the outline was drawn only in the ZIP
embed (`paintEmbedZipBoundary`) and only for signed-in visitors.
- **One reader, one drawer** in `homesignalmap.html`: `paintZipBoundary(zip)` reads `public.app_zcta_boundary` and
  `drawZipBoundary()` draws it on the 2D map, the satellite view (MapLibre layer `zipline`, or the Leaflet imagery fallback)
  and the 3D aerial (`V3.zipGrp`). `BOUNDARY_ZIP` is the ZIP being looked at: `loadZip()` (full page and embed), the
  geocoder's ZIP after an address search, and `?outline=<zip>` on the address embed (`property.html` passes the saved
  address's ZIP; not `?zip=`, which would make it a ZIP embed). A late answer for a ZIP the page left is dropped.
- Only the ZIP embed re-frames the camera to the outline; the full page keeps `ZIP_FRAME`. No Census area
  (`not_measured`) draws nothing, never a circle.
- **anon has EXECUTE on `app_zcta_boundary`** (migration `app_zcta_boundary_grant_anon_20261109`, read back
  `anon=X`; `docs/app-zcta-boundary.sql` updated). `geo` USAGE stays forbidden (anon_geo false).
- `lib/community-page.js` ~line 484 still says the outline needs a session: stale comment, left untouched so the
  file's cache key does not move. Tests: `test/map1-zip-outline.browser.test.mjs`, `place-context-map` §9,
  `zcta-boundary-reader` §4.

## 7.04a THE MAPS (ALL THEMES) ZIP LIST IS A SECOND, INDEPENDENT LIST (2026-10-15)

The Acquisition Dashboard's POST ZIP ORDER panel now exists in two scopes that share ONE code path (`ZO_SCOPES` in
`acquisition.html`) and nothing else: **Data Center Theme** view -> `public.maps_dc_zip_order`; **All Maps** view ->
`public.maps_zip_order` (ordinary MAPS posts, any project type). Separate tables, setter RPCs
(`hs_set_maps_dc_zip_order` / `hs_set_maps_zip_order`), generate/status RPCs, request logs, cool-offs and in-memory state,
so e.g. Pierce County WA / Denton County TX can be managed under All Maps without touching the Data Center ZIPs. The CSV
contract is shared (`lib/maps-dc-zip-order.js`). DDL of record: `docs/maps-zip-order.sql`.
- The Maps button dispatches the EXISTING `bluesky-generate-maps.yml` with `maps_order=true`; the engine half is
  homesignal-ingest `generate-maps.mjs --maps-order` (CLAUDE.md there). An empty list refuses in the RPC and the UI and the
  script throws: it can never become the nationwide scan.
- ⛔ **APPLY ORDER: merge the ingest PR (declares the `maps_order` input) BEFORE applying `docs/maps-zip-order.sql`.** A dispatch
  carrying an undeclared input is rejected by GitHub with 422.
- Verified by executing the file twice (idempotent) on PostgreSQL 16 with stubbed `auth`/`net`/`vault`: ordered replace,
  malformed/duplicate rejected leaving the stored list intact, empty list refused, cool-off, non-founder refused, anon denied,
  dispatch body carries `maps_order: "true"`. Not applied to production by the session that wrote it.
- Pinned by `test/maps-zip-order.test.mjs`; the Data Center list's `test/maps-dc-zip-order.test.mjs` passes unchanged.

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

## 7.04c TEST SIGN-UPS DO NOT KEEP A ZIP ON THE MAPS POST LIST ⚖️ FOUNDER (2026-11-11)

"i want to remove pierce county zips now"; chosen: "Test sign-ups don't count". Narrows §7.04b: a ZIP is kept on
`public.maps_zip_order` only for a subscriber who is NOT a known test identity. "Known test" is homesignal-ingest's
`public.bsky_maps_known_test_identity(user)` (the posting-priority rule); it is not re-derived here.
- **Why:** the 65 Pierce County ZIPs each carried one `admin_test` sign-up, so the list rule put them back whenever
  they were removed. Measured 2026-11-11: 68 ZIPs on the list, 66 test-only (65 Pierce + Bend 97702), 2 real (85083, 64166).
- **Rule:** `maps_zip_order_sync_subscribers()` in `docs/maps-zip-order-subscriber-zips.sql` (applied 2026-11-11, body md5
  `5a74e481…`). **Alarm:** `docs/maps-subscriber-zips-monitor-real-only.sql` (applied, tick body `242beb32…` → `22400e90…`):
  a ZIP missing from the list pages only when it has a real subscriber, and "test" asks the same function.
- **One-time removal:** `docs/maps-zip-order-remove-test-only-2026-11-11.sql` (fail-closed on the measured 66-ZIP set;
  leaves 85083, 64166). The test sign-ups themselves are untouched.
- Tests: `test/maps_zip_order_subscribers_pg` S14-S16, `test/maps_subscriber_zips_monitor_pg` R01-R04 (+4 mutations).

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


## 7.07a EVERY MAPS SCREENSHOT IS THE MAP 1 CARD, WITH ITS STATUS / PROJECT TYPE / REGULATORY PANEL ⚖️ FOUNDER REQUIREMENT (2026-09-22)

**The founder saw ordinary MAPS drafts on the Acquisition Dashboard as a bare map with no
STATUS / PROJECT TYPE / REGULATORY panel, while Data Center Theme drafts carried it, and asked
for the Data Center framing on the MAPS posts too.** Cause: `scripts/maps-social-image.mjs`
opened embed mode and clipped to `.card.mapcard` only when `theme === 'datacenter'`; every other
capture clipped to `#map`.

- **Both capture paths now open `?embed=1` and clip to `CARD_CLIP` (`.card.mapcard`)**, behind
  one `cardInFrame()` check that refuses the shot if the header, any of the three control
  sections, the map key or the map is out of frame, or if embed mode left the global chrome.
- ⚖️ **An ordinary capture SETS NO FILTERS.** It photographs the page's own default control
  state and RECORDS it (`visual.panel_controls`, read with the shipped
  `HS.mapsDcCaptureReadControls`), so the checkmarks in the image are accounted for. Choosing a
  filter state for ordinary posts would be a new product decision; the theme still decides the
  Data Center filter state and nothing else.
- 🔑 **The frame rides in the capture key** (`lib/maps-capture-binding.js`,
  `MAP1_CARD_FRAME = 'frame=map1-card@1'`, exported as `HS.MAPS_CAPTURE_FRAME`), appended ONLY to
  posts the Data Center policy does not govern. So every old bare-map image is UNBOUND and DUE
  on the next capture run, while **Data Center keys are byte-for-byte unchanged** (they were
  always the card). The `v1` prefix is not bumped: `public.hs_maps_map_gate_violations` matches
  `v1|<zip>|<project>|%` and still accepts the new keys.
- ⚠️ **Until the capture job re-runs, ordinary drafts read AWAITING a capture on the dashboard
  and cannot be approved** — that is the key change working, not a regression.

---

## 7.07 EVERY MAPS POST MUST HAVE A MAP — THE LADDER IS `PROJECT MAP → ZIP MAP`, NEVER `→ NO MAP` ⚖️ FOUNDER RULING (2026-09-22)

🛑 **SUPERSEDED FOR PROJECT POSTS, 2026-10-01 (founder): "all mp posts need a pin pop up".** A
MAPS post about a project (`evidence.project_id` set) must show that project's OWN pin with its
popup open. The `→ ZIP MAP` step no longer applies to it: when the capture job cannot pin the
project it calls `projectPinRefusal` (it replaced `zipMapFallback` in
`scripts/maps-social-image.mjs`) and records `CAPTURE_INELIGIBLE` with no picture, which keeps the
draft unapprovable. **Posts with no project keep the ZIP map and are correct as they are**
(founder: *"there is no address to pin so they are correct and stay"*).
- `lib/maps-capture-binding.js`: a project post on a ZIP-scope picture, or a project picture that
  does not record `visual.popup_open`, is not bound and is refused by `bskyMapGateBlock`; the
  dashboard says why.
- The enforced boundary is still the database: `public.hs_maps_map_gate_violations`, migration
  `20261001233000` in homesignal-ingest. `test/fixtures/maps-map-gate-cases.json` case 04 is now
  refused and case 14 (project pin with no popup recorded) was added; the parity harness reads that
  migration.
- The rest of this section is the dated record of the 2026-09-22 ruling.

⚖️ **AND THE PIN MUST SHOW THE POST'S OWN RECORD — Map 1 step (a), first part (founder-approved
2026-10-01; built 2026-10-02).** Map 1 draws one pin per `source_key` and fills its popup from one
row of that key, so where several records share a key the popup can show another one. Measured
2026-10-02 over the 28 MAPS posts tied to a project: 3 drafts did (10475 "NB WRIGHT AVENUE" shown
as "FO WRIGHT AVENUE"; 78703 the 2026 Public Storage amendment shown as the 1996 retail center;
33004 bridge 86010000 shown as 86016000); 0 approved or published posts did.
- **No Map 1 change.** The reader already returns, per pin, the content the popup prints. The
  capture job compares it with the post's live record (`HS.mapsPinRecordMismatch`: name, status,
  date, type, source type, record link, date meaning) before it opens the browser, refuses a
  mismatch as `CAPTURE_INELIGIBLE` with `record_match: false`, and records `record_match: true` on
  a good picture.
- 🔑 **It compares content, never row ids.** The pin's row is often another row with identical
  content (1 of 2 approved posts, 8 of 13 published), and an id comparison would refuse them.
- A project picture is bound only when it records `record_match` true. Pictures taken before the
  check are checked once by `--stamp-record-match` (workflow input `stamp_record_match`), which
  needs both the picture's own popup name and Map 1 now to match. It writes evidence alone, so an
  approved post's payload fingerprint does not move, and it never writes an approved post that
  fails.
- The database half is homesignal-ingest migration `20261002010000` (approval and publication
  refuse a project picture without `record_match` true). It is applied only after the stamp
  pass, so it cannot refuse an approved post that was never checked; the parity harness reads it.
- Tests: `test/maps-pin-record-match.test.mjs` (the rule on the real shapes, the binding, and the
  stamp pass executed against a stubbed database); fixture cases 15 and 16.

**§7.06 below made the map mandatory for the Data Center Theme. This makes it universal.** A
MAPS post that cannot truthfully pin its record does **not** fall through to no image — it
falls back to the map of its own ZIP, which is a real screenshot of a real page and is what a
resident opening the link sees.

🔑 **THE CONTRADICTION WAS IN ONE WORD, AND IT WAS IN THE CAPTURE JOB, NOT THE RULE.**
`scripts/maps-social-image.mjs` carried five `ineligible(...)` exits — no coordinates, project
not on the map, and three more — each of which ended the capture with **no picture at all**
while §7.06 said the post could not publish without one. Those five are now `zipFallback(why)`,
which calls the SAME `captureAbsence(page, d, themeZ)` §7.06 already ships, with `proj = null`.
**No second capture system was built**; the ladder is one existing function reached from five
more places. The refusal *reason* is preserved on the row, so "we could not pin the record" is
still readable — it just no longer means "no map".

### Scope is DECLARED in the key, and there is no sentinel project id

`lib/maps-capture-binding.js` is still the one capture-identity module, and
`HS.mapsCaptureKey(post, scope)` now takes the scope as an **argument** rather than inferring
it from whether `evidence.project_id` is set. Four measured shapes:

```
absence                   v1|80210|absence|datacenter|dc-map-state@1
projectless non-absence   v1|80210|zip-scope|
project @ project scope   v1|80210|p1|s|1.00000|2.00000|datacenter||Approved|N|datacenter|dc-map-state@1
project @ ZIP scope       v1|80210|zip-scope|datacenter|dc-map-state@1
```

⛔ **`absence` is #1280's token and is preserved BYTE-FOR-BYTE** — 18 live rows carry it, and
re-spelling it would orphan every one of them. `zip-scope` is the new token for a ZIP map that
is not an absence post.
⛔ **DO NOT give a ZIP capture a fake `project_id` to make it fit the project key shape.** That
is a fabricated record reference in the one field that says what a picture is of; the founder's
requirement names it explicitly. The scope argument exists so the key can say "a place" without
having to name a record.

- 🔑 **#1278 STOPPED ONE STEP SHORT AND IT LOOKED FINISHED.** `mapsCaptureKey` still opened
  `if (!e.project_id) return null`, so every ZIP capture wrote `capture_key: null` — an image
  bound to nothing, which the gate then refuses forever. A ladder that produces a picture the
  binding cannot describe has not produced a map.
- ⚠️ **`attach()` REFERENCED A LOCAL OF `finishCapture` AND THREW IN PRODUCTION**
  (`ReferenceError: scope is not defined`). Every offline test passed, because none of them
  **executed** the generator. `scope` is now a required, validated parameter of `attach` — it
  throws on anything but `'project'` / `'zip'` — and `test/maps-capture-attach-executes.test.mjs`
  (25 checks) imports the real module and runs it, asserting each transformation step it
  performs to do so. A second derivation (`r.scope || (proj ? …)`) keyed on a field nothing ever
  set was deleted in the same change; **two of my own pins had frozen the broken shape**, one of
  them requiring the re-derivation as the correct form — it would have gone red on the fix and
  green on the defect.

### UNIVERSAL and THEME-SPECIFIC are separate, in both halves

`bskyMapGateBlock` (universal — every MAPS post) is split from `dcThemeMapPolicyApplies`
(theme-specific — `dc-map-state@1`). `acquisition.html`'s `mapsImageRequired(p)` is now simply
`p.content_family === 'MAPS'`, and the universal gate **fails closed if the library is absent**.
The enforced boundary is the database, not the dashboard:
`public.hs_maps_map_gate_violations` → `public.hs_approve_social_post` +
`public.social_posts_publication_guard`, so approve / schedule / publish all refuse a mapless or
mis-bound row.

- 🛑 **I WEAKENED THAT GATE IN #560 AND MY OWN AUDIT FOUND IT — verified live, not inferred.**
  Removing SQL's copy of the subject vocabulary (the right fix — that copy is what had refused
  28 correct captures) also dropped the rule JS still enforces: **a ZIP-scope image may not name
  a record as its subject.** Latent, 0 rows, JS still refusing — but SQL is the enforced
  boundary, so a direct RPC call was the exposure. Re-tightened 2026-09-22 with a UUID-shaped
  subject test rather than a key-format copy, so it cannot drift the way #560's copy did.
- ⚠️ **The first tightening migration reported `anchor appeared 0 times`** because the anchor
  needle was single-quoted, so `''` collapsed to `'` and could never match the stored `post''s`.
  **Dollar-quote a needle that contains a quote**, and keep the fail-closed count — it is what
  turned a silent no-op into a refusal.

### The JS↔SQL parity harness, and the one asymmetry that is real

`test/maps-map-gate-parity.test.mjs` (24 checks) + `test/fixtures/maps-map-gate-cases.json`
(13 cases) drive **both** halves off one fixture: JS by calling the shipped `bskyMapGateBlock`,
SQL by emitting a self-contained query (`--emit-sql <path>`) that defines the committed function
in `pg_temp` and asks `pg_temp`, `public` and the fixture the same question in one SELECT.

🔑 **EXACT PARITY IS IMPOSSIBLE BY DESIGN, so the contract is DIRECTIONAL: `sql_pass ⟹ js_pass`.**
JS recomputes the whole key; SQL deliberately holds no key vocabulary. **One case violates the
contract and is recorded in `known_asymmetries` with its reason and residual exposure** — SQL
cannot tell an invented subject token from a future legitimate one and accepts both, and closing
it means reintroducing the vocabulary that broke in #560. **0 such rows exist** (measured
2026-09-22: all 46 ZIP-scope subjects are `zip-scope` (28) or `absence` (18), against a control of 9 project-scope rows). Accepting it or paying the
drift risk knowingly is a founder call.

- ✅ **THE EMITTED QUERY WAS RUN AGAINST PRODUCTION, 2026-09-22: `agree` 13/13 and
  `committed_matches_live` 13/13** — so the committed record file is behaviourally equal to the
  live function, and both match the fixture. Both declared asymmetries reproduced exactly.
- ⚠️ **THE FIRST EMITTED QUERY COULD NOT RUN AT ALL** — it carried `call = '{}' = expected`,
  which Postgres rejects (42601; comparison does not chain). The emitter had been shipping an
  artifact nobody had executed, looking exactly like one that worked. The same run exposed a
  second instrument fault: it created a `pg_temp` copy and then queried `public`, silently
  answering the LIVE question while claiming to test the COMMITTED one.
- 📌 **NOTHING IN CI RUNS THAT SQL — not for this gate and not for the DC one.** So the receipt
  above is a dated measurement, not a standing guarantee. Wiring it is a new scheduled job with a
  database credential, which the autonomy envelope gates; flagged rather than added.

### Backlog drained, and what the numbers do NOT say

Measured live 2026-09-22: **55 MAPS rows · 55 with a map · 55 approvable · 0 blocked · 0 missing
a capture key · 0 past `draft`.** Composition: 18 `absence` · 28 `zip-scope` (ZIP fallbacks of
project-backed rows) · 9 project-scope.

- ⚠️ **THE FINAL ACCEPTANCE TEST'S SHAPE HAS NEVER OCCURRED IN PRODUCTION.**
  `projectless_zipscope = 0` — the `zip-scope` token's projectless population is **zero**, so
  that branch is proven by the offline suite and by a synthetic row, never by a live one. Say
  that, rather than reading 55/55 as though it had been exercised.
- ✅ **MUTATION F IS FIXED (#1299, 2026-09-22) — and the reason I gave for not fixing it WAS
  the fix.** The finding read *"`zipFallback` is a closure inside `main()`, so its body cannot
  be executed offline; the suite pins its **wiring** … and not its behaviour."* Lifting it to
  module scope as **`zipMapFallback(page, d, label, results, why)`** — every value an explicit
  parameter, the five call sites keeping a one-line adapter — is what made the assertions
  possible. `test/maps-capture-attach-executes.test.mjs` now EXECUTES it (25 → 40 checks) with
  `captureAbsence` injectable in the patched copy only, and proves the success path records one
  READY result at **ZIP scope** on a key naming this ZIP and **never a record as its subject**
  (the rule #560 dropped from SQL), and that a throw is caught, recorded, and does not abort the
  run. **Six mutations, each verified to APPLY, all killed on EXIT CODE**: gut the body · pass a
  project instead of `null` · set the reason on failure too · let the throw escape · re-bury it
  in `main()` · drop one call site.
  - 🔑 **IT ALSO REMOVED THE CLOSURE CLASS THAT COST A PRODUCTION THROW.** #1287 fixed
    `ReferenceError: scope is not defined` in `attach()` — same shape, one function over.
    Explicit parameters are why that cannot recur here.
  - ⚠️ **ONE OF MY NEW ASSERTIONS WAS VACUOUS AND A MUTATION CAUGHT IT.** *"A failed capture
    never carries a `zip_scope_reason`"* PASSED with the guard deleted: on the failure path
    `finishCapture` routes to `recordOutcome`, which composes its own `visual` block and never
    reads the field, so it cannot reach the row whatever the guard does. **No behavioural pin
    for that exists to be written**; it is pinned structurally and says so, rather than being
    left looking stronger than it is.
  - ⚠️ **THREE OF MY OWN SUITES FROZE THE CLOSURE SYNTAX RATHER THAN THE RULE and went red on a
    correct change — the THIRD time in this workstream** (`maps-absence-capture`,
    `maps-capture-recurring`, `maps-universal-map-requirement`, each pinning the literal
    `const zipFallback = async`). They now assert the fallback EXISTS. **Pin the rule, not the
    declaration syntax.**
  - *(Dated receipt of the superseded state: "MUTATION F SURVIVES AND IS NOT FIXED … every other
    mutation A–E is killed". Also retained: I first reported "all 7 killed"; **E had been
    mis-targeted** and only killed once aimed at `bskyMapGateBlock`.)*

---
## 7.06 EVERY MAPS POST GETS A MAP, EVEN WHEN THERE IS NO DATA CENTRE ⚖️ FOUNDER RULING (2026-09-21)

⬆️ **GENERALISED, NOT SUPERSEDED, BY §7.07 ABOVE (2026-09-22): the map is now mandatory for EVERY MAPS post, not only the Data Center Theme, and the fallback ladder is `PROJECT MAP → ZIP MAP`.** Everything below still governs the theme and still describes the absence capture §7.07's ladder reuses — read it first, then §7.07 for what changed.

**An ABSENCE post — the campaign's honest "no data center filings appear in <publisher>
records for <ZIP>" answer — is photographed like every other Data Center Theme post.** The
founder stated this three times before it was implemented, which is the fact this section
exists to explain.

🔑 **IT KEPT BEING RE-DERIVED AWAY BY ONE SUBSTITUTION: "there is no PROJECT to photograph"
read as "there is no MAP to photograph".** Those are different facts. A ZIP's Map 1 page
renders whether or not a data centre has ever been filed there, and a screenshot of that page
— all four STATUS controls on, **Data center the only PROJECT TYPE**, REGULATORY off, showing
no recent filings — is a real screenshot of a real page. **The founder's "no fake graphics,
EVER" rule is satisfied in full**: nothing is drawn that the page did not draw. What the
picture shows is exactly what the post says in words.

**FOUR FILES HAD WRITTEN THE SUBSTITUTION DOWN, each citing the others as corroboration, and
all four are corrected in one change:**

| file | was | now |
|---|---|---|
| `scripts/maps-social-image.mjs` | refused the draft — *"carries no project_id, so there is nothing to photograph"* | `captureAbsence()` |
| `lib/maps-capture-binding.js` | `mapsCaptureKey` → **null**; `mapsCaptureState` → `INELIGIBLE` | keyed on the ZIP; WAITING → READY |
| `lib/maps-capture-policy.js` | `mapsDcCapturePolicyApplies` → **false** for an absence | it GOVERNS one |
| `acquisition.html` | `dcThemeImageMandatory` excluded absence | the whole theme is mandatory |

Plus the ingest half — `homesignal-ingest bluesky/lib/maps-image-state.mjs` returned
`NOT_REQUIRED` — and the server approval guard `public.hs_maps_dc_capture_policy_violations`,
which carried `if not (ev ? 'project_id') then return v`.

- 🔑 **THE CAPTURE IS THE PROJECT CAPTURE MINUS THE MARKER WORK, never a different picture.**
  Same URL, same embed card, same map-state policy applied and re-verified AT THE SHUTTER,
  same home-pin veto, same panel-in-frame assertions, same clip target. Three things are
  deliberately absent and each would be WRONG rather than merely missing: **no `setView`** (no
  project coordinates to frame on, so the ZIP's own framing stands — the view a resident
  opening the link sees), **no popup and no halo** (a halo means "this marker is the subject",
  and an absence post's subject is the absence), and **no minimum-marker floor** (zero drawn
  is the SUCCESS case here; a floor would invert the rule).
- 🔑 **`mapsDcCaptureVerifyAtShutter` NEEDED NO CHANGE — its guard was already written for
  this.** `if (targetKey && !rendered.target_on_map)` skips only the "is the target still
  drawn" limb when there is no target; every other limb still runs and can still refuse the
  shot. What DID need adding is `rendered.target_sought`, because **"no target was sought" and
  "the target was not drawn" are opposite facts that both read `target_on_map: false`** — one
  is the picture working as intended, the other is a capture that must be refused. The stored
  record now carries it, and the offline validator reads it. **The default is "a target WAS
  sought"** (`!== false`), so every record stored before the field existed keeps the assertion
  rather than being excused by it; measured before applying, **0 of 55 MAPS rows carried it**.
- ⛔ **DO NOT ADD "an absence map must be empty".** It was written and its own numbers killed
  it: the absence sentence is WINDOW-BOUNDED (*"no filings from the last N months"*) while this
  policy turns all four STATUS controls ON, so an operating data centre filed years ago is
  legitimately drawn and contradicts nothing. Asserting an empty map would refuse the capture
  for a post whose sentence is true, by silently substituting "no records ever" for "no recent
  filings". `on_map_total` is RECORDED either way.
- ⚠️ **THE STATED COST: an absence draft is NOT approvable until its capture lands.** That is
  the ruling — a post without its map does not go out — not a side effect to engineer around.
  Measured before applying: **18 absence rows, 0 with an image, and 0 of 55 MAPS rows approved,
  scheduled or published**, so nothing a human had already signed off was disturbed.
- 🔑 **A STORED `INELIGIBLE` ON AN ABSENCE ROW IS NOW READ AS A SUPERSEDED STAMP.** The capture
  worker's absence branch emits only READY or FAILED, so `INELIGIBLE` there can only have been
  written by the removed rule. `mapsCaptureState` discounts it (its own docstring says the
  stored state is observability and the function is the authority) and the dashboard suppresses
  the stale `failure_reason` — otherwise the exact sentence the founder corrected would print
  underneath the corrected status. **Scoped to that combination**: a FAILED stamp is a current
  verdict and still prints.
- ✅ **THE SERVER GUARD WAS APPLIED, AND ANOTHER SESSION HAD APPLIED ITS BASE MINUTES EARLIER.**
  Migration `maps_dc_capture_policy_absence_is_governed_20260921`, spliced from the LIVE body
  (rule 7) and fail-closed on its fingerprint. Verified live on five shapes afterwards: absence
  compliant → **0 violations**; absence with no policy → blocked; absence claiming a target →
  blocked; ordinary MAPS → untouched; ALERTS → untouched. The client and the server now agree
  on every case in the shared fixture, which is what `test/maps-dc-policy-parity.test.mjs`
  requires.
- 🛑 **AND THE `CLAIM-GUARD-PARITY: PARKED` MARKER ON THAT MIGRATION WAS TRUE WHEN I WROTE IT
  AND FALSE A FEW HOURS LATER — the ingest CLAUDE.md carries the full receipt.** Another
  session applied the file at **17:31:36Z**; the gate's `main` run #22 at 17:37:08Z then
  printed `PARKED …` beside `DRIFT social_posts_publication_guard: … says 1e7775a0…, live says
  03b94cf8…` — and `03b94cf8` was the parked file's OWN body. **A state assertion in a
  committed file is a measurement with a timestamp, not a standing fact** (Rule #0a). The
  marker is removed, 7 of 7 functions now match live, and the gate itself now VERIFIES a
  parked claim against production rather than trusting it.

---

## 7.04b NATIONAL LIFECYCLE CLASSIFICATION: DIRECTION APPROVED, BUILT IN PARTS, NOT ENABLED ⚖️ FOUNDER (2026-11-01)

Plan, founder decisions D1–D8 and the release gate: `docs/lifecycle-classification-audit-2026-11-01.md`. The four
Map 1 columns stay exactly as they are. Each record gets a stage, an activity status (active / paused / inactive /
undetermined), its evidence and an effective date, kept separate.
- **Built (steps 1–3):**
  - `HS.recordLifecycle` in `lib/project-type.js`: the one stage → column rule;
  - `scripts/lifecycle-mapping-audit.mjs` → `docs/lifecycle-mapping-audit/`: a proposal for review;
  - the per-source switch `stage_model` (`sources/lifecycle-stage.ts`, `socrata.ts::statusLookupFor`), used by all
    five connectors. Default off, and off is byte-identical.
- ⛔ **Do not set `stage_model` on a registry entry, or point a surface at `HS.recordLifecycle`,** until the founder has
  reviewed the §10 gate: the mapping audit, before/after counts on a replica, impact tests, and a rehearsed rollback.
  `test/lifecycle-stage-switch.test.ts` fails if any entry is switched on.
- ⛔ **Do not write a second stage or lifecycle classifier.** The three existing ones are to be replaced by readers of the
  stage (plan §1.3): MAPS `claim-contract.mjs` `recordStatus`, the report's `STAGE_EVIDENCE`, and Map 1's `STAGE_WORD`.

---

## 7.05 A DENIED PROPOSAL IS KEPT, SOURCED, AND UNCOUNTED ⚖️ FOUNDER CONTRACT (2026-09-20)

**A genuine proposal that was DENIED remains discoverable under Proposed, with a prominent
sourced decision notation.** It is never auto-deleted, never relabelled "Canceled", and an
appeal is never treated as an approval. Full receipt:
`docs/decision-history-contract-2026-09-20.md`. The one authority is
`supabase/functions/get-address-report/sources/decision.ts`; `lib/map.js` carries the page
half and the two are pinned together by `test/decision-vocabulary-parity.test.mjs`.

**Pennhurst is the REGRESSION CASE, not the scope.** There is no Pennhurst, Chester County,
19475 or data-centre branch anywhere in it.

**What it was costing, measured before the fix:** across all 239 registry entries there
were **294 denial-shaped raw status values and 294 of 294 sat in `exclude`** — zero in any
emitting bucket (control: emitting buckets carry 681/425/299). `exclude` means `continue`
in all five connectors, so a denied application was **deleted, not mislabelled**.
Corroborated the same day: `app_projects` held **3,000,229** development rows with
**0 `Decided`** (Operating 1,378,872 · Approved 1,264,479 · Proposed 356,873 · Active 5),
and a 299-ZIP / 48,342-site sample of `development_reports` carried **0** sites with
`decided`.

🔑 **THE `Decided` RECEIVER ALREADY EXISTED AND HAD NEVER FIRED — which is why this needed
NO DDL.** `public.app_refresh_zip` has always written `status='Decided'` for a site
carrying `decided:true`, and `bluesky/lib/maps-eligibility.mjs` has always refused a status
outside `{Proposed, Approved}`. Both were correct; no connector ever sent the signal. Check
for a dormant receiver before proposing a schema change.

**FOUR THINGS ARE SEPARATE, and the separation is the design:**
1. **Browsing category** — `browsingBucketFor()` always returns `proposed`. A denied
   application is a HISTORICAL PROPOSAL and stays where a resident looks for it.
2. **Decision + history** — the source's own status word verbatim, its own `decision_date`,
   and the official record URL. `decided_on` is **null** when the source states no date,
   and the sentence says so. **Never fill it from `file_date` or the refresh clock.**
3. **Current-status verification** — `decisionEvidenceLevel()` / `currentStatusLine()`.
4. **Eligibility** — `isActiveUndecided()`, the ONE predicate behind every active-proposal
   count, upcoming-decision list, notification and social claim.

**A denied proposal is IN the Proposed rail and OUT of every active count. That gap is the
feature.** `counts.proposed` is the browsing size; `counts.proposed_active` is the
eligibility number and is what the counter tile reads.

⛔ **`statusTier` (lib/map.js) MUST NEVER READ A DECISION.** The moment it does, a denied
record leaves the Proposed rail a resident searches — the defect this replaced. Pinned
structurally by the parity test.

🔑 **A RECENT FETCH IS NOT PROOF OF A RECENT DECISION CHECK.** `currentStatusLine()` reads
no clock and no freshness field, and that absence is pinned structurally — a sentence
assertion alone would survive an edit that started consulting one. Where a source cannot
report a refusal the line is *"Application on file · Current decision status not verified."*

⚠️ **`date_only` IS NOT DENIAL COVERAGE.** A decision-DATE column says *when* something was
decided, never *that* it was refused, so it is grouped with `none`. **35 of 240** sources
are in that state.

**Vocabulary is `denied` · `withdrawn` only.** ⛔ `expired` · `void` · `cancelled` ·
`closed` · `revoked` · `tabled` are deliberately NOT outcomes — administrative lapses are
not rulings, and surfacing one under a decision heading asserts a ruling nobody made.
Widening is a founder decision.

**Registry enablement is COMPUTED, never transcribed** (claims rule 7) —
`scripts/enable-decision-buckets.mjs`, report-only by default. **101 values moved across 53
entries (62 denied, 39 withdrawn)**, fingerprint `2165d90e02bfe05652385c48234c47b4`;
verified **1,907 pairs before and after, 0 lost, 0 invented, 0 in two buckets**. It
re-serialises with non-ASCII escaped exactly as the committed file does — a naive
`JSON.stringify` rewrites **314 unrelated lines** and buries the change.
- 🔑 **ESTABLISH CANDIDACY BEFORE ASKING ABOUT AMBIGUITY.** The first draft ran the
  ambiguity rules first, so every ordinary `"Void"` status — never a candidate — reported as
  "decision-shaped but REFUSED". The residual printed **52** when it was **6**: 88% of the
  finding was the instrument's own noise, and that printed number is the one a reader would
  have quoted as the coverage gap.
- **9 values are deliberately REFUSED and stay excluded**, each with a named reason:
  `Denied or Expired` / `Placed on File or Denied` (the source states ALTERNATIVES),
  `ESTIMATED Rejected` / `ESTIMATED Withdrawn` (the publisher's own estimate),
  `VOIDED - Applicant Withdrew Permit`, `WITHDRAWN BY COUNTY` (wrong actor for the label),
  `Amendment Denied` / `Reconsideration Denied` (a SUB-PROCEEDING), `Dept Disapproval`.

📏 **COVERAGE IS MEASURED PER SOURCE AND IS NOT CODE COVERAGE** —
`scripts/measure-decision-evidence-coverage.mjs`, dated output in
`docs/decision-evidence-coverage-2026-09-20.json`. **53 of 240 sources can report a refusal
at all; 187 cannot.** ⛔ Every page running the plane is a fact about the CODE; it says
nothing about what a municipality publishes. **Application-level coverage is NOT estimated
from source coverage** — capability is not incidence, and the script prints `NOT MEASURED`
rather than a number.
- **Chester County PA — the Pennhurst case — is one of the 187**: its Act 247 layer has **no
  status column at all** (every record is the constant `"Submitted for county review"`), so
  it can never report a refusal and every record reads the honest qualification. PA overall:
  **1 of 11 sources**.

⚠️ **`type` MEANS TWO DIFFERENT THINGS and the parity gate caught it before it shipped.** On
a connector record and an engine area site it is the LIFECYCLE (`"proposed"`); on a marker
item from `HS.trackerSiteItem` it is the project CATEGORY (`"Data center"`), with the
lifecycle in `lifecycleBucket`/`status`. Precedence is
`bucket → lifecycleBucket → status → type`; reading `type` first reported **every live
marker as not-active**. The same gate caught a second one: the page refused only a
*renderable* decision while the engine refused any decision object, so a malformed decision
counted as a live proposal. **Validation is for refusing to RENDER an unsourced notation;
eligibility fails closed on presence.**

**Two forward-looking surfaces were CORRECTED, not qualified** — a qualification underneath
a future-tense sentence does not cancel it. `lib/impact.js` said *"If approved… once
construction begins"* and a decided record fell through to the generic *"if this project
moves ahead"*; Map 1's Proposed sub-line said *"Hearings and notices you can still weigh in
on"* over every row.

**Still gated, deliberately not done:** the edge-function deploy (until it ships, no
production report carries a `decision`), the production backfill, and
`docs/decision-provenance-migration.sql` — PARKED, executable, spliced from the live
function body, fail-closed on its anchor, **not applied**. It carries the decision into
`app_projects.provenance` so `app_projects`-backed cards can name the outcome; until then
`lib/templates.js::browsingStatusLabel` renders `Proposed · decided` and **refuses to name
an outcome it cannot source**.

---

## 7.11 A PRODUCTION DRY RUN RUNS NO DDL IN PRODUCTION: IT READS, THEN WORKS ON A REPLICA (2026-09-24)

**Two dry runs of the Epoch apply locked production on 2026-09-24. Neither wrote anything. Both
did harm.**

1. **DDL on production, inside a rolled-back transaction.** 18:36–18:43Z. `ALTER TABLE` held
   ACCESS EXCLUSIVE on `public.dc_entity_geography` until the rollback. One resident
   `map1_dc_zip_members` call returned 500 and a probe timed out. Cancelled.
2. **The same chain rebuilt in a scratch schema** (`create schema dcdry`, `create table … (like
   … including all)`). About 18:48–18:53Z. A lock query then attributed ACCESS EXCLUSIVE locks
   on `auth.*`, `storage.*` and `realtime.*` relations to the dry-run backend. That query did not
   filter on `pg_locks.database`, so the attribution is **UNVERIFIED** and the cause is
   **UNKNOWN**. Production does have six DDL event triggers (`pgrst_ddl_watch`,
   `grant_pg_cron_access`, `grant_pg_net_access`, `grant_pg_graphql_access`, and two on
   `sql_drop`). The backend blocked a Realtime metrics query until it was terminated
   (`pg_terminate_backend`, 18:53Z).
   - **Measured after:** 0 edge 5xx from 18:47 to 18:55Z. Nothing persisted: `dcdry` absent,
     4,375 decisions and 3,530 entities unchanged, Map 1 md5 `b143605c…` unchanged.

🔑 **"Rolled back" is not "harmless", and a scratch schema is not isolation.** DDL locks last
until the transaction ends, and the platform runs its own hooks on DDL. **A dry run runs no DDL
in production, in any schema, in any transaction.**

**The shape that replaced it**: `scripts/dc-epoch-replica-dryrun.sh`, run by `dc-epoch-dryrun.yml`.
- Production is reached from **one line**, `prod_select`: one `SELECT` per session, wrapped in
  `\copy`, with `default_transaction_read_only=on` and a 2 s `lock_timeout`.
- Everything else runs in a PostGIS **service container**: the apply, the queue, the load, both
  resolvers and the report.
- **The replica must prove it is production before its answer counts.**
  - It is built from main's DDL of record.
  - The four definitions the apply replaces fingerprint identically on both sides.
  - Its Map 1 output over all 12,722 registry ZIPs equals production's **row for row**, or the
    run refuses. Measured: 1,815 rows, md5 `d9291024…` on both sides.
- Offline proof: `test/dc_epoch_geography_pg/replica_offline.sh`, against a stand-in production.
  - The lock watcher is shown a strong lock and must see it (a positive control).
  - The stand-in is left byte-identical, with no client lock above ACCESS SHARE.
  - A drifted definition is refused.
  - 5 of 5 write shapes are refused by `prod_select`.
- Pinned by S7c/S7d in `test/dc-epoch-geography-structure.test.mjs`.

**Three gaps closed afterwards, the same day:**
- **Geometry engine.** The replica is production's own database image, `supabase/postgres:17.6.1.127`
  (the project's database version). The run **refuses** unless `current_setting('server_version')`
  and `postgis_full_version()` match production byte for byte: PostGIS 3.3.7, GEOS 3.14.1, PROJ 9.7.1.
  The earlier replica ran PostGIS 3.5.
- **The parity refusal is now executed.** `replica_offline.sh` step 2b:
  - a matching copy is accepted;
  - a replica tampered through `DRYRUN_TEST_TAMPER_REPLICA_SQL` (the **local replica only**; the
    workflow never sets it, pinned by S7f) is **refused at parity**, with no after-state;
  - the restored copy is accepted again.
  - 🔑 **Running it found a real bug.** On a mismatch, `diff | head` under `set -e` + `pipefail`
    ended the script before the refusal was printed. The run exited non-zero, but silently.
- **Schema completeness** (step 3b). One catalog signature, run on both sides, must match:
  - every column, default, constraint, trigger and index of the tables the resolvers write;
  - every `dc_%` view and function, the Map 1 reader and the `geo.zip_*` functions.
  - The evidence tables the chain only reads must have every replica column in production, with the
    same type.

**Rule:** any future "production dry run" of DDL uses this shape — copy out read-only, change a
replica, prove parity. Never `begin; <DDL>; rollback;` against production.

## 7.13 MAP 1 SERVES ONE N5 GENERATION, AND ONLY ACTIVATION CHANGES WHICH (2026-09-25 — APPLIED; GENERATION PATH NOT YET RUNNABLE)

**DDL of record: `docs/n5-generation-publish.sql` (PART A additive · PART B concurrent indexes ·
PART C key swap + serving splice). ✅ APPLIED TO PRODUCTION 2026-09-25** (founder "go", after the
disk was raised to 24 GB): PART A via `db-sql.yml` from a byte-equal copy of lines 1-1041 (HTTP
201); PART B statement by statement (4 unique indexes valid, ~300 MB; 3 NOT NULL checks
validated); PART C via `db-sql.yml` from a byte-equal copy of lines 1085-1259. **Map 1 was
fingerprint-identical before and after**: 8 ZIPs × {`app_zip_projects_markers`,
`app_projects_for_zip`, `app_zip_geography_state`} and the national 12,722-row
`app_zip_geography_state` md5 `ba55a243b1f4dfc8f7aee0b80ae15530`. The only serving generation is
still `legacy-phase1-2026-09-01` (ACTIVE_LEGACY).

- ⚖️ **2026-09-29 — MAP 1 REBUILDS ITSELF, ONCE A DAY, AND SWITCHES ONLY WHEN EVERY CHECK
  PASSES** (founder: "swap automatically once check pasees"; "keep 2"). Nobody dispatches runs.
  - **Trigger:** pg_cron job 69 `n5-generation-dispatch` (`47 * * * *`) POSTs a
    `workflow_dispatch` of `n5-generation.yml` with `mode=work, max_shards=200, auto=1`, using
    `vault.github_actions_pat` (the digest's credential; its fine-grained token
    `homesignal-dashboard-dispatch` was given `homesignal-site` Actions read/write on
    2026-09-29 — test dispatch HTTP 204, run `36636442855`). GitHub's own `17 * * * *`
    schedule stays as a second trigger; it drops ticks on this repo, pg_cron does not.
  - **The unattended tick** (`AUTO_LIFECYCLE=1`, no `GENERATION`; #1476): activates a READY
    generation left by an earlier tick; else opens `n5-national-<UTC date>` when nothing is
    BUILDING — at most one per 20 h, never after a FAILED newest build, and only with free disk
    ≥ the 2,048 MB floor + 3,500 MB (the shard's own `disk_free_mb`); works shards and publishes;
    once the build is complete, calls `geo.n5_generation_mark_ready` then
    `geo.n5_generation_activate` through `heavy(..., verify=)`. **The database gates still
    decide**: a refusal turns the tick red and the generation stays where it is.
  - **Keep two** (founder, 2026-09-29): after every activation, and at the start of each tick,
    `retire_superseded()` discards every SUPERSEDED generation except the serving one's
    predecessor (`geo.n5_generation_discard`) and deletes its capture from
    `preservation.app_project_identity` (~1.1 GiB each; discard does not touch it). Never a
    FAILED generation, never a generation on a PROTECTED snapshot: `phase1-2026-09-01` is
    protected (founder ruling 2026-09-01) and `guard_frozen` refuses the delete anyway, so
    `legacy-phase1-2026-09-01` and its capture stay. A DELETE does not shrink the database;
    autovacuum makes the space reusable and the next build's inserts reuse it.
    Proven on a disposable Postgres through the real orchestrator (`run_lifecycle.py` E17-E24:
    two unattended ticks build and switch two generations; the one two back loses its rows and
    capture; the predecessor and the protected legacy capture are untouched); 4 of 4 breaks fail it.
  - 🔴 **THE RETIRE STEP STOPPED THE DAILY BUILD FOR 4 DAYS (2026-10-02 → 10-06) — FIXED 2026-10-06.**
    Every tick died at `STOP: SQL retire candidates failed HTTP 400 … 57014 statement timeout`,
    before it could open `n5-national-<date>`; `n5_map1_build` paged at 02:10Z on 10-06
    ("serving map captured 83.6h ago"). Measured: the candidate query carried the two "still has
    rows" probes as **correlated** `EXISTS` subqueries, so the planner priced an average-sized
    generation and chose a sequential scan of `geo.zip_authoritative_membership` (1.8 GB) and
    `preservation.app_project_identity` (5.7 GB) per candidate. An already-retired generation has
    no rows, so its probe read the whole table and found nothing: four retired candidates
    (09-25, 09-27, 09-29, 09-30) exceeded the 120 s limit, on every tick, from at least
    2026-10-05 09:45Z. With a **literal** id the same probe is an index-only scan (cost ~1.7;
    all eight probes together 5.7 ms, `Heap Fetches: 0`). The candidate list now reads only
    `geo.n5_generation`; `_has_rows_sql` / `_has_snapshot_sql` probe each candidate separately.
    ⚠️ **It only appears once a retired generation exists** — the first ticks with candidates
    that still held rows were cheap, which is why #1476's tests and first run did not see it.
    Pinned by `scripts/test_n5_auto_lifecycle.py` §8b (6 checks fail on the old code).
    ⚠️ **Separate, transient, the same morning:** one tick at 07:47Z failed `FGA Authentication
    Error. Unauthorized` (HTTP 500) from the Supabase management API; the next hour's did not.
  - 🟠 **THE NIGHTLY CHANGE-OBSERVATION WINDOW WAS ~3% SHORT, AND THE ALARM WAS RIGHT (2026-10-07).** `dev_change_observation`
    paged "no daily pass has reached 'nothing due' in 48 hours". Not a bug and not a bad alarm: pg_cron job 74
    (`dev-change-observe`, `*/5 2-7`) holds 72 calls sized at 200 ZIPs, but about 19 of them a night stop on the 60 s cap on
    large ZIPs, so the night averages ~171 and observes ~12,300 of 12,722; ~400 ZIPs slip to the next night.
    **"completed" means some tick found nothing due, not that every ZIP was covered.** Fixed by widening the window to
    `*/5 2-8` (84 calls, ~14,300 ZIPs, ends well before the 13:17 `verify-communities` run). **The 48-hour threshold is
    unchanged (founder: "leave 48 hour")**; the structural pin now prices capacity at the measured ~170 a call, not 200.
  - **Alarm:** `n5_map1_build` in `pipeline_health_tick()` (homesignal-ingest #637): fails on a
    build with no progress for 6 h, on no build running while the serving map was captured
    > 72 h ago, and on two builds in flight at once.
  - ⚖️ **FIX 5 (2026-10-08): READY IS NOT ENOUGH — A GENERATION SWITCHES ONLY WITH A PASSED
    PRE-ACTIVATION PROOF** (founder: "prove it before activation … do not activate simply because
    Steps 1–4 are fixed"). The tick now runs READY → **prove** → ACTIVATE.
    - **Data half** (`geo.n5_generation_preactivation_problems`, Part D D14): prefix receipts equal the
      rows they describe and no row sits outside one; no status row outside the registry, and every
      boundary_complete status declares its own membership count; the canonical ZIPs without a
      boundary are EXACTLY the declared Fix 4 list (`docs/maps-coverage/fix4/no-boundary-zip-classification.csv`,
      read by the orchestrator, never transcribed); no member on an unmeasured ZIP; every (ZIP,
      project) the serving generation shows and the candidate does not is explained (moved, an
      unresolved outcome, or left the capture). Measured 2026-10-08 on 10-07 vs 10-06: all 0, controls
      584 receipts · 706 declared (md5 `7d1bf19a…`, equal to the CSV) · 1,000 exits (771 left the
      capture + 212 POINT_REJECTED).
    - **Browser half** (`scripts/n5_preactivation_browser.mjs`): ~16 sample ZIPs (changed ones first,
      one unmeasured, then a deterministic spread) rendered in the real `homesignalmap.html` under BOTH
      generations; each render must equal what the shipped builder makes from that generation's
      answer, by identity and position, and the page's difference must equal the answers'. Answers are
      read through `geo.n5_zip_projects_markers_at`, the one function Map 1's reader itself calls
      (`docs/map1-zip-read-generation.sql`; serving answer = public answer is checked per ZIP).
    - `geo.n5_generation_record_proof` records every proof, failed ones included; ACTIVATE (Part H)
      accepts only the NEWEST proof, only if it passed, only against the generation STILL serving, and
      recomputes the data half. A failed proof stops the tick red and leaves the generation READY; the
      next tick proves again. `prove_dry` rehearses the browser half on real data and records nothing.
    - Proofs: `run_suite.py` P0–P10 (+ M23–M29), `run_lifecycle.py` E13b–E27, `run_part_h.py`,
      `run_map1_generation.py`, `test/n5-preactivation-browser.browser.test.mjs` (6 probe mutations killed).
    - ✅ **LIVE 2026-10-08, and the first real switch passed it.** Applied in order, each read back:
      the reader split (ledger `20261008155253 map1_zip_read_generation`, stored text = the file,
      md5 `49ef1a03…`; reader `83f36dcc…`, `n5_zip_projects_markers_at` `0c8b9f8f…`), then Part H
      (ledger `20261008155407 n5_generation_publish_part_h`, md5 `0a54d2a6…`; activate `6e7ce8ad…`,
      problems `95eb269f…`, record_proof `b8164d98…`; proof table RLS on, 0 visitor grants).
      `n5-national-2026-10-08` then went READY → proof #1 **passed** 20:18:41Z against 10-07
      (`problems {}`, browser 16 ZIPs, 0 mismatches, 4 changed; declared list md5 `7d1bf19a…`) →
      ACTIVE 20:19:19Z (tick run `37834527002`). After: the public reader equals 10-08's answer on
      6/6 checked ZIPs and differs from 10-07's on 5 of them (control).
    - ⚠️ **`prove_dry`'s reader-parity control first compared the BASELINE with the public reader**,
      so its first run (`37804664654`) failed on exactly the 8 ZIPs that changed 10-06 → 10-07 while
      the browser half passed 16/16. It now compares the serving generation (#1722, E27); `prove`
      was never affected, since there the baseline is the serving generation. While a build runs, a
      queued `prove_dry` is usually replaced by the next tick in the one-run concurrency queue.
  - **Disk:** the provisioned size is READ from the Supabase Management API
    (`/v1/projects/<ref>/config/disk`, `attributes.size_gb` GiB, minus 512 MiB) once per run, so
    an autoscale resize needs no edit (founder, 2026-10-01: "i can not be doing this for years").
    `DISK_TOTAL_MB` (`36352`, the 2026-09-29 36 GB reading) is the FALLBACK when that read fails;
    the run log prints `provisioned disk MB … [source]`. The 2,048 MB floor is unchanged. One
    build ≈ 2.9 GiB. Pinned by `scripts/test_disk_size.py`.
    ✅ Verified live 2026-10-01 18:27Z (run `36901928216`): `provisioned disk MB 36,352
    [Supabase disk config (36 GB)]`.
  - **A halted shard is retried, up to 3 tries.** `n5_claim_shard` never reclaims a `halted`
    shard, so one timeout used to leave a build unable to finish. Unattended ticks now put a
    halted shard tried fewer than `MAX_SHARD_ATTEMPTS` (3) times back to `pending` before
    claiming; a rerun deletes its own partial slice and every gate runs again. A shard that
    halts 3 times stays halted and `n5_map1_build` alarms. Seen first 2026-10-01: shard 010
    of `n5-national-2026-10-01` timed out freezing ZIP 01001 minutes after the 2.9M-row open,
    while the next 145 shards ran clean (requeued by hand once, attempts 1).

- ✅ **2026-09-29 — THE SECOND NATIONAL GENERATION IS SERVING: `n5-national-2026-09-27`
  (ACTIVE since 20:30:14Z; `n5-national-2026-09-25` is its predecessor, so `rollback` restores
  it exactly).** READY passed on the first attempt — no INV-1 gap, confirming the Part F fix.
  - **Serving == candidate:** membership **911,527**, fp `1958341294288126` · markers
    **1,018,870** · status **12,722**. The pre-switch serving fp re-measured equal to the value
    recorded at the first activation (`1945248397386972`), so nothing moved underneath.
  - **Newly visible: 9,966 projects · 633 ZIPs** (`geo.n5_generation_entries`), led by
    miami-building-permits 4,157 and tempe-building-permits 3,100 — the sources whose rows were
    re-created after the 09-25 cutoff. 85282 / 33133 / 33127 render 1,184 / 2,494 / 1,558 markers,
    all `boundary_complete`.
  - **Left: 3,831 projects** = 3,751 no longer in `public.app_projects` + 60 re-created after this
    build's cutoff (2026-09-27 16:59:37Z; the next generation recovers them) + 20 `POINT_REJECTED`.
  - Operationally: GitHub's hourly schedule dropped several ticks; the build was driven by
    dispatches plus the ticks that did fire. `open` got a 524 and committed — fixed for the next
    open by #1398 (open now proves a lost response from state).

- ✅ **SUPERSEDED 2026-09-27 — THE GENERATION PATH RAN END TO END AND MAP 1 NOW SERVES
  `n5-national-2026-09-25` (ACTIVE since 15:00:49Z; `legacy-phase1-2026-09-01` is SUPERSEDED and
  recorded as its predecessor, so `rollback` restores it exactly).** The heading and the ⛔ bullet
  below are the dated receipt of 2026-09-25; read this first.
  - **Serving == candidate, fingerprinted:** membership **905,390** rows, order-independent fp
    `1945248397386972` (was 901,465 / `1936506161376757` — re-measured equal to the pre-activation
    baseline immediately before the switch) · markers **1,012,663** (was 1,004,080) · status
    **12,722** (was 12,719) · **874,158** projects. Sample ZIPs through `app_zip_projects_markers`:
    97503 1,852 markers · 97502 1,528 · 40207 837, all `boundary_complete`.
  - **Newly visible (`geo.n5_generation_entries`): 68,575 (ZIP, project) pairs · 66,491 projects ·
    2,618 ZIPs.**
  - ⚠️ **AND 64,130 PROJECTS LEFT MAP 1 — measured, not inferred from the +3,925 net.** Split,
    summing exactly: **57,307** no longer exist in `public.app_projects` at all (their sources
    pruned them; the legacy build had kept serving records the canonical table had dropped) ·
    **6,691** still exist but were **re-created after the cutoff** (`created_at` 2026-09-26 00:16Z →
    09-27 08:15Z against cutoff 2026-09-25 22:01Z — Miami, Tempe and others re-ingest by
    delete-and-insert), so the frozen snapshot does not contain them; **the next generation
    recovers them** · **131** `POINT_REJECTED` · **1** `NO_INTERSECTION_WITH_GENERATION_ZCTAS`.
    57,307 + 6,691 + 131 + 1 = 64,130.
  - **READY first refused on INV-1 (17 of 1,031,884 keys, reported as 18 over chunks), and INV-1
    was right.** Both causes were in `geo.n5_gen_record_unresolved` and fixed at the cause by
    #1392 / Part F (md5 `26db5d6c…` → `7264883d…`): the catalogue join used the raw registry_id
    while the shard files a registry-less key under `'(null)'` (5 `tdlr_tabs` keys →
    `REGISTRY_NOAUTH`), and a publisher that timed out in its shard had no class (10 kytc + 2
    wisdot keys → `RECOVERY_PUBLISHER_UNREACHABLE`, read from that shard's persisted report). No
    catch-all was added. Unresolved total **54,725**.
  - Receipt: `docs/maps-coverage/N5-GENERATION-RUNNABILITY-AUDIT-2026-09-25.md` §"Outcome".

- ⛔ **THE GENERATION PATH (`open` → `work` → publish → `ready` → `activate`) HAS NEVER RUN END TO
  END AGAINST PRODUCTION, AND IT CANNOT YET.** The first real `open` (run `36172375498`) was
  refused, wrote nothing, and a read-only audit of the whole path against the LIVE catalog then
  found **11 blocking defects**, each adversarially verified. Receipt, evidence and fix class for
  each: `docs/maps-coverage/N5-GENERATION-RUNNABILITY-AUDIT-2026-09-25.md`. **Do not dispatch
  `open` again until they are fixed** — a re-run after the capture commits and before the
  generation row exists leaves ~1.4 GB of orphaned snapshot rows under a name `open` then refuses.
  🔑 The executable suite passed because its fixture is more permissive than production and seeds
  evidence nothing in production writes; **a green suite here proved the design, not the run.**

- **Map 1 reads only the ACTIVE / ACTIVE_LEGACY generation**, through `geo.n5_serving_membership`
  / `_marker` / `_status`. Every reader of the base tables is spliced onto those views in PART C,
  which aborts if any reader it did not name still reads a base table.
- **Candidate rows are written only while their generation is BUILDING.** The database enforces
  this (`geo.n5_generation_row_guard` on all four serving-plane tables), so a build can never
  touch what residents see, and the old in-place writers fail closed.
- ⛔ **`n5_boundary_first.py`, `n5_unit_a_shadow.py` and `n5_a3_markers.py` (except `bench`)
  are RETIRED.** They deleted and re-inserted the SERVING rows prefix by prefix, with no
  generation. Do not re-run them through `phase2-b1-zcta.yml`. The one writer is
  `n5_orchestrate.py` → `scripts/n5_publish.py` → `geo.n5_gen_publish_prefix`.
- **Lifecycle:** `open` → `work` (shards, then publish every prefix, then
  `geo.n5_gen_record_unresolved`) → `ready` (`geo.n5_generation_mark_ready`) → `activate`. The
  COMMIT of `geo.n5_generation_activate` is the only serving switch; no rows are copied.
  `rollback` restores a superseded generation by state alone.
- **"Newly visible on HomeSignal" is derived, not stored:** `geo.n5_generation_entries(G)` =
  G's membership minus its predecessor's. It includes geography corrections, so it never means
  "new project". It is derivable only while the predecessor's rows exist, and discard refuses
  the serving generation's predecessor.
- **ONE AUTHORITY — `public.app_zip_geography_cutover` is no longer a serving switch.** It was the
  legacy build's per-ZIP rollout flag. `app_projects_for_zip` (the ZIP page, `development.html`,
  `property.html`, `properties.html`) served Development only where it was enabled, while Map 1
  never consulted it. PART C derives both `app_projects_for_zip` and `app_zip_geography_state`
  from the serving generation. Measured 2026-09-25: enabled-and-verified = the 12,013
  boundary_complete ZIPs exactly (0 either way), so no output changes today. The table stays as
  the historical rollout record; only the diagnostic `refresh_maps_zip_export` (no readers)
  still reads it.
- **Publication scope = shard prefixes ∪ every canonical prefix** (`geo.n5_generation_publish_scope`).
  Shards alone would leave **40 prefixes / 445 ZIPs** with no status; **442** of those serve a
  measured zero today and would regress to 'unknown' on activation.
- ✅ **FIX 3 (2026-09-29): THE OTHER 3 OF THOSE 445 — 94128, 95219, 99128 — HAD NO ROW IN THE
  LEGACY GENERATION AT ALL, AND HAVE SERVED `boundary_complete` SINCE 2026-09-27.** Each is the only
  canonical ZIP of its prefix, and the retired legacy writer built only shard prefixes. **A status
  row must also be the RIGHT one**: READY/ACTIVATE now refuse `canonical_zip_status_disagrees_with_boundary`
  (status vs `geo.zcta_boundary`, both directions; Part D D11, applied by Part G on 2026-09-29
  23:56Z, live `md5(prosrc)` `66f5995d…`). Receipt:
  `docs/maps-coverage/N5-FIX3-THREE-ZIP-SERVING-GAP-2026-09-29.md`. `pending` now has no live member
  by design; `verify-map1-zip-states` exercises it synthetically and fails if any of the three reads it.
- **Proof:** `test/n5_generation_pg/run_suite.py` (78 assertions + 22 mutations, all killed; run
  2026-10-01 on PostgreSQL 16) via `n5-generation-publish-suite.yml`;
  `test/n5-generation-publish.test.mjs` (84 static checks); `run_part_g_rollback.py` (15 checks).
  *(This line read "58 assertions + 10 mutations … 53 static pins" until 2026-10-01; it went stale
  as Parts D-G added tests.)*
- **Part G rollback:** `docs/n5-generation-publish-part-g.rollback.sql`. It is generated by
  `build_part_g.py`, fingerprint-proven to restore the pre-Part-G body (`611926…`), and NOT
  applied. Use it only if the boundary-agreement check refuses a correct build. Then revert
  D11 in Part D too. The first real build under the check, `n5-national-2026-09-29`, was activated
  2026-09-30 12:22Z with 0 disagreements.
- ✅ **FIX 4 (2026-10-01): OF THE 706 `not_measured` ZIPs, 0 ARE HOMESIGNAL BOUNDARY OMISSIONS.
  704 are legitimate non-ZCTA ZIPs and 2 (84684, 84685) are ZIPs whose existence is not established.
  All 706 stay `not_measured`.**
  - Split, from zipcodes 3.0.0 (its types and decommissioned flag are unitedstateszipcodes.org data,
    not USPS's): PO Box 498 · unique 107 · standard ZIP with no Census ZCTA 52 · decommissioned in
    the dataset 47 · not in the dataset 2.
  - `geo.zcta_boundary`'s 33,791 codes are md5-identical (`7e927a8e…`) to Census TIGERweb's 2020
    ZCTA set. 0 of the 706 are in it. The Census code sets are committed, so this re-checks offline.
  - ⛔ **Do not give any of them a polygon** (neighbour, centroid, radius or the 2010 delineation).
    ⚖️ **SUPERSEDED 2026-12-09 by the founder ruling in section 5b, for any ZIP that gets a HomeSignal-derived boundary. A ZIP
    that does not get one stays unpolygoned and `not_measured`, and this line applies to it.**
  - ✅ **THE 47 ARE BACK ON THE SITE, AS COVERAGE-LIMITED PAGES (founder, 2026-10-03). This replaces the
    2026-10-01 withhold ("take them off live site until i can investigate further"), which is gone.**
    The decommissioned flag came from a THIRD-PARTY dataset, not USPS; a missing Census ZCTA proves
    nothing about mail (PO-box and single-organization ZIPs have none and receive mail daily).
    - **TWO FILES, one generator (`scripts/build_zip_coverage.py`; `--check` re-derives both;
      `test/zip-coverage.test.mjs` fails on a hand edit).** The INTERNAL record
      `docs/maps-coverage/fix4/zip-coverage-internal.json` keeps the full provenance and is never
      deployed (`docs/` is outside the Pages artifact): `postal_status` · `postal_status_source` ·
      `postal_status_verified_at` · `zip_type` · `zcta_2010_status` · `zcta_2020_status` ·
      `map_coverage` · `page_mode` · `verification_notes`. The PUBLIC `lib/zip-coverage.json` is what
      browsers receive and is DERIVED from it: **only `zip_code`, `zip_type`, `map_coverage`,
      `page_mode`** per ZIP, plus the approved copy. No provenance, no review notes, no vendor or
      "decommissioned" wording, no place names. `validate_public` and a Pages step refuse any
      reintroduction. A ZIP with no entry is a standard page. All 47 are `unverified` /
      `third_party_flag` / never verified / `address_only`; **28 `specialized_zip`** (20
      single-organization + 8 PO box) and **19 `verification_pending`** (regular street ZIPs, incl.
      98205 and 98929, which had a 2010 area).
    - **Specialized heading (founder, 2026-10-03): "HomeSignal coverage for ZIP [ZIP]"**, which says
      nothing about the Postal Service. It replaced "This ZIP is active in HomeSignal".
    - ⛔ **NOTHING IS `retired` OR `active` WITHOUT USPS EVIDENCE.** The validator refuses either on a
      third-party flag, and `retired` only with `postal_status_source = usps_verified` and a date. That check
      runs on the INTERNAL record, which is the only place the evidence exists; the public file then
      carries just `page_mode: retired`. **The mode is decided ONCE, in `build_zip_coverage.py`**
      (`validate_public` refuses a mode outside the vocabulary and a `standard` entry with no Census
      area); `gen_zip_pages.py` reads it, and `shell.js` and the live verifier only check it is a known
      value, failing SAFE to `verification_pending` for one nobody built (2026-10-08: it used to be
      re-decided in three places). **The public file ships only the copy for modes in use, and the
      word "retired" is refused in it while no ZIP is retired** (the dormant text stays in the internal
      record).
    - **What a visitor gets:** `/community/<zip>/` keeps its normal URL, HTTP 200 and its usual Rule F
      robots/sitemap decision (never noindex merely for lacking a ZCTA). The page shows the founder's
      coverage panel plus its government notices, meetings and local news; **no ZIP map, no stat tiles,
      no development cards, no ZIP-wide count or "0 projects"**. `development.html` / `homesignalmap.html`
      with `?zip=` show the same panel (noindex, canonical to the document); an address search (lat/lng)
      near one of them is NEVER replaced. Primary CTA: the homepage address search (`/?near=<zip>`, a hint
      and focus only); secondary: the page's `#zip-nearby` section.
    - ⚠️ **The nearby link is absolute on purpose**: the generated documents set `<base href="/">`, so a
      bare `#zip-nearby` resolves to the HOME page. The browser test caught it.
    - The other 659 no-boundary ZIPs are UNCHANGED: they keep the standard page with the 2026-10-02
      "no mapped area" sentence. Extending the panel to them is a founder call, not done here.
    - Developer-only view (reads the INTERNAL record): `node scripts/zip-coverage-report.mjs [zip…]`. Tests:
      `test/zip-coverage.test.mjs`, `test/zip-coverage.browser.test.mjs`.
  - ⏸️ **84684 AND 84685 ARE WITHHELD TOO, AS UNVERIFIED, NOT AS RETIRED (founder, 2026-10-03).** They are
    now `page_mode unverified` in the coverage model (internal record: `postal_status unverified`,
    `map_coverage none`, the audit notes below; public file: the four fields only). No document, no
    sitemap entry, no sibling/city/project link, no redirect; the shell shows a noindex notice that says
    we could not confirm the ZIP is an active USPS ZIP. Neither is claimed retired, invalid,
    decommissioned, active or geographic. The old withheld list (`lib/withheld-zip-pages.json`) is gone:
    this ZIP-level decision and the 47-ZIP restore now share ONE mechanism.
    - **Why:** USPS lookup was unreachable (`tools.usps.com` blocked from the sandbox); both are absent
      from zipcodes 3.0.0 and Census 2010/2020 ZCTA. The names "West Mountain" / "Woodland Hills" are
      registry labels from Census place points, not USPS assignments. Do not derive locality, county,
      civic, map or related-ZIP content from them, and do not substitute 84651 (West Mountain's
      mailing ZIP in web sources) or 84653 (Salem / Woodland Hills) for them.
    - **Re-audit only after USPS or USPS City State Product verification.** Then change its entry
      in `scripts/build_zip_coverage.py`'s derivation (a verified ZIP type sets its page mode).
    - `canonical_zip_registry` is untouched: 12,722 rows, both ZIPs present (read 2026-10-03).
    - `scripts/verify-maps-rollout.mjs` no longer walks 84684 (it was the "hardest centroid" probe); no
      ZIP was substituted. `lib/generated/gov-notice-coverage.json` still lists both (a delivery lookup,
      never a page). `docs/maps-full-rollout-migration.sql` still carries the Census place points; they
      are inert while the pages have no page.
  - The class is decided only by `scripts/fix4_classify_no_boundary_zips.py`. Per-ZIP record:
    `docs/maps-coverage/fix4/no-boundary-zip-classification.csv`. Receipt:
    `docs/maps-coverage/N5-FIX4-NO-BOUNDARY-CLASSIFICATION-2026-10-01.md`.
  - ⚠️ **Fix 3's D11 check does NOT trust `geo.zcta_boundary` to be complete; do not re-derive
    that it does.** It was claimed during Fix 4 and retracted before merge (receipt §5). The
    publisher reads the sha256-pinned TIGER archive itself, so a deleted or short table disagrees
    with it and READY/ACTIVATE refuse (test B2).
- ⛔ **CAPACITY GATE: PRODUCTION MIGRATION/CUTOVER IS BLOCKED UNTIL VERIFIED DATABASE CAPACITY IS
  SUFFICIENT.** PART A and PART B each raise unless the operator sets `n5.verified_free_disk_mb`
  to an INDEPENDENTLY verified physical free-disk figure ≥ 2,048 MB floor + 950 MB PART B peak.
  The 11,607 MB "total" hard-coded in the N5 scripts is NOT evidence and must not be used to derive
  it. PART B builds ~450 MB of indexes before PART C frees ~375 MB.
- ✅ **VERIFIED PHYSICAL CAPACITY (Supabase dashboard, founder-read, 2026-09-25): provisioned
  database disk 18 GB · utilization 81% · Database 11.3 GB · WAL 2.7 GB · System 206.1 MB.** This
  REPLACES every assumption that the physical disk is 11,607 MB. ⚖️ **Verdict: 18 GB is
  INSUFFICIENT** for the migration plus a retained second generation plus the 2,048 MB floor; the
  provisioned disk is being increased before anything proceeds. Full receipt, arithmetic and the
  corrected second-generation size (it is ~2.9 GB, not ~1.25 GB — the ~1.25 GB omitted the new
  snapshot): `docs/maps-coverage/N5-CAPACITY-VERIFIED-2026-09-25.md`.
  - ⚠️ The scripts still carry `DISK_TOTAL_MB` = 11,607 (unchanged; no code was touched). Against
    the real 11.3 GB database + 2.7 GB WAL that constant yields a NEGATIVE "free" figure, so those
    guards refuse on a wrong number rather than a right one. Set `DISK_TOTAL_MB` from the verified
    provisioned size when running them; do not treat 11,607 as capacity.
- 🔑 **MAP 1'S ZIP READ COMPARED `char(5)` KEYS WITH A `text` PARAMETER, SO IT NEVER USED ITS
  INDEX (2026-09-26).** `zcta5` / `zip` are `char(5)` on all three serving tables; `p_zip` is
  `text`. Postgres casts the column (`(zcta5)::text = p_zip`), no index covers that, and every
  `app_zip_projects_markers` call scanned the whole serving plane. Measured: 411 PostgREST calls,
  mean 4.6 s, max 24.5 s against the function's own 25 s timeout, ~119,000 blocks read per call;
  a cold call took 30.1 s and Map 1 showed "could not be read just now". The same marker read with
  a `char(5)` value: 19 ms, 68 blocks. `app_authoritative_projects_for_zip` (the ZIP page) already
  copied `p_zip` into a `char(5)` variable; `docs/map1-zip-read-char5.sql` gives Map 1's reader the
  same shape. Output cannot change: `p_zip` is refused unless it is exactly 5 digits, and all
  1.9 M stored keys are. Proof: `test/n5_generation_pg/run_map1_char5.py`.
  - ✅ **APPLIED 2026-09-26 21:33Z** (`apply_migration`, ledger `20260926213351
    map1_zip_read_char5`, stored text = the committed file byte for byte, md5 `6d57aa41…`, 7,741
    chars). Body `5517dce9…` → `4918783a…`; owner, grants, SECURITY DEFINER, STABLE, search_path
    and the 25 s timeout unchanged. **Same answers, byte for byte, on 6 recorded ZIP reads**
    (97702 dev + facility, 01004 not_measured, 01009 zero projects, 94128 no status row, 28451 the
    largest at 8.8 MB), and the public PostgREST call for 97702 returns the same 996,316 bytes.
  - **Measured after:** 97702 3,221 ms / 128,931 blocks read → **69 ms / 0 read**; 28451 → 576 ms
    (before, four large ZIPs in one call ran past 60 s); the public call for 97702 used 82 ms of
    database time and read 0 blocks (before: mean 4,553 ms, ~119,000 blocks read per call).
  - **Pattern to keep:** a function that reads a `char(5)` key compares it with a `char(5)` value,
    never with a `text` parameter. A plan line reading `(zcta5)::text = …` is this defect.

## 7.11b A MISSED ATLAS OR EPOCH READ PAGES — `dc_acquisitions` (2026-10-23)

Both daily data-centre reads (homesignal-ingest `ingest-compute-atlas.yml` 09:40 UTC, `ingest-epoch-ai.yml`
10:10 UTC) got no GitHub runner on 2026-10-21 and 2026-10-23 and wrote nothing; the hourly monitor read nothing
about them. `docs/dc-acquisitions-monitor.sql` splices an alertable `dc_acquisitions` check into
`pipeline_health_tick()` (same splice discipline as ingest's `20261023160000`; it lives here because ingest's
Step-2A isolation gate forbids that repo naming `dc_*` objects). For every ACTIVE `dc_source` distribution it
fails when no `SUCCESS_COMPLETE` run completed in 30 h, or the newest run failed or is still open after 2 h.
Measured first: all 92 runs ever were `SUCCESS_COMPLETE`; the only 48 h gaps in 30 days are the two missed days.
When it pages, dispatch that source's ingest workflow with `mode=apply`. Test: `test/dc_acquisitions_monitor_pg`.

## 7.12 ONE CANONICAL GEOGRAPHY AUTHORITY: A DERIVED GEOCODE CORROBORATES OR CONTRADICTS BY ITS OWN MEASURED ERROR (2026-09-24)

**Every coordinate claim is classified by what the evidence is, and authority follows that
class. Source names play no part.** The single definition lives in
`public.dc_entity_geography_evidence`:
- `PUBLISHER_SITE`: a publisher's point with no area statement and at least 2 decimal places.
- `DERIVED_ADDRESS`: a HomeSignal geocode of a published street address. It carries its calibrated
  error.
- `PUBLISHER_NON_SITE`: the publisher's own sentence says the point is a town, area or administrative
  location.
- `PUBLISHER_UNUSABLE`: 1 decimal place or fewer on either axis.

Order of authority: publisher site, then derived address, then non-site/unusable, which never
places anything. The publisher's `exact` label only breaks ties **inside** a class.

**Two site claims contradict each other only beyond what their own evidence allows**
(`public.dc_site_claims_conflict`):
- The allowance is the sum of their quantified errors. A derived point's error is the calibrated
  2,000 m.
- Two publisher site points carry no number, so they use the 1 km peer tolerance.
- **Inside the allowance, a derived point corroborates** (`CORROBORATED_BY_DERIVED_ADDRESS`). It
  never vetoes.
- **Beyond it, the entity fails closed** as `SOURCES_DISAGREE`, flagged
  `DERIVED_ADDRESS_BEYOND_UNCERTAINTY` or, between two publishers, `SITE_CLAIMS_CONFLICT`.

The ZIP never votes: no ZCTA, provider ZIP, centroid or nearest ZIP is used in authority.
Membership is decided afterwards, from the canonical point alone.

🔑 **The 2,000 m allowance is the evidence, not a knob.** The Step 3D calibration geocoded 200 Atlas
records' own street addresses and compared each with the same record's own site point:
- p50 120 m · p95 396 m · max 1,801 m;
- 200 of 200 in the same ZCTA.

A gap wider than that is not geocoder noise. It means the address and the point describe different
places, and nothing can say which one is wrong.

**Lancaster is decided by that rule, not by a person.** Measured on the read-only replica
(run `36053496125`):
- It is the **only** entity nationally with more than one usable site claim.
- **Atlas** `coreweave-lancaster-pa`:
  - 40.0379, -76.3055; 4 dp, `exact`, no location note;
  - its own street is "216 Greenfield Road";
  - lies in ZCTA 17602, **5 m** from its edge.
- **Epoch**:
  - the same address geocodes to 40.04869, -76.25609 (range-interpolated, 1 candidate);
  - lies in ZCTA 17601, 481 m from its edge.
- **4,374 m apart**, 2.4× the calibrated maximum.

So Atlas's point and Atlas's own address disagree beyond anything the geocoder has been observed
to do. The entity stays `GEOGRAPHY_UNRESOLVED` (`DERIVED_ADDRESS_BEYOND_UNCERTAINTY`), identity
stays `AUTO_CONFIRMED_MATCH`, and the facility is not drawn.
- ⛔ **Do not "restore" it with an exception.** G14 pins that no facility, place or coordinate
  literal exists on the authority path.
- ⚠️ **Residual, stated:** Atlas's own street addresses are not geocoded by the ingest. The same
  internal inconsistency can therefore exist, undetected, on an Atlas-only facility. It was found
  here only because Epoch brought the address into the geocoder.
  - ✅ **Closed by §7.13 (2026-09-25, PR #1335)**, and measured. 48 entities carrying an Atlas record
    fail closed on this rule once Atlas is admitted: Lancaster (already withheld) plus **47 never
    detected before**, 25 of them published today. The bullet above is the dated receipt of the gap.

**What `exact` means in practice, measured:** of 717 current Atlas points labelled `exact`:
- 592 are site-class;
- **110 carry the publisher's own town/area statement**;
- 15 have 1 decimal place or fewer.

A label is not evidence of a site.

**Pinned:**
- `test/dc_geography_pg` G14–G18: peer conflict, peer agreement, three sources with one dissenter,
  an `exact` area point against a peer site point, and the function's boundaries.
- `test/dc_epoch_geography_pg` E34–E36: corroborated, cross-ZCTA, and Lancaster-shaped.
- Mutations G1–G13, each killed:
  - G1–G3, G12: a source, label or number buys authority;
  - G4: a derived point always wins;
  - G5, G6: any difference is a disagreement / a derived point is held to 1 km;
  - G7: the closest pair wins;
  - G8 both ways: the ZIP votes;
  - G9–G11: a provider ZIP, a centroid or the nearest ZIP breaks the tie;
  - G13: a peer conflict publishes.
- `test/dc-canonical-geography.test.mjs` G14/G15: facility literals and source names, each shown
  catching an injected exception.

## 7.13 A PUBLISHER'S OWN ADDRESS CHECKS ITS OWN POINT — ACQUIRED FIRST, ADMITTED ONLY AFTER REVIEW (2026-09-25)

**Every publisher that states a street address now has that address geocoded through the ONE
production ladder and compared with its own point by the SAME `dc_site_claims_conflict`.** No
Atlas geocoder, no Atlas geography rule, no Atlas reader. PR #1335. Full receipt:
`docs/dc-atlas-dryrun-receipt-2026-09-25.md`.

⚖️ **STAGE 10 (2026-09-26): ATLAS IS ADMITTED IN THE DDL OF RECORD — founder-approved after the
admission dry run.** `dc_derived_address_admitted` now admits exactly `epoch_ai/data_centers` and
`compute_atlas/facilities`. The dry run on that day's production copy (run `36253526398`, PR #1356)
measured Map 1 1,842 → 1,817 rows / 768 → 757 ZIP pages: **1 added, 26 withheld (SOURCES_DISAGREE),
0 moved**, every change attributed. The founder lifted this session's no-admission / read-only rules
for stage 10 explicitly.
- ✅ **APPLIED 2026-09-26 18:48 UTC AND VERIFIED — production admits Atlas.** Run `36263746674`
  (`dc-atlas-admission-apply.yml`, main, confirm `ADMIT-ATLAS-STAGE-10`): generated artifact
  `docs/dc-atlas-admission-apply.sql` (sha256 `2c2c8571…`), in-transaction drift guard on the live
  switch's `md5(prosrc)` `cd968b64…`, bounded lock wait, post-condition, definition parity. Live
  switch now `31cb6c9e…`, byte-identical to the DDL of record (recomputed from the file).
- ✅ **STAGE 11: live Map 1 equals the reviewed list EXACTLY.** After the 19:25/19:35 resolver runs:
  1,817 rows / 757 ZIPs; the 18:58 snapshot minus the 26 withheld plus Google 46360 fingerprints to
  the live `18944a61…`, with a control reproducing the snapshot's own fingerprint. Identity
  fingerprints unchanged. Full receipt: `docs/dc-atlas-admission-receipt-2026-09-26.md`.
  - ⚠️ **A Map 1 fingerprint is ZIP membership, not position.** The within-ZIP half was measured
    separately: 2,127 / 2,127 publisher-point placements sit exactly on their observation's point.
  - ⚠️ **The admission changed 21 decisions the review list did not show:** 21 more entities
    (16 `CONFIRMED_DC`) are now `DERIVED_ADDRESS_POINT` at a 2 km Atlas-derived disk, **on Map 1 neither
    before nor after** (the disk does not fit one ZIP). A future review list must cover geography
    decisions, not only Map 1 rows.
- 🔁 **ROLLBACK EXISTS AND IS TESTED, NEVER APPLIED:** `dc-atlas-admission-apply.yml` → confirm
  `ROLLBACK-ATLAS-STAGE-10` runs `docs/dc-atlas-admission-rollback.sql` (Phase A's body from
  `PHASE_A_REGION`, not retyped). Offline proof: one resolver run after a rollback restores the
  pre-admission Map 1 exactly. After a real rollback, revert the DDL of record too.
- The Phase A artifact still regenerates byte for byte: its generator restores exactly the stage-10
  region (extracted from git, sha256-pinned to `891bb210…`). **The pre-admission instruments refuse
  cleanly on their production preconditions** (corrected 2026-09-26: an earlier line here said they
  fail with "admission body shape changed"; checked, they stop first with "Atlas is admitted in
  production" / "already admitted" / "production already carries this change") — retired receipts.

**Why it was missing: two source-keyed shortcuts, both removed.**
- `dc_geocode_input` had one Epoch branch; every other source got `NO_GEOCODE_RULE`.
- The resolver paired claims with `a.source_key < b.source_key`, so a claim only ever met ANOTHER
  source's claim. Rule_version 5 pairs by `(source, class, observation)`.
- Before changing the pairing, it was measured that every live entity carries at most one claim per
  (source, class). So the only new pairs are a publisher point against its own derived point.

**Extraction is per source; policy is one.** `dc_publisher_stated_address` only reads each
publisher's schema. Atlas's `location.street, city, state postalCode` is composed in the calibration's
shape. `dc_geocodable_site_address` decides geocodability and names no source.

🔑 **ACQUIRED ≠ ADMITTED.** `dc_derived_address_admitted` is a deployment gate over an extraction,
never a rank.
- A non-admitted extraction's derivations are queued, derived and stored. They reach nothing: not the
  geography evidence, not the geography provenance, and not identity candidate K3.
- Measured on the national replica, Phase A changed **0 Map 1 rows and 0 geography decisions** across
  all 12,722 ZIP pages, with the 763-address Atlas queue fully derived and loaded.
- ⛔ **Admitting Atlas is ONE reviewed edit** of that function, and of the pin
  `test/dc-atlas-validation-structure.test.mjs` A2/A4 that fails until it is made deliberately.

**What admission does, measured (Phase D, run `36078120976`):** Map 1 goes from 1,814 to 1,790 rows.
- **25 removed:** publisher site point vs its own address beyond 2,000 m → `SOURCES_DISAGREE`.
- **1 added:** a town-centroid pin placed by its own address.
- **0 moved, 0 ZIP-changed.**
- Of 969 published Atlas facilities: 97.42% unchanged, 48.81% corroborated, 48.61% have no address to
  check.
- 21 of the 25 carry Atlas's own `PUBLISHER_APPROXIMATE`. CoreSite DE3's point is the conventional
  downtown-Denver coordinate, 5.6 km from its stated address.
- **30 bad points sat in the same ZCTA as their own address** (V09). A same-ZIP test passes every one.

- ⛔ **Absence is never evidence.** 143 failed and 6 ambiguous geocodes, plus 1,311 records with no
  street, leave their publisher point exactly as it was.
- ⚠️ **Coverage is bounded by the source.** 1,311 of 2,187 Atlas records state no street address.
  Validation reaches every Atlas record that states one, not every Atlas record.
- **Derivation, measured:** 763 addresses in 407.7 s on the replica. The writer batch is 400; on
  2026-09-25 the live queue (789) drained in two batches. The queue SQL orders admitted work first and
  works on either side of the apply.
- #1324's apply artifact is **frozen by hash** (it was applied). `dc-epoch-dryrun.yml` is dispatch-only:
  its production step refuses by design once production is past #1324.

**Pinned:**
- `test/dc_atlas_validation_pg`: 20 checks; mutations X00–X18 all killed.
- `test/dc-atlas-validation-structure.test.mjs`: 21 checks, each with a positive control.
- `scripts/dc-atlas-replica-dryrun.sh`: the national receipt. Its offline proof is
  `test/dc_atlas_validation_pg/replica_offline.sh` (fakeprod byte-identical; parity negative control
  executed).

### ✅ PHASE A IS LIVE (applied 2026-09-25 14:49:47Z). ATLAS IS STILL NOT ADMITTED.
Receipt: `docs/dc-atlas-phase-a-deploy-receipt-2026-09-25.md`.
- **Applied by `dc-atlas-phase-a-apply.yml`** (run `36149909384`, merged in #1339). The committed
  artifact ran byte for byte through psql `\i`, sha256 `891bb210…`.
  - `lock_timeout 5s` was asserted inside the applying session, on one backend pid, before and after.
  - Runtime 2.4 s, with 0 blocked sessions. Definition parity: 30/30 objects equal to the DDL of record.
  - That path is the fix for #1324's apply, which had no lock timeout. Its offline proof shows a held
    lock failing the apply in 5.05 s with 0 objects committed.
- **Acquired, not admitted:**
  - The Atlas queue drained in 2 batches (400 + 389).
  - `dc_address_geocode` went 56 → 845, with 0 duplicates.
  - 650 Atlas derivations were accepted. **0 reach geography evidence.**
- **Zero effect — HARDENED PROOF (PR #1344), superseding the #1341 counterfactual.** Production is only
  READ. `scripts/dc-atlas-phase-a-proof.sh` / `dc-atlas-phase-a-proof.yml`; the one comparator is
  `scripts/dc_phase_a_proof.py`. Receipt: `docs/dc-atlas-phase-a-deploy-receipt-2026-09-25.md` §"Hardened
  proof".
  - 🛑 **The #1341 counterfactual had two defects, and its zero was not evidence.** It copied production
    AFTER the new-code identity run (15:25Z), so OLD never replayed identity from the pre-resolver
    inputs. And its comparator was never shown able to detect a nonzero. `dc-atlas-phase-a-counterfactual`
    is deleted.
  - **True pre-identity replay.** T = `2026-09-25 15:25:00.080497Z`, the first identity run after the
    14:44Z Atlas and 15:10Z Epoch acquisitions. The state at T is rebuilt from production's history plus
    the retained `dc_phase_a_*_before_20260925` snapshot (13:43:12Z), and validated four ways against
    evidence it did not use:
    - V1: it reproduces the snapshot's own Map 1.
    - V2: it reproduces the live 14:52:45Z Map 1 (1,084 rows, `c874ef2a…`).
    - V3: the only resolver runs in [S,T) (14:25, 14:35) ended before the first new input (14:44). The
      OLD code they ran writes 0 on that state, so no write can hide behind a later T timestamp.
    - The NEW replay reproduces production's actual 15:25/15:35 decisions row for row.
  - **The instrument is proven to detect:** 9 positive controls on disposable clones, all detected; 8
    carry an exact expected result (admission end to end requires any nonzero difference) (run `36176907428` on `6ac7d13`):
    - Map 1 row move, and an equal-totals swap;
    - parity refusal;
    - identity (an entity; a link plus a decision);
    - geography;
    - admission (the gate, and END TO END through the NEW resolvers: Map 1 1,835 → 1,811 on a disposable
      replica);
    - an evidence leak.
    Plus 13/13 comparator mutants killed, and an assertion that OLD and NEW are genuinely different code.
  - **Result (run `36176907428`):** OLD and NEW are identical from the same start fingerprint
    (`5448f00d…`), with floats and geometry compared exactly.
    - Identity 25,762 rows, row diff 0.
    - Geography 4,105 decisions, row diff 0. `rule_version` restamping is the only difference, and is
      not a decision.
    - Map 1 over all 12,722 ZIP pages: 1,835 rows / 767 pages, 0 added, 0 removed, 0 moved, 0 ZIP-changed.
    - Atlas derived evidence in the NEW plane: 0.
  - 🔒 **The proof job, and `dc-atlas-dryrun`, run ONLY on manual dispatch from `main`.** Both hold
    `SUPABASE_DB_URL`, which can WRITE to production.
    - ⚠️ **This is hygiene, not a security boundary.** On `pull_request`, GitHub runs the workflow file from
      the PR's own head. A same-repo PR can delete the guard, or add a new workflow, and still read
      repository secrets.
    - **The real boundary** is a protected `environment:` with required reviewers holding those secrets.
      That is a founder settings action, and it is still open.
    - `test/workflow-secret-exposure.test.mjs` fails any NEW secret-holding job wired to run on
      `pull_request`. It accepts a job only if its `if:` is a pure conjunction containing exactly
      `github.event_name == 'workflow_dispatch'`, and it fails on:
      - an `if:` containing `||`;
      - a workflow-level `env:` secret;
      - `secrets: inherit`;
      - `!= 'pull_request'` used under `pull_request_target`.
      Each shape is pinned by a test case.
    - ⚠️ **homesignal-ingest runs 14 PR-time database gates with `SUPABASE_WRITE_KEY` by design** (measured
      2026-09-26). This test does not cover them. The fix for both repos is the same boundary: a protected
      environment, or a read-only key for read-only gates.
      - ✅ **Ingest half done 2026-10-19/20:** ingest's PR checks now read production through its `ci-read`
        gateway with a short-lived GitHub OIDC token, and no ingest workflow that runs branch code
        references a secret (homesignal-ingest #723, #727, #731; its `tests/test_workflow_secret_exposure.py`).
    - Three exposures from other sessions were named in its `KNOWN_EXPOSED`, each with a reason:
      `dc-geocode-probe`, `dc-step3c-probe`, `dc-step3c-reconcile` (a PR gate by design). The list can
      only shrink.
      - ✅ **Shrunk to zero 2026-10-22.** `dc-geocode-probe` and `dc-step3c-probe` are dispatch-only.
        `dc-step3c-reconcile` runs its offline core on PRs; its live job (account-wide
        `SUPABASE_ACCESS_TOKEN`) is guarded `if: github.event_name != 'pull_request'` and runs when the same
        paths reach `main` and on dispatch, so a breaking change shows red minutes after merge instead of
        before it. A live pre-merge gate needs a read-only production path, which the site does not have.
      - ⚠️ **Still open:** all of these workflows can be dispatched from any branch with the secrets. Only
        the protected `production` environment closes that (founder step 9; draft #1333 is the earlier
        version of the workflow half).
        - ✅ **Closed for these three, and for `dc-atlas-dryrun`, by PR #2244.** Their jobs run in the
          environment `production` (main only, no reviewers by design; see §5's production-keys bullet), so a
          branch dispatch gets no runner, and that withholds the repository `SUPABASE_DB_URL` they read too.
          **Still open:** jobs that read ONLY the repository `SUPABASE_DB_URL` (e.g. `dc-atlas-phase-a-proof`;
          the full list is `DEFERRED_DB_URL_JOBS` in `test/lib/production-boundary.mjs`), until
          `PROD_SUPABASE_DB_URL` exists.
  - ⏳ **It is a DATED receipt:** it refuses to run once production resolves anything after the 15:25/15:35
    runs it replays. Re-deriving it later needs a new boundary, not a re-run.
  - 🔑 **Phase A also changed ACQUISITION, and that path had to be bounded separately.**
    `dc_address_geocode` is keyed by address text alone. Any ADMITTED observation stating the same line
    consumes a derivation, whichever source queued it. The 789 lines Phase A's Atlas queue derived before T
    would not have existed pre-#1335, so giving both replicas the same geocode table made this path read
    zero by construction.
    - Measured: 0 admitted consumers of a post-snapshot derivation. Controls: 58 admitted consumers, all on
      the 56 pre-snapshot derivations; 803 unadmitted consumers of the new ones.
    - The proof asserts that on both replicas, and step 6b replays OLD in the true pre-#1335 world, without
      those geocodes. It must equal the replay.
    - 📌 **It is latent for the future.** An Epoch record whose address equals an already-derived Atlas line
      would use that derivation. Admitting-by-text is the design, not a leak, but it means acquisition for
      a non-admitted source is not decision-inert in general.
  - ⚠️ **THREE INSTRUMENT DEFECTS, each of which made a zero look cleaner than it was:**
    1. **The production URL goes through a pooler that DROPS startup options.** `PGOPTIONS`
       (`default_transaction_read_only=on`, `statement_timeout=15min`) never reached the server. A fresh
       session reads `statement_timeout = 2min` and `default_transaction_read_only = off`. Read-only must be
       enforced **inside the transaction**: `BEGIN … READ ONLY`, asserted in-session, then rolled back.
       Earlier runs were read-only only because every query was a fixed SELECT of read functions.
    2. **Production sets `extra_float_digits = 0` in its configuration file**, so any text dump of a
       float8 is rounded to 15 significant digits. The replicas were built from rounded coordinates, and
       lat/lng compared as text were blind below the 15th digit on both sides. Only exact EWKB exposed it,
       on 18 geocoded points. **Every dump that will be compared or reloaded sets `extra_float_digits = 3`.**
       The first explanation, two PostGIS versions, was wrong: both sides are 3.3.7.
    3. **psql CSV writes NULL and `''` identically to Python's `csv.reader`.** Every dump now uses
       `null '\N'`.
- ⚠️ **WHY A REPLAY AND NOT A DIFF: the data moves under a deployment.** On 2026-09-25 the Compute Atlas
  acquisition (cron `40 9`) ran at **14:44Z** and the Epoch acquisition (cron `10 10`) at **15:10Z**.
  Both are observed times for that one day; no general lateness pattern is claimed. "Nothing acquires
  before tomorrow" was said in this session and was wrong. **Read `dc_acquisition_run` before assuming a
  quiet window.**
- 🔴 **PRE-EXISTING, NAMED, NOT FIXED: Map 1 lost its canonical layer between the Atlas acquisition and
  the next identity run.** Observed on 2026-09-25 after the 14:44Z Atlas acquisition and before the
  15:25Z identity run. It has not been measured on other days, so do not generalise it.
  - The acquisition left every Atlas current observation unlinked (measured 2,216 / 2,216).
  - Measured 14:52Z: 969 → 1 canonical rows; 1,814 → 1,084 rows; 758 → 365 ZIP pages.
  - It restored after the 15:25Z/15:35Z resolvers. It is independent of Phase A: the live Map 1
    dependency closure, traced recursively on 2026-09-25, contains no Phase A object. It is an ordering
    defect between acquisition and resolution, and needs its own fix.
- 📌 **FOLLOW-UP, NOT DONE HERE: production-write workflow authorization / human-review gate.**
  `dc-atlas-phase-a-apply.yml` (#1339) writes DDL to production when dispatched from `main` with the
  typed string `APPLY-PHASE-A-ccd637e`. There is no protected `environment:` and no required human
  reviewer; its own preflight (artifact sha256 pin, drift guard, window) is the only other gate. The
  proof work neither reuses nor modifies it.
- ⛔ **Admission still needs a POST-Phase-A national dry run.** `dc-atlas-dryrun.yml` refuses by design
  now that production carries Phase A. The hardened proof script is its natural base: add the Phase D
  switch on the NEW replica. The earlier "25 removed / 1 added" is stale; today's data has 2,216 Atlas
  records.

## 7.14 THE OPENSTREETMAP LAYER IS CHECKED WITH THE SHARED RULES AND NEVER MERGED ⚖️ FOUNDER RULING (2026-09-26 — C3a BUILT, NOT YET APPLIED)

**OpenStreetMap is an approved, active data-centre source and stays a SEPARATE layer** (founder,
2026-09-26: "sepaarate"). Its records stay in `national_dc_records` (ODbL) and are **never merged into
the canonical CC BY tables**, because that merge would build one database from both licences
(`docs/dc-osm-current-state-2026-09-26.md` §2). The Map 1 change that follows is gated by **automated
checks only**. There is no manual list review (founder: "no manual human review", "automated checks").

**C3a gives each OSM pin the same address check every source gets. It reuses shared code and adds no OSM
decision logic of its own:**

| piece | object | owner |
|---|---|---|
| extraction | `dc_publisher_stated_address` OSM branch (the record's own `addr:*` tags; `addr:country` ≠ US → `NOT_US`) | Step 3D |
| policy, geocoder, cache, verdict | `dc_geocode_input` → `dc_address_geocode` → `dc_derived_point_verdict` (unchanged) | Step 3D |
| acquisition | `dc_osm_derived_point` (new view) | Step 3D |
| queue | `dc_geocode_queue` now also lists map-eligible OSM addresses: one writer, one cache | Step 3D |
| judgement | `dc_osm_address_check` (new view): `dc_site_claims_conflict`, pin = `PUBLISHER_SITE`, geocode = `DERIVED_ADDRESS` | Step 3B |

- **Outcomes:** `CORROBORATED`, `SOURCES_DISAGREE` or `UNCHECKED_*`. An OSM pin is **never moved**.
  `approximate_project_area` is not a site claim (`UNCHECKED_NO_SITE_CLAIM`).
- ⛔ **OSM is NOT admitted, and the Map 1 reader does not read either view.** Nothing on Map 1 moves at
  C3a. Using the check on Map 1 is C3c: a replica dry run, then an automated gate.
- 🔑 **The judgement lives in Step 3B because the conflict rule does.** The first draft put it in Step 3D.
  Step 3D loads before Step 3B, so that draft failed to apply (`function dc_site_claims_conflict … does
  not exist`). The acquisition view (Step 3D) is the only OSM view the queue reads.
- **Tested, both halves:**
  - `test/dc_osm_layer_pg`: 15 checks, 9 of 9 prohibited mutations killed, including admitting OSM, a
    private distance threshold, a moved pin, and a queue that drops or over-takes OSM. Positive control:
    8 OSM rows on the page, and Map 1 byte-identical after every OSM derivation loads.
  - `test/dc-osm-layer-structure.test.mjs`: 14 checks.
  - The Atlas, Epoch, geography, publication and membership suites all still pass.
- **Apply:** `dc-osm-layer-apply.yml`, dispatch from main with `APPLY-OSM-LAYER-C3A`
  (`ROLLBACK-OSM-LAYER-C3A` reverses it). It uses the same discipline as the Atlas admission.
  - The drift guard pins 8 functions to main@800b9a3. Their md5(prosrc) was read on production
    2026-09-26 and reproduced from that commit's DDL, and all 8 matched. The queue viewdef was also
    read on production.
  - Only `dc_publisher_stated_address` changes: md5 `83675b5b…` → `7605c217…`.
  - Round trip proven offline: apply equals the DDL of record; rollback restores main byte for byte;
    a second apply and a second rollback are both refused.
- 📌 **Measured before C3a (read-only):** of 1,384 map-eligible OSM records, **724** GEOCODABLE, 575
  BLANK, 84 NO_LOCALITY (mostly Canadian), 1 NO_HOUSE_NUMBER. C3b measures the verdicts once the daily
  10:45 UTC writer has geocoded them.
- ✅ **C3a APPLIED 2026-09-26 21:53 UTC (run 36274352481); C3b MEASURED 22:26 UTC**
  (`docs/dc-osm-address-check-receipt-2026-09-26.md`). All 1,384 map-eligible records were checked:
  527 CORROBORATED, 2 SOURCES_DISAGREE, 195 no match, 660 with no checkable address. Of the 846 OSM
  markers on Map 1: 303 corroborated, **1 disagrees (QTS NAL 2 DC2, ZIP 43054, 2.2 km)**, 127 no
  match, 415 uncheckable.
  - ⚠️ **"On Map 1" means ON A REGISTRY ZIP PAGE.** `map1_dc_zip_members(zip)` answers for any ZCTA,
    but only the 12,722 `canonical_zip_registry` ZIPs have a page. Rice Data Center (77025) is returned
    by the per-ZIP read and appears on no page. I first recorded it as the Map 1 disagreement; the
    receipt carries the correction.

### C3c: the Map 1 change, decided by an automated gate (BUILT; production apply awaits the founder's go)

- **DDL of record:** the switch admits `('openstreetmap', 'telecom_data_center')`. The Map 1 reader's
  OSM CTE left-joins `dc_osm_address_check`: an ADMITTED `SOURCES_DISAGREE` pin is withheld (the
  canonical counterpart of a site conflict is GEOGRAPHY_UNRESOLVED), and an ADMITTED `CORROBORATED`
  pin carries the same `CORROBORATED_BY_DERIVED_ADDRESS` flag a canonical point carries. Every other
  outcome publishes unchanged. The pin is always the OSM record's own; the geocode never moves it.
- **THE GATE is `scripts/dc-osm-map1-gate.sh` + `docs/dc-osm-map1-gate.sql`** (founder: "no manual human
  review", "automated checks").
  - It copies production into a replica, read-only.
  - It rolls the replica back to production's exact pre-C3c definitions with the rollback artifact,
    whose post-condition proves the fingerprints.
  - It proves the replica's Map 1 equals production's row for row, then applies the byte-identical
    production artifact to the replica.
  - Then 11 checks: after == a prediction written independently of the reader; no row added; no pin
    moved; every removal an admitted OSM disagreement; every flag an admitted corroboration; canonical
    rows byte-identical; every other column unchanged; withheld ≤ disagreements; rows reconcile.
  - The resolvers must also write nothing after the switch, since OSM reaches no canonical decision.
- **The apply job `needs: [offline, gate]` in the same run** (`dc-osm-map1-apply.yml`, confirm
  `APPLY-OSM-MAP1-C3C`), so production changes only right after the gate passes on that moment's data.
  A dispatch with any other confirm string runs the rehearsal alone.
- **The negative control is a CONSISTENTLY wrong artifact.** The offline proof tampers with the reader
  and also rewrites the artifact's own post-condition fingerprint to match. The artifact's self-check
  then passes, and only the gate's independent prediction can refuse it: G03 "8 predicted / 3 after",
  G06 "6 removed". A plain tamper is caught one layer earlier, by the artifact's post-condition, which
  proves nothing about the gate. That is how the first draft of this control "passed".
- **Applied tools are FROZEN** (`build_admission.py`, `dc_osm_layer_pg/build_apply.py`, and Phase A's
  `build_apply.py`): `--check` verifies the applied sha256, and their offline proofs run pinned to the
  commit they were applied from (c198216, e647a09). Both of their rollbacks now fail closed against
  production, because their drift guards see the C3c switch. That is intended: roll back C3c first.
- 🔑 **THE FIRST READER WAS 50× SLOWER ON A JIT-ENABLED SERVER — caught by CI timing out, not by a
  check.** The OSM check view's plpgsql functions carry Postgres's default 1,000-row estimate, which
  pushed the reader's estimated cost to ~43 M, past `jit_above_cost`. Each ZIP read then spent ~2 s
  compiling. The Epoch suite went 9.4 s → **485.7 s**, and CI cancelled `membership` and
  `atlas-validation` at their 15-minute budgets. Production was unaffected because it runs `jit=off`
  in its configuration file, which is exactly why nothing would have shown it before merge. Fixed in
  the reader itself: `set jit to 'off'` on the function, plus a per-pin `left join lateral` lookup.
  After the fix: 12 ZIPs in 38 ms (pre-C3c reader 33 ms), Epoch suite 9.2 s. Structure pin M1 now
  requires both. **When a reader joins a view built on plpgsql SRFs, check the estimated cost, not
  only the result.**
- ⚠️ **Test-harness hazard found and fixed:** the Map 1 publication fixture stands in a TABLE for
  `dc_osm_address_check`. The CI `membership` job runs the suites in one database, so the next suite's
  `create view` failed with "is not a view". `test/map1_dc_publication_pg/run.sh` now drops the
  stand-in on exit.

## 7.15 A GEOCODE ON THE OTHER SIDE OF THE ROAD IS NOT A MATCH — C7 (2026-09-27 — APPLIED 15:57 UTC, VERIFIED)

**The ONE derived-point verdict (`dc_derived_point_verdict`) also rejects a match whose leading street
direction contradicts the query's, and a query or match with no house number.** It checked house number
and state only, so `5500 W County Rd 200 S` matched as `5500 E ...` (17.9 km) was ACCEPTED and withheld a
real pin, and `31st Avenue East` was read as house number 31. Full receipt:
`docs/dc-verdict-c7-receipt-2026-09-27.md`.
- **Measured over every geocode, not a sample:** 7 of 1,015 accepted flip — 6 direction contradictions
  (control: 225 of 251 direction-bearing queries agree) and 1 missing house number. Effect: 3 withheld Atlas
  pins restored (Merom IN, Volo IL, Superior WI); 5 false corroborations withdrawn (4 Atlas, 1 OSM).
- ⚠️ **A direction on ONE side only is never a rejection** — the provider often adds one the publisher
  omitted (`3043 Black Horse Pike` -> `S BLACK HORSE PIKE`). Pinned (R4) and mutation-checked.
- ⚠️ **The verdict reaches canonical placements only through `dc_resolve_geography`.** The gate therefore
  runs both resolvers on the replica BEFORE the change as a baseline, so production's own not-yet-resolved
  drift is never attributed to C7, then after it, then again (steady state).
- 📌 **Recorded, not changed: state-only queries** (`6000 TX-18, TX` → Monahans, 69 km). The policy accepts
  a state as locality by design and nothing shows those three single-candidate matches are wrong.
- Ships through `dc-verdict-apply.yml` (confirm `APPLY-VERDICT-C7`; needs offline + gate in the same run;
  rollback `ROLLBACK-VERDICT-C7`). Artifacts generated by `test/dc_verdict_pg/build_verdict.py`.
- ✅ **APPLIED 2026-09-27 15:57 UTC (run `36330904342`) and verified after the 16:35 resolver:** Map 1
  1,816 → **1,817** exactly as gated (Volo Data Center restored on 60073; 3 corroborations withdrawn);
  `SOURCES_DISAGREE` 49 → 46; live verdict md5 `09bbb34f…`.
- 🚨 **THE MARKER-LOSS WINDOW IS REAL AND WAS SEEN LIVE (step 13).** A Compute Atlas acquisition at 14:49:52
  replaced all 2,242 current observations with new, UNLINKED ones; until `dc-resolve-canonical` ran at
  15:25 production Map 1 showed **1 canonical marker instead of 971** (≈35½ min; up to ~60 min worst case,
  since that resolver is hourly at :25). The first C7 dispatch's parity check caught it mid-copy and
  refused — **a parity failure during a gate may be this window, not a bad replica; re-read production
  before diagnosing the gate.**

## 7.10 A PUBLISHER'S TOWN CENTROID IS NOT A FACILITY, AND GEOGRAPHY WAITS FOR IDENTITY (2026-09-24)

Two defects in the canonical DC geography layer (`docs/dc-step3b-canonical-geography.sql`,
rule_version 2). Both are fixed where they arose, upstream of `map1_dc_zip_members`.

**1. THE DAILY ATLAS BLACKOUT.** `dc_resolve_geography` reads coordinates only through
observations identity has already linked. Atlas's scheduled run landed at **14:26:42Z** on
2026-09-24, one minute after the hourly identity job at :25. At 14:35Z geography therefore saw
a current run linked to nothing, rewrote **all 2,870 live entities** as
`GEOGRAPHY_UNRESOLVED / NO_COORDINATES`, and Map 1 served **zero** canonical data centres until
identity ran again. 2026-09-23's run completed at 14:26:04Z, so the same hour-long outage is
inferred for that day too; the table keeps no history. Fix: the resolver **refuses**
(`REFUSED_IDENTITY_PENDING`, nothing written) while any current observation is unlinked, and the
last decided geography stands. Unlinked evidence is not evidence of absence.

**2. TOWN CENTROIDS PUBLISHED AS FACILITIES.** Atlas's `notes` say how each pin was derived.
For **262** data-centre records they say it is a city, town, county, community or area location,
e.g. "Coordinates are Ellendale city centroid", "the Pineville (county seat) centroid" or
"approximate to Oklahoma City". Many of these also carry `location.precision = 'exact'`. Such a
point decides which ZIP the town centre is in: a centroid shortcut arriving through source data.
Fix: a canonical `dc_location_basis(source, distribution, payload)`, keyed per source like
`dc_classify_observation`, classifies the pin as follows:
- `NON_SITE_AREA`: the resolver withholds it as `GEOGRAPHY_UNRESOLVED / PUBLISHER_AREA_POINT`.
  The publisher's own sentence rides in `provenance.location_basis_evidence`.
- `NON_SITE_ROAD`: flagged `PUBLISHER_ROAD_REFERENCE`, **not demoted**. It is not yet determined
  whether a pin bordering the site may place it.
- `UNSTATED`: no change.

The facility is **never deleted**; only its geography fails closed.

- ⚖️ **Precision over recall, on purpose.** A miss leaves today's behaviour; a false hit
  would remove a real site. Address geocodes, parcel and building points, industrial/technology
  **parks and centers**, and plain "approximate" are all UNSTATED. Historical sentences
  ("replace the earlier city-level geocode", "corrected ... from a city-centroid placeholder")
  and direction phrases ("parcel south of Eloy city center") never demote.
- 🔑 **Every one of the 1,183 real Atlas location sentences was adjudicated by hand** and is the
  fixture `test/dc_geography_pg/location_basis_corpus.csv`. The SQL agrees on all 1,183. In
  production, over all 2,187 current records, the six (type × basis) sets fingerprint-match the
  adjudicated prototype exactly (data_center area `548d71ab…`, road `ccc63fc8…`).
- ⛔ **The resolver never reads publisher text**; it reads the basis. A second source gets its
  own branch in `dc_location_basis`, not a regex in the resolver (offline pin 7c).
- **Edge ambiguity fails closed in `map1_dc_zip_members`.** A point touching more than one ZCTA
  (boundary-inclusive membership) publishes on neither page, never on the nearest. It measured 0
  of 3,497 candidate points when written.

Gates: `test/dc_geography_pg` (14 checks + 12 prohibited mutations) and S14 plus the
`edge_blind` mutation in `test/map1_dc_publication_pg`, both in `zip-membership-suite.yml`;
offline pins 7a–7f in `test/dc-canonical-geography.test.mjs`.

✅ **APPLIED TO PRODUCTION 2026-09-24 ~15:30Z (#1322 → `28c0fbe`).** All five function bodies
were fingerprinted against the merged files: `md5(prosrc)` equals the md5 of each
`as $fn$ … $fn$` body, byte for byte. The v1 resolver was run first, so the "before" state is
the healed v1 state and not the identity-pending outage. Both sides were read through
`map1_dc_zip_members` over all 12,722 registry ZIPs and pinned in
`public.dc_map1_before_20260924` and `public.dc_map1_after_20260924` (RLS on, no grants).
- **Resolver:** 3,530 entities · RESOLVED 2,134 → **1,789** · `PUBLISHER_AREA_POINT` **345**
  demoted. That is all types, including NON_DC; 262 is the data-centre subset. Flags: area
  **355** (the other 10 were already unresolved as rounded or multi-site), road **93**. Both
  exactly match the adjudicated prototype. The scheduled 15:35 run then rewrote nothing
  (idempotent).
- **Map 1 canonical markers:** 1,077 on 675 ZIPs → **970 on 613 ZIPs**, so **107 facilities
  withheld** from 98 ZIPs. **0 added, 0 moved.** All 107 are `PUBLISHER_AREA_POINT`, and **44**
  of them were labelled `exact`. OSM compatibility is unchanged at **845 / 290**. Pages carrying
  any data-centre marker went 816 → **759**; **57 lost their only marker**; **0 gained one**.
- **Invariants, on all 970 markers:** 0 not CONFIRMED_DC · 0 not RESOLVED POINT · 0 ineligible
  lifecycle · 0 without an http(s) evidence URL · 0 in ≠ 1 ZCTA · 0 on more than one page ·
  0 with non-Atlas authority (Epoch publication still 0) · 0 area-flagged. **46 road-flagged
  markers remain published**, deliberately (NOT_YET_DETERMINED). All 107 withheld entities
  still exist in `dc_canonical_entity`. `national_dc_for_zip` and `national_dc_zip_members`
  are still revoked from anon and authenticated.
- **Change receipts:** `docs/receipts/dc-atlas-area-point-withheld-2026-09-24.csv`, one row per
  withheld facility, carrying its ZIP, publisher id, name, operator, coordinates, precision,
  rule, the publisher's own sentence and evidence URL. It mirrors
  `public.dc_atlas_location_receipts_20260924`, fingerprint
  `md5(string_agg(publisher_record_id, ',' order by … collate "C"))` =
  `7c6ac04acc5358d1773586bbeed6d0d1` on both sides. All 107 sentences were re-read after apply:
  every one states that the pin is a place, not the facility. One is a **county** centroid
  (DC BLOX Camp Hall → Berkeley County).
- ⏳ **The identity guard is proven offline and in CI, NOT yet live.** Its first live test is
  the next Atlas landing after :25, roughly 14:26Z daily. The 14:35Z geography run should
  report `REFUSED_IDENTITY_PENDING` and Map 1 should keep **970**. Check that before quoting
  the guard as working in production.

---

## 7.09 MAP 1 READS ONE DATA-CENTRE CONTRACT — `public.map1_dc_zip_members` (2026-09-22)

**Every data-centre marker on every one of the 12,722 ZIP pages comes from ONE server read,
`public.map1_dc_zip_members(p_zip)`** (DDL of record `docs/map1-dc-publication.sql`, called
through `HS.MAP1_DC_RPC` by `homesignalmap.html` and `lib/data.js`). The page never asks which
source a record came from and never unions sources. It turns the server's `map_status` into a
lifecycle key only through the shared vocabulary (`HS.canonicalLifecycle`, in `HS.map1DcSite`).

- **Canonical rows**: `CONFIRMED_DC` canonical entities (Step 3A) with `RESOLVED` `POINT`
  geography (Step 3B), a lifecycle inside the ONE map (`operational`→Operating,
  `under_construction`/`permitted`→Approved, `proposed`→Proposed; anything else does not
  publish) and a real record URL. `DC_CANDIDATE` is withheld — Step 3A only calls a record a
  candidate when the publisher calls it rumored or its own fields disagree.
- **Membership** is `geo.zip_point_membership_in` against the ZCTA polygon (§7.08). A ZIP with
  no boundary returns nothing — never a centroid, radius, nearest ZIP or neighbour.
- **`legacy_osm_compat` rows are TRANSITIONAL.** `national_dc_records` (1,824 OSM rows, a
  one-time load, no recurring acquisition) is served behind the same function so no marker
  disappears. **Retirement condition:** OSM onboarded as a `dc_source` with a recurring
  acquisition; then the CTE is deleted. A compatibility row is dropped only when ONE published
  canonical entity sits at IDENTICAL coordinates (≤ 1 m, one-to-one). Anything looser is not a
  match — "Vantage WA12"/"WA13" are 166 m apart, same operator, two buildings.
  - ⚖️ **WIDENED BY FOUNDER RULING 2026-10-23 ("b"): one marker per building, by NAME, within 150 m.** An OSM
    pin is also hidden when exactly one canonical pin drawn on the SAME ZIP page lies within 150 m and names
    the same site: `public.dc_names_same_site` (same brand by the first word of the name or operator, AND the
    same name without bracketed text OR a shared site code such as IAD55, SV9, CH4). One-to-one, and applied
    after membership, so a twin on another page never hides a pin. Distance alone never decides: WA12/WA13,
    Equinix SV1/SV5, NTT CH1/CH2 stay separate (different codes). Measured read-only 2026-10-23: 46
    name-matched pairs within 150 m, 44 one-to-one, all the same building (2–147 m apart); Stack POR03 (two
    canonical twins) keeps both. Ships through `dc-osm-dedupe-apply.yml` (offline proof + a gate on a replica
    of today's production + typed confirm `APPLY-OSM-DEDUPE`; rollback `ROLLBACK-OSM-DEDUPE`). The C3c and C7
    tools are frozen and their offline proofs pinned to `4e91e9d2`, the last commit with the reader they shipped.
- **Retired:** `national_dc_for_zip` (the 5-mile centroid radius) and `national_dc_zip_members`
  are service-role only; no resident role may execute either.
- **Measured 2026-09-22 over all 12,722 pages**, against the reader it replaced: pages with any
  data centre **365 → 799**; rows 1,083 → 1,896 (1,048 canonical + 848 compatibility); the 235
  compatibility rows that left were ALL explained by an identical-coordinate canonical entity on
  the same page (0 unexplained, 0 pages lost every marker); 0 non-member rows, 0 duplicate
  markers, 0 truncated reads; 706 pages have no ZCTA boundary and return nothing.
- **Gates:** `test/map1_dc_publication_pg` (disposable PostGIS, 13 checks, 10 prohibited
  mutations — centroid radius, non-confirmed, unresolved, OSM drop, loose dedupe, no dedupe,
  Atlas-only, cancelled, status collapse, superseded) in `zip-membership-suite.yml`, and
  `test/map1-dc-publication.test.mjs` (no second reader, no `atlas_for_zip`/`epoch_for_zip`,
  no private table named by resident code, no place/project special case).
- 🛑 **UNTIL 2026-09-27 THE PAGE DREW EVERY ONE OF THESE ROWS AS "Other project · lifecycle
  unknown", WITH NO NAME.** The server was right; the page mapping was not. `HS.map1DcSite`
  (`lib/data.js`) put the Type in `type`, the lifecycle in `status` and the name in `name`, but
  Map 1 classifies every site through `HS.resolveTrackerMarker` → `trackerSiteItem`, which reads
  the Type from `use_type`, the name from `label`, and the lifecycle from `bucket` (then `type`,
  as a lifecycle word) — the shape `zipAuthSiteFromMarker` and `n5-radius.js` already build.
  Measured on production 2026-09-27 over all 12,722 registry ZIPs: **1,816 of 1,816 rows on 757
  ZIP pages** (control: 0 non-member, 0 truncated; map_status Operating 1,481 · Approved 183 ·
  Proposed 152; `project_type` = `datacenter` on all). The Data center chip hid none of them and
  the Other project chip hid all of them.
  - **Fixed as a mapping only:** `use_type` = `project_type`, `label` = `project_name`,
    `bucket` = `type` = `HS.canonicalLifecycle(map_status)`. No SQL, identity, dedupe, geography
    or OSM change; `name` and `status` are kept. After, computed by running the shipped code over
    those production rows: 1,816 of 1,816 Data center in their own lifecycle, 0 Other project,
    0 Lifecycle unknown. Live on the 28-row sample, the probe below read 28 of 28.
  - 🔑 **WHY NO TEST SAW IT: the one positive control (`facility-lifecycle-unknown` 8q) called
    `HS.resolveMarker(site)` directly**, which does read `type` and `status`. The page never
    takes that path. Test the path the page takes; `test/map1-dc-site-shape.test.mjs` (28 real
    rows, fingerprinted against production) and `test/map1-dc-type-lifecycle.browser.test.mjs`
    now do, and both fail on the old mapping.
  - `scripts/probe-map1-dc-type-lifecycle.mjs` (`verify-map1-dc-type-lifecycle.yml`) checks the
    real page against the live RPC for the deterministic sample (01040, 01852, 07033, 20187,
    23150); dispatch it with `site_base=https://jodytracks.com` to check what is live.
    ⚠️ **It goes red between a Compute Atlas acquisition and the next identity (:25) and geography
    (:35) runs**, because the canonical layer is empty then (the §7.13 ordering defect). Seen live on
    2026-09-27: acquisition at 14:49:52Z left 2,242 Atlas observations unlinked, and 01040 / 07033
    returned 0 rows. That is production, not the page. Re-run it after the next :35.
  - `docs/map1-dc-publication.sql`'s header said *"every data-centre pin reaches that stage
    today; the page reads no lifecycle from this column"*. True when written, false now; the
    comment is annotated. The edit is inert: every builder that reads the file still passes
    `--check` (positive control: `build_map1.py --check` fails when the function body changes).
- 🛑 **FOUR MORE DEFECTS THE FIX EXPOSED, FIXED THE SAME DAY (2026-09-27, founder: "fix
  defects").** Each was read off the rendered page in the browser harness, and each fix is
  pinned by a test that was shown to fail when the fix is removed (12 mutations, all caught on
  exit code).
  - **"Application on file" on a source's own listing.** The 152 proposed pins read
    *"Application on file · Current decision status not verified."* while the page footer says
    *"These are the sources' own records, not local permit filings"*. `HS.currentStatusLine`
    takes `{ filing: false }` for a record `HS.isSourceOwnRecord` recognises (`record_kind`
    `national_project`, set only by `HS.map1DcSite`) and returns the approved sentence minus
    that claim: *"Current decision status not verified."* It is page-only, because the engine
    never sees such a record, and it is pinned in the parity test's page-extras section.
  - **Blank source line.** The popup and list rows read the source from `src` or
    `jurisdiction`; national rows carry `source_name`, so the line was empty ("Development ·
    · Official record ▸"). `srcLabel` now falls back to `source_name`, and a record with no
    source at all no longer leaves a stray dot.
  - **Lists cut at 12 with nothing said.** Every Map 1 list shows at most 12 rows (23150: 13
    operating data centres, 12 listed). A longer list now ends with *"Showing 12 of N. The
    other M are on the map."* Ordering and the cap are unchanged.
  - **The "New projects proposed" tile counted the wrong records.** Both loaders dropped the
    cached report's `development`/`proposed`/`comment_open` counters (they describe the
    report's radius set, which Map 1 no longer draws) but not `proposed_active`, added later.
    12,603 of 12,722 cached reports carry it, so on almost every ZIP page the tile showed the
    report's radius count, and never counted a proposed data-centre pin. Both loaders now drop
    it, and the tile counts the Proposed set the page draws through `HS.isActiveUndecided`.
  - **Screenshots taken before the fix.** The capture key describes the record and the
    map-state policy, never how Map 1 draws neighbouring records, so a fix to Map 1 leaves old
    pictures bound. The capture job gained `--recapture` (workflow input `recapture`), which
    re-shoots NAMED drafts even when bound; it is refused without `--ids`, and `--ids` alone
    still never re-shoots a bound draft. Measured 2026-09-27: every MAPS image predates the
    fix; six DRAFTS have a frame that can contain a data-centre pin (listed in the PR that added
    `--recapture`). The one approved post (97702) has none in frame
    (the nearest pin is ~0.054° of longitude off-centre at zoom 15) and is not touched; four
    published posts are already on Bluesky.
    - ✅ **The six were re-shot 2026-09-27** (run `36339216006`, from `main` at `bd7a7af`, after
      the live `homesignalmap.html` was checked byte-identical to the repo). All six are
      `REAL_MAP_VISUAL`, captured 18:04:22–18:04:39Z, still drafts, and pass both approval
      checks (`hs_maps_map_gate_violations` and `hs_maps_dc_capture_policy_violations` return
      `[]`). Five keep their capture key and storage path; the file was overwritten in place.
      **97702's draft moved from a ZIP map to a pinned map of its own project**
      (`dca8c3bd…`), because the capture ladder prefers a project map and that project is now
      drawn on Map 1. Its old file `maps/97702/zip-1iivwwic4mzo.png` is now referenced by 0 of
      58 MAPS rows; removing it is the ingest repo's dispatch-only
      `cleanup-social-images.yml`, not done here.
  - 📌 **Observed, not changed:** a proposed national pin's popup still says
    *"Proposed / hearing"*, the stage word every Proposed record uses, though no hearing is
    known for these records; and the list tag reads "Development" for any record without a
    `layer`. Both are page-wide wording, not specific to data centres.

---

## 7.08 ZIP MEMBERSHIP IS GEOGRAPHY, NOT PROXIMITY — ONE AUTHORITY, EVERY PLANE (2026-09-22)

**A ZIP-mode record belongs to the ZIP iff `ST_Intersects(point, authoritative ZCTA boundary)`,
boundary-inclusive. The point predicate has ONE owner:** `geo.zip_point_membership_in(boundary,
lat, lng)` + `geo.zip_membership_boundary(zip)` (`docs/zip-membership-canonical.sql`). Verdicts
`member | outside | not_measured | no_coordinates`; it takes no Type and no source.

**Every ZIP-mode site is assembled by `HS.zipModeSites(report, authPayload, nationalSites)`**
(`lib/zip-authoritative.js`), which reads server evidence only — never a coordinate, distance,
Type or source field. A new plane is added there, with evidence, or it does not reach the map.

Measured on production 2026-09-22, every canonical ZIP, no sampling:

| plane | before | now |
|---|---|---|
| authoritative development (N5 markers) | 1,004,080 markers, **0 outside** | unchanged |
| national data-centre plane | `national_dc_for_zip(zip, 5)` — a **5-mile centroid radius**: 8,369 placements, **7,355 outside** on 1,918 pages, **69 inside-but->5 mi never served** | `public.national_dc_zip_members(zip)` (polygon extent + canonical verdict per row): **1,083 served, 1,083 inside (independent `ST_Covers`), 0 outside, 0 missed** — live in the DB; the page switches on merge |
| facility plane (EPA FRS points in `development_reports.sites`) | **103,724 of 216,221 outside their ZIP**, every one a Type pin (§7.1: 0 untyped) | `public.zip_mode_report_sites(zip)` — a READ that stamps each facility with the canonical verdict and serves members only: **93,603 served, 93,603 inside (independent `ST_Covers`), 0 outside, 0 unverdicted**, 63,723 outside candidates excluded, all 12,722 ZIPs — live in the DB; the page switches on merge |

- ⛔ **THE FACILITY-PLANE FIX WAS APPLIED AND REVERTED THE SAME DAY, AND IT RESTARTED
  PRODUCTION.** It replaced the Fix 28 trigger with a plane-wide one that stamped every facility
  with its verdict and removed outside ones for every Type — rebuilding the whole `sites` array on
  EVERY write, where Fix 28 rebuilds only when a correction is needed (rows reach 19.6 MB). Its
  backfill coincided with **three production Postgres restarts** (22:27:21Z; 22:34:30Z "not
  properly shut down; automatic recovery"; 22:36:36Z) and **none in the 24 h before**: first four
  concurrent ~50 MB `update … set sites = sites` batches through the MCP connector, then ONE
  sequential ≤ 3 MB/min cron job. The Fix 28 bodies were restored verbatim (md5 `b4697ba0…` /
  `22479bc5…`, equal to Fix 28's parity record); the backfill objects were dropped. **Every batch
  was atomic.** Rows it had rewritten keep outside facilities removed and a `zip_membership`
  stamp until the rolling refresh rewrites them; nothing reads the stamp.
  - **Never run bulk rewrites of `development_reports`**, concurrently or not, without a measured
    memory budget. The next design must keep the write path at Fix 28's cost (count first,
    rebuild only on correction) or move the decision to a READ path — e.g. facility membership
    over `app_projects` facility rows, which are relational and small.
  - ✅ **REDONE ON THE READ PATH, SAME DAY — nothing is written.** `public.zip_mode_report_sites`
    (STABLE, security definer, no DML) reads the cached row, calls `geo.zip_point_membership_in`
    per facility point, and returns member points (stamped), area notices untouched, development
    points withheld (N5 serves them), plus `facility_counts` and a `status`
    (`complete | not_measured | no_report`). **The cached `sites` array is never rewritten, no
    trigger changed, no backfill.** Cost: 200 random ZIPs p50 1.7 / p95 11.6 ms; 20 largest p95
    127 ms. Applied behind the safety gate (postmaster start 22:36:36Z unchanged through apply,
    canary and the national proof; the rolling refresh kept succeeding).
  - **The page never reads raw `sites` in ZIP mode any more** (the REST select drops it), and
    the Facilities tile equals the drawn facility pins; a ZIP with no boundary or a failed read
    shows a dash, not a count. §K in `test/zip-membership-canonical.test.mjs` is INVERTED: an
    unverdicted facility point is not shown.
  - 📌 **Completeness, named not claimed:** the read can only serve facilities the report
    retrieved (around the ZIP centre). A facility inside a very large ZIP but beyond that
    retrieval is not served — an omission, never a wrong placement. The ZIP community page's
    facility section (`app_projects`) is still radius context and is not Map 1.
    ⬆️ **Closed for EPA by §7.08a (2026-11-09):** ZIP-mode retrieval now covers the whole boundary.
- ⚖️ **DEVELOPMENT POINTS IN `development_reports` ARE CANDIDATES, NOT MEMBERS — never drop them
  at the row.** They feed N5 (`n5_expected_input` reads `app_projects`, built from these rows), and
  N5 unions candidates from every report — that is what finds a record inside a large ZIP but
  beyond its own report's retrieval radius.
- 📌 **Fix 28's Data-center predicate (`zip_dc_membership_outside`) still carries its own
  `ST_Intersects`** — a second copy of the membership predicate that goes when the facility plane
  is redone. `app_changes` development items are still built from radius candidates (non-Map-1).
- **Stratos, by boundary:** Compute Atlas places *Stratos AI Data Center Campus* at (41.5,
  −113.5), labelled `exact` — a suspiciously round value. It is a **member of 84313 (Grouse
  Creek)**, 15.3 mi from that ZIP's centroid (a 5-mile rule would have excluded it), and
  **outside 84336 (Snowville)**. Compute Atlas / Epoch live in `dc_*` (acquisition only); nothing
  on Map 1 reads them yet. When they reach Map 1 they go through `national_dc_zip_members`.
- **Gates:** `test/zip-membership-canonical.test.mjs` (offline) and
  `.github/workflows/zip-membership-suite.yml` → `test/zip_membership_pg/run.sh` (25 checks on a
  disposable PostGIS against the shipped SQL, including 7 Type/source facility variants at
  inside-far / outside-near / boundary / far points; centroid-radius, national-bypass,
  Type-scoped and facility-bypass mutations must each FAIL it). The earlier 26-check version, which also covered the
  reverted trigger, passed 26/26 against production inside a rolled-back transaction.

## 7.08a ZIP-MODE EPA RETRIEVAL COVERS THE WHOLE ZIP BOUNDARY (2026-11-09) — BUILT, NOT DEPLOYED

Found by the Phoenix 85083 audit. **Not a regression: the EPA plane never had boundary retrieval.** Since #113 (2026-07-04)
`get-address-report` ZIP mode asked EPA FRS for one 3-mile circle around `development_reports.home_lat/lng` (a pinned ZIP
centre from the state seeds, never an address), cut rows beyond 3 mi, kept the nearest 40, and only at READ time
(`zip_mode_report_sites`, #1312) tested them against the ZIP. The polygon-bbox scope (#1794) was wired into the permit
connectors only and ships OFF (`ZIP_SCOPE_BOUNDS_MODE`); measured 2026-11-09: 200 of 200 recent ZIP responses report every
connector `"scope":"legacy"`.
- **Now:** `sources/epa-frs-zip.ts` covers the ZIP's polygon box with FRS circles (a refused circle splits into four, never
  shrinks in place), every circle must answer or the plane is `ok:false`, rows are de-duplicated by RegistryId, the ZIP
  polygon (`zip_scope_members`, the same boundary-inclusive predicate Map 1 serves) decides inclusion, and EVERY member is
  kept. ⛔ **No count cap.** A 250 cap shipped in the first version of this change; it was a guess, not an EPA, storage or
  display limit, and was removed (founder, 2026-11-09). EPA's own per-ZIP totals for a random 80 of the 2,550 ZIPs stuck
  at the old 40 cap: 37 over 250, max 1,265 (raw totals, before the name filter and the boundary). No boundary ⇒ `ok:false reason no_boundary` (stored layer
  kept, count unknown), never a radius. A ZIP request with no point uses the boundary box centre as its anchor.
  `frs_start_mi` is ignored in ZIP mode. ECHO/CWA enrichment asks around the covering circle (capped at 5 mi).
  Address mode (`facilitySites(lat, lng, radiusMi)`) is unchanged; the FRS row → site literal is one helper, `frsRowToSite`.
- **Scope measured 2026-11-09:** 8,108 of 12,038 ZIPs with a boundary have part of it more than 3 mi from the stored point;
  706 have no boundary. Arizona sample: 2,286 of 4,327 stored facility entries (53%) lie outside their own ZIP.
- **A complete read is marked; nothing else is.** `counts.facilities_coverage = "zip_boundary_v1"` is sent only when
  `epa.ok`, `mode zip_boundary` and `complete` (`facilityCoverage`). The collector stores `counts` as sent on an
  accepted EPA write, so no SQL change was needed. Its absence means "not known to be complete": a radius-era list, a
  failed read, a ZIP with no boundary. Never infer completeness from a count, `= 40`, or `facilities_refreshed_at`.
  ⚠️ On a REFUSED write the collector keeps the stored facilities but takes the new `counts` keys, so a later failed
  read drops the marker (reads as unverified, never as complete). Keeping it there is a collector change.
  → **APPLIED 2026-11-09 21:07Z: `docs/dev-refresh-collect-facility-inventory.sql`** (one helper
  `dev_facility_read_untrusted`, verbatim the old `facilities_unavailable` expression; when true, keep the stored
  facility count AND coverage, hold `facilities_refreshed_at`). Collector md5 `b17263cc…` → `bd775733…`.
- **What the count may claim — `docs/zip-facility-inventory.sql` (APPLIED 2026-11-09, migration `20261109210857`; live
  `zip_mode_report_sites` md5 `751f297c…`, collector `bd775733…`; first collector run after, 21:10Z, succeeded).**
  `public.zip_facility_inventory_state` is the one decision: `complete` (marker, latest refresh ok; 0 = verified
  empty) · `complete_as_of` (marker, latest refresh failed: complete as of `last_success_at`) · `not_complete` (no
  marker: radius-era list or no boundary read has ever completed) · `not_measured` (no boundary / no report).
  `zip_mode_report_sites` (Map 1) gains `facility_inventory`; `zip_facility_inventory(zip)` serves the ZIP page strip.
  `HS.facilityInventory` (lib/templates.js) presents it: only `complete` prints a plain total; `not_complete` prints
  "N+ · not a complete count" or a dash; the empty-page "we checked the EPA registry and found nothing" sentence
  needs a complete zero. An unread inventory is never a total. Reports carry no EPA facilities (development only).
  Applied in that order; PR #2736 merged after (`9e992121`). Until `get-address-report` is deployed, no ZIP carries the
  marker, so every ZIP reads `not_complete` (measured 2026-11-09 on 85083, 84302, 78617; 01004 `not_measured`). Proof: `test/dev_collect_inventory_pg` (engine response → live
  collector → reader; production's code fails exactly the 3 defect cases first), `facility-inventory-suite.yml`.
- **Termination:** a circle answering ≥ 1,000 rows (`FRS_TILE_ROW_CEILING`, the largest answer seen) is split; full at
  the 0.25 mi floor ⇒ `saturated`, refused there ⇒ `process_limit`, more than 64 requests ⇒ `request_limit`, past the
  45 s overlay deadline ⇒ `deadline`. All four are `ok:false` with no rows.
- **Retries always wait** (2 s, then 5 s, or the full Retry-After when longer; a Retry-After that does not fit in the remaining 45 s stops the read as `deadline`), with or without a deadline; each
  attempt counts toward the 64. `frsAt` no longer reads a missing Retry-After header as 0 s (it did, for both modes).
  ⚠️ Address mode's ladder (`frsFacilities`, epa-frs.ts) still caps Retry-After at 10 s (`FRS_RETRY_AFTER_CAP_MS`);
  unchanged here.
- **"No violations" needs EPA's own answer (2026-11-09).** `interpretEcho` stores `env.epa.no_violation`, the
  statutes ECHO lists as "No Violation Identified" for that facility. `HS.fac.noViolationLine` (lib/templates.js) is
  the one rule, used by Map 1 and the ZIP/facility pages: it needs `current_as_of`, a non-empty `no_violation`,
  nothing in violation, no SNC, no non-compliant quarters, and drops CWA when its permit is not tracked. It names the
  laws and the date. A permit status or tracking flag alone, a missing/failed/capped/out-of-range ECHO lookup, or a
  statute ECHO left blank / "Not Applicable" / "Terminated Permit" is UNKNOWN: no sentence. Measured before: a 3%
  sample had 5 facilities showing the old line, 4 with no ECHO compliance match. Stored lists without
  `no_violation` show no clean line until their next refresh. Test: `test/map1-epa-clean-record.test.mjs`.
- **Still radius-based and NOT part of this change:** the permit connectors while `ZIP_SCOPE_BOUNDS_MODE` is off (their own
  runbook, `docs/zip-scope-bounds-runbook.md`, gates enabling it).
- Tests: `test/epa-zip-boundary.test.mjs`, `epa-zip-boundary.handler.test.ts` (real FRS answers saved 2026-11-09,
  `test/fixtures/epa-zip-boundary/`).

## 7.11 THE CANONICAL DEVELOPMENT TYPE LIVES IN `lib/project-type.js` — ONE CLASSIFIER, NO MAP RUNTIME (2026-09-24)

**What kind of development a record is** — Data center / Industrial / Residential / Roads &
infrastructure / Commercial / Civic & public / Other project — is decided in exactly one place:
`lib/project-type.js` (`CATEGORY_REGISTRY`, every precedence rule, `HS.classifyProjectType`).
It was **moved verbatim** out of `lib/map.js`, which now binds it from `HS.projectType` and
**throws on load** if the module is absent.

```
HS.classifyProjectType (lib/project-type.js)
   ├── HS.resolveMarker (lib/map.js) → Map 1 marker + PROJECT TYPE filter → MAPS evidence.visual.type_key
   └── HS.canonicalProjectType (lib/project-type.js) → ZIP page Development & Growth Type badge
```

- **Load order:** `lib/project-type.js` BEFORE `lib/map.js` on every page, test and harness.
  `test/project-type-authority.test.mjs` §6 checks the pages; the throw catches the rest.
- **The ZIP hosts load the Type module and NO map runtime** (`test/zcta-boundary-reader.test.mjs`
  §5a + §5a2). Pure domain logic may go on a public ZIP page; drawing, placement, geography,
  qualification and network code may not.
- **`HS.canonicalProjectType(app_projects row)` → `{ typeKey, label }`** is the entry point for any
  surface that shows a Type without drawing it. Its input projection is Map 1 ZIP mode's
  (`type`, `name`; **not** `type_raw`), and it equals the ZIP-mode chain on the whole committed
  class vocabulary. The label is the REGISTRY label — `resolveMarker().typeLabel` echoes the
  source string ("Civic/Public") and is not a Type vocabulary.
- **Type is not membership.** Whether Map 1 DRAWS a record (ZIP geography, the residential
  qualification gate) is a separate question; `canonicalProjectType` never asks it.
- **The Development & Growth "On the record" line still states the SOURCE type** (`lib/data.js`
  `factualSowhat`, raw `p.type`), deliberately. Pennhurst Data Centers reads `[DATA CENTER]`
  beside "On the record: Industrial · proposed". Collapsing the two is a separate decision.
- **Known and unchanged:** MAPS (`lib/maps-social-theme.js markerItemFor`) passes `type_raw` to the
  classifier and Map 1 ZIP mode does not, so a record whose only data-centre statement is
  `type_raw` is `datacenter` to MAPS and `industrial` to Map 1 (1 row in the 237,548-row parity
  corpus). The KEYWORD rule `typeKey: 'utility'` is not a registry key, so such a record has no Type
  bucket on Map 1 and no badge (1 row). Both predate the extraction.

### 7.11a The FACILITY identity lives there too — and it is not a Development Type (2026-09-24)

A regulated (EPA FRS) facility's badge on the ZIP page's **Regulated facilities nearby** cards
(⚠️ those cards are retired 2026-09-25 — see *WHAT'S CHANGING IS DEVELOPMENT · GOVERNMENT ·
LOCAL NEWS*; `HS.facTypeBadge` / `HS.facLifecycleLabel` remain as the shared helpers)
is Map 1's facility identity, decided once by `facilityIdentity` in `lib/project-type.js` (moved
verbatim out of `resolveMarker`; `resolveMarker` now calls it):

1. **DUAL** — the record's own CLASS field states a data centre → `datacenter` ("Data center").
2. **OVERLAY** — the class field maps a project Type (founder Overlay-on-Type, 2026-09-07):
   `industrial`/`logistics` → Industrial, `energy` → Roads & infrastructure.
3. **PLAIN** — nothing classifiable → `facility`, "Regulated facility" — the regulatory RECORD
   KIND, excluded from the Type filter keys. It is not a Development Type.

**Class field only — never the facility name, never the status.** "Operating" on those cards is
a literal lifecycle word in the template; the badge beside it is what kind of record it is.
`HS.canonicalFacilityType(row)` projects the `app_projects` facility row's `type` onto Map 1's
`layer` (the same value on the same registry_id: 73/73 matched, 0 differing, 2026-09-24).
**Membership is separate and still differs:** the ZIP page lists `app_projects` facility rows,
Map 1 draws only ZIP-member points from `zip_mode_report_sites` (e.g. 122 vs 73 in four ZIPs).

## 7.12k-1 DESCHUTES COUNTY CDD PERMITS FOLLOW THE COUNTY'S BUILDING CLASS ⚖️ FOUNDER RULING, FINAL (2026-12-11)

`deschutes-county-cdd-permits` (6 ZIPs: 97707 Sunriver, 97712 Brothers, 97739 La Pine, 97756 Redmond, 97759 Sisters, 97760 Terrebonne;
PRs #3324, #3326, #3328) takes its Type from the county's own `buildingClass` column, and that is the rule: **we follow the county's
classification.** The county files every multi-family permit (83 in the 2024-12 to 2026-12 export: 81 New, 1 Alteration, 1 Replacement)
under its **Commercial** class, so they stay **Commercial**.
- ⛔ **Do not retype multi-family for this feed.** No `type_override`, no work-class retyping, no registry or connector change for it.
  PR #3329 proposed exactly that and was **closed unmerged** on the founder's ruling. Do not reopen or recreate it.
- Scope: this feed only. Other sources keep their own class columns; nothing about them changed.
- New multi-family permits still pass the Residential gate as development (`lib/residential-qualify.js`, "new multi family"); alterations and
  replacements read as routine, as they do for single-family.
- Measured, not assumed: the 83 multi-family rows were counted in the county's own export (`workClass` x `buildingClass`).
- Source of the standing rule: ZIP-level facts follow the publisher's own statement; a different Type needs a founder ruling naming the source.

## 7.12k LANDFILLS, QUARRIES, BURNING FACILITIES AND TRANSFER STATIONS ARE INDUSTRIAL ⚖️ FOUNDER RULING (2026-11-01)

"classify them as industrial and give them each their own impact sentence". `heavyFacilityKind` in `lib/project-type.js`
(precedence 2.5 in `classifyProjectType`: after a stated data centre, before every class-field lookup) returns
`landfill | quarry | burning | transfer`; the record is Industrial (`shapeRule HEAVY:<kind>`, `facilityKind`) whatever bucket
its source used ("Solid Waste Transfer Station [Utility]"). This also changes those records' Map 1 pin and ZIP-page badge.
- Patterns need a facility phrase, and guards refuse street, creek and place names ("Landfill Rd", "Rock Quarry Road",
  "Gravel Pit Interchange", "Bitcoin mining", "hauled to the landfill"). Measured on production names 2026-11-01.
- The engine passes `type.kind` (national-report.ts, only when set); the report view gives each kind its own sentence
  (`QOL_BY_FACILITY`). Reports saved before have no kind and read as before.
- Test: `test/heavy-facility-type.test.mjs` (real production names, both directions).

## 7.12a-1 A REPLACEMENT DWELLING IS NEW RESIDENTIAL DEVELOPMENT, IN EVERY COUNTY FEED (founder, 2026-12-03, national 2026-12-04)

A dwelling built to replace one that is gone, torn down or burned qualifies as Residential development nationally. The tight phrase list and its roof, siding, window, trade and repair veto live in `lib/residential-qualify.js` (`REPLACEMENT_DWELLING`, `REPLACEMENT_VETO`); never "replace + house" alone. **The rule applies to building-permit rows only (founder, 2026-12-04).** A record whose class field (`type_raw`) is a land-use or zoning class (`LAND_USE_CLASS`: zoning, rezone, subdivision, partition, land division, land use, site plan, design review, conditional use, variance, plat, replat, annexation, planning) is left to the existing rules. Why: the first build also newly drew 234 Jackson County OR land-use rows (125 Approved, 109 Proposed; `jackson-county-or-land-use-permits`, class "Zoning"), and 130 of them sit at the same point as a Jackson building-permit row Map 1 already draws (135 within about 100 m): likely double counts, not confirmed pair by pair. How Jackson land-use is drawn is a separate later decision (possibly deduplicating against building permits).
- Measured 2026-12-04 over every `app_projects` development row naming "replac" (16 id-range chunks on the read-only runner): the variant changes 12 building-permit rows and nothing else (Centre PA 6, Boulder 1, Montgomery MD 1, NYC DOB 4). Of those, 7 are typed Residential and so reach the gate on Map 1 and in the Development Activity Report (Boulder 1, Centre 2, NYC 4); the other 5 are typed non-residential and are unchanged in both. The 234 Jackson land-use rows stay as they were.
- Other land-use feeds are unaffected: 33 land-use/zoning/planning feeds checked, 0 newly drawn outside Jackson. Several of them already draw land-use approvals (Austin, Fairfax, Delaware PA, ...); whether those double count building permits is a backlog item in `QUEUE.md`..

## 7.12a AN ISSUED PERMIT IS "APPROVED", NOT "OPERATING NOW" ⚖️ FOUNDER RULING (2026-10-20)

**A source whose only date is the permit's issue date (`file_date_kind: "issued"`) and that has no
status column labels its rows with one constant (`status_const`), and that constant is `approved`.**
An issued permit authorises work; it does not say the building is finished or in use. Found in the
Colorado pre-launch audit: all 5,516 Aurora permits showed on Map 1 as "Operating now", sign and deck
permits included.

- 11 ledgers moved `operating` → `approved` (Aurora, Albuquerque, Thurston, Buffalo, Prince George's,
  New Castle, Huntsville, Chattanooga archive, Knoxville, DeSoto, Flathead). The 10 that pass a
  verbatim `Issued` label already bucketed it as approved and are unchanged.
- **Not changed, deliberately:** `nvdot-project-boundaries` (road projects, not permits) and
  `loudoun-county-residential-permits`, `charleston-county-permits`, `sheridan-county-building-permits`
  (their date is not declared as an issue date, so the ruling does not reach them without evidence).
- Pinned by `test/issued-permit-is-approved.test.mjs`, keyed on `file_date_kind`, never on a source name.
- Stored rows change as the rolling refresh revisits each ZIP after the report engine is deployed.

## 7.12b MAP 1 MAY DRAW PERMITS LOCATED BY GEOCODING THEIR OWN ADDRESS ⚖️ FOUNDER RULING (2026-10-20) — APPLIED

Seven registry sources whose records are placed only by geocoding their own street address
(Boulder, Virginia Beach, Worcester, Hartford, Naperville, Anaheim land-use, Prince George's)
were frozen as `NOAUTH` in `geo.n5_accepted_source`, so every N5 generation withheld them from
Map 1. Found in the Colorado pre-launch audit: Boulder's permits were on its ZIP pages and drew no
dots. The founder ruled Map 1 may draw them.

- **SQL of record:** `docs/n5-geocoded-sources-served-2026-10-20.sql` (applied as migration
  `20261020142431 n5_geocoded_sources_served_20261020`; stored statements md5 `cfcaf606…`, equal to
  the file). The set is computed in the database and fingerprinted (n=7, `158f6256…`); the update
  refuses while a generation is BUILDING. After apply only `(null)` is still `NOAUTH`.
- **The geocode fence still holds:** the stored point is the geocode that already passed
  `sources/geo-fence.ts`; a failed fence nulls the point, and N5 then rejects the key.
- **Takes effect with the next generation**, not the serving one. Rollback is in the file's footer.
- 📌 **Known label, not changed:** the radius RPC names these points `proven_stored_point`, a term
  N2 defined for a publisher's own coordinate.

## 7.12c OREGON PRE-LAUNCH (2026-10-20) — four engine/registry fixes, all universal, none Oregon-keyed

Audit of the 200 Oregon ZIP pages (10 counties). Test: `test/oregon-prelaunch-2026-10-20.test.mjs`.
- **portland-building-permits had its columns swapped.** Measured on layer 89: NEWCLASS is the WORK
  ("Standardized Work Description": New Construction, Alteration, Addition, Move, Replacement, First) and
  NEWTYPE is the BUILDING ("Standardized Building Type", 20 values; groupBy and distinct agree, both sum
  to 36,560). The entry typed on NEWCLASS, so all 896 cached Portland permits drew as "Other project".
  Now `type_source` NEWTYPE with every value mapped, the work filter in `extra_where` on NEWCLASS, and
  `commercial_work_evidence` on NEWCLASS (Business + Move is not Commercial). "Under Inspection" (3,954
  rows, work in progress) is Approved, not Operating now; Operating now is "Final" only (founder ruling
  7.12a). The layer is Portland's RESIDENTIAL permits; the city publishes no commercial permit layer.
- **A connection reset is retried in all four connectors** (`sources/fetch-retry.ts`, used by the
  arcgis/socrata/ckan/carto backoff loops). Before: only 429/5xx were retried and a reset failed the
  source for that ZIP. Measured: portlandmaps.com reset 192 fetches on 79 ZIP pages 2026-10-06..20, 100
  of them blocking a write (Multnomah: 19 of 34 pages not written, oldest write 11 days). A timeout is
  never retried (each attempt already waits 30 s against a 60 s core budget).
- **A filed/issued date after today + 1 is refused; the record stays** (`sources/date-sanity.ts`, applied
  to every permit connector in index.ts). Measured: 306 issued + 12 filed future-dated records across 8
  sources, e.g. Bend BP20-877 (Mechanical) IssueDate 2033-10-20. Scheduled/estimated/decided/hearing
  dates are never touched. The refused value is kept as `file_date_refused`.
- **An Accessory Dwelling Unit is a dwelling, not an accessory object.** `HS.residentialNormalize` (and
  its SQL twin NORM, `--norm`) rewrite ' accessory dwelling ' to ' adu dwelling ', so ' accessory ' no
  longer vetoes explicit construction evidence. A bare ADU record is still not development by itself.
  Measured over all 1,501 stored records naming an ADU: qualifying 9 -> 83, and the only source that
  changes is Portland (+74 new ADUs); every other change is ROUTINE -> UNRESOLVED (both not drawn).

## 7.12d AN ESTIMATED END DATE IS NOT A DECISION (Florida pre-launch, 2026-10-20)

`column_map.decision_date` is read as a decision: `decisionEvidenceLevel()` returns `date_only`, and
`app_refresh_zip` falls back to it when `file_date` is empty and stamps `date_kind = 'decided'`.
`fdot-active-construction-projects` mapped it to `EstEndDate`, so 577 FDOT rows (390 in the future,
to 2029) read "(decided)" on generated project pages. Seven entries mapped a scheduled or estimated
end there (FDOT, UDOT x2, Clark NV, Lexington KY, Columbia MO, Lake County IL); none does now.
Never map an estimated, scheduled or end date as `decision_date`. Pinned by
`test/estimated-end-is-not-a-decision.test.mjs`. Receipt: `docs/florida-prelaunch-audit-2026-10-20.md`.

## 7.12e OHIO PRE-LAUNCH (2026-10-20) — Cincinnati back on Map 1; the Columbus/Cleveland Type question

Scope: the 335 existing Ohio ZIP pages, 10 counties. All 335 `boundary_complete` in `n5-national-2026-10-20`,
30,436 Map 1 members. Government-tile findings are in homesignal-ingest CLAUDE.md "OHIO PRE-LAUNCH".
- **Cincinnati's permits were never drawn on Map 1.** `geo.n5_accepted_source` had
  `cincinnati-building-permits` as RECOVERY, and `scripts/n5_shard.py::EXCLUDED_SOURCES` excludes it from
  recovery (the recovery fetcher reads ArcGIS only), so every generation filed its 2,813 keys
  SOURCE_EXCLUDED: 0 members, while the engine cache held 2,903 permits on Hamilton's 56 pages. Moved to
  PROVEN by `docs/n5-cincinnati-proven-2026-10-20.sql` (applied 2026-10-20, read back: PROVEN, RECOVERY
  78 -> 77). Its stored points: 2,388 publisher coordinates + 426 fenced geocodes, 0 missing, 0 outside
  Hamilton's box. Control: Chicago / Mesa / Seattle are Socrata sources under PROVEN and are served.
  Takes effect with the next generation. `EXCLUDED_SOURCES` is left as is: it is only consulted for RECOVERY.
- **Columbus pins all read "Other project" (15,445 of 15,445), Cleveland 10,788 of 14,452. Founder decision,
  not changed.** Columbus `type_source` is `B1_PER_SUB_TYPE` (the work: Structural / Demolition) since the
  2026-08-03 work-class whitelist ruling; the building class is `GENERAL_TYPE` ("1,2,3 Family - New
  Structure", "Multi Family - ...", "Commercial - ..."). The Portland pattern (7.12c: Type from the building
  column, the work whitelist into `extra_where`) would type them correctly, but the shipped Residential gate
  then hides them: measured over the last 365 days, 1,2,3 Family - Other / Structural 10,979, New Structure
  1,068, Multi Family 1,682 all read UNRESOLVED (the gate has no "new structure" phrase), so about 13,800 pins
  would leave Columbus pages, about 1,357 of them new homes. Cleveland has the same shape: `USE_GROUP_1`
  could type its 10,654 "Building Permits" rows.
  - ✅ **COLUMBUS DECIDED AND DONE 2026-10-21 (founder: hide repairs).** Type from `GENERAL_TYPE`, work
    whitelist in `extra_where`, `B1_PER_CATEGORY` added to the title, Commercial gated on it. The shared
    rule gained ONE phrase, `' family new structure '` (bare `' new structure '` was measured and refused:
    it also matched free-text porch coverings and outbuildings in Memphis and Montgomery MD). Measured in
    the connector's own scope, 15,535 permits: the 1,366 new homes are drawn as Residential, 3,019 pins in
    all stay visible (Commercial 1,201, Other project 452), and 12,516 repair/alteration permits on
    existing homes are hidden. Test: `test/columbus-retype-2026-10-21.test.mjs`. Cleveland is not changed.
- **Freshness:** Columbus / Cleveland / Cincinnati newest filings 2026-10-17 / 10-17 / 10-16; 330 of 335
  reports refreshed in 72 h; 45107 last written 2026-10-12 (re-attempted 10-19). Summit County Planning
  Commission's 1,825-day window and "Submitted for county review" are the PA Act 247 ruling, unchanged.

## 7.12f NORTH CAROLINA PRE-LAUNCH (2026-10-20) — 170 ZIP pages, 10 counties

- **`cabarrus-county-plan-reviews` is FROZEN** (newest B1_FILE_DD 2025-04-03, 0 rows in the last 12 months over 99,748) and
  drew 20,819 old review records as Proposed on the 10 Cabarrus pages. `recency_days` 730 -> 365 (Spokane/Denton/SLC
  pattern). Pages 28071, 28107, 28124, 28138 have no other development source, so Guard 2 holds them until their row is
  7 days old; the other 6 keep NCDOT records and clear on their next refresh. No live replacement layer on the county server.
- Future-dated issue dates on Brunswick 28451 (2031-01-30) and New Hanover 28401/28409 (2027) were cached before the
  date-sanity deploy (17:23Z, run 39465519157); they clear on the next rolling refresh.
- Every NC development site carries a `record_url` (0 missing of ~283k). Chatham and Union have only NCDOT STIP records.

## 7.12g ARIZONA PRE-LAUNCH (2026-10-20) — two connector fixes, both universal

Audit of the 364 Arizona ZIP pages (11 counties). Tests: `test/issued-promotes.test.mjs`, `test/null-island-coordinates.test.mjs`.
- **An issued Phoenix permit is Approved (§7.12a), via the opt-in registry key `issued_promotes: {statuses, column}`**
  (`sources/issued-promotes.ts`). Phoenix keeps `PERMIT_STAT = OPEN` from intake to final inspection and its map had an
  empty `approved` bucket, so ~80% of its "Proposed" pins were permits the city had already issued (85008: 843 of 987
  carried `PER_ISSUE_DATE`, none in the future). It promotes only `proposed`, only from the publisher's own issue-date
  column, and fails closed (no date, unparseable, or after today + 1). Every other AZ source names its own Issued status.
- **(0, 0) means "no coordinates"** (`sources/null-island.ts`, applied in all five connectors right after lat/lng are
  read). Gilbert AZ, Overland Park KS and Little Rock AR publish `Latitude 0 / Longitude 0` for unlocated permits; the pair
  skipped the geocoder, `app_coord_outlier` later blanked it, and the permit was never pinned. Measured: 9,536 cached
  records (Overland Park 9,158 on 35 pages), all with a street address. A single zero is kept.
- **Checked clean, not changed:** 0 future-dated filings and 0 coordinate-less rows in the other AZ permit sources; the
  83 data-centre markers on 32 AZ pages are all polygon members with a record URL. The 8 AZ ZIPs whose EPA layer is over
  7 days old all carry `facilities_unavailable` (EPA refused the read; the count shows as unknown). 85006 is unrefreshed
  since 2026-08-23 and has 21 stored facilities, under the 40 cap, so the start hint cannot help it.
- Government sources (Maricopa wrong-body, the dark counties) are recorded in homesignal-ingest CLAUDE.md
  "ARIZONA PRE-LAUNCH".

## 7.12h A DATE MORE THAN 20 YEARS AHEAD IS A PLACEHOLDER, WHATEVER ITS KIND (2026-10-20)

`sources/date-sanity.ts` also refuses a `scheduled` / `estimated` / `decided` / `hearing` date more
than `PLACEHOLDER_HORIZON_DAYS` (7,305) ahead; the record stays, the date moves to `file_date_refused`.
Measured nationally on app_projects: real schedules end at 2042-07-07, nothing is dated 2043-2049, then
341 MassDOT design projects sat at `ScheduledAdDate` 2050-10-01/02 on 537 of 627 MA pages, and one
Champaign IL record at `decided` 9999 (also caught by #2100's year-2100 rule, which stays). ⚖️ Founder ruled
2026-10-20 that the 2050 dates are placeholders, overriding #2100's note calling them a real plan. The rule names no source. Filed/issued dates keep the today+1 rule.
Test: `test/massachusetts-prelaunch-2026-10-20.test.mjs`. Audit: `docs/massachusetts-prelaunch-audit-2026-10-20.md`.

## 7.12i STATE CLEANUP SITES ARE THEIR OWN MAP 1 LAYER ⚖️ FOUNDER DECISION (2026-10-21)

**Florida DEP's open waste-cleanup sites (10,525 on 2026-10-21: petroleum 6,534, other waste
3,311, brownfield 327, PFAS 252, Superfund 69, FED 32) are a layer of their own, with their own
switch, "State cleanup sites", in the Regulatory records row.** The founder chose this over
drawing them as "Other project" or listing them only on the ZIP page.
- **Why they can't ride on EPA:** in ZIP 33301, 0 of DEP's 7 sites lie within ~100 m of any of
  the 24 stored EPA facilities (most are former gas stations). A cleanup site matches no project
  Type, so under the 2026-09-15 rule it would have no pin.
- **Data:** `docs/state-cleanup-sites.sql`. The table `public.state_cleanup_sites` holds every
  site, with append-only history in `state_cleanup_site_observations`. A site that leaves DEP's
  list keeps its row (`removed_from_source_at`) and is no longer drawn. Loaded daily by pg_cron
  through pg_net (`state_cleanup_fl_fire` 10:17 UTC, then `state_cleanup_fl_collect`). A run
  writes only if every request answered and the distinct sites equal DEP's own count; otherwise
  it writes nothing and marks nothing removed. It does not use `development_reports` or the
  engine, so an EPA timeout cannot affect it.
- **Readers:** `map1_state_cleanup_zip_members(zip)` returns ZCTA-polygon members only, through
  `geo.zip_point_membership_in`, never DEP's ZIP5 (DEP files a 33309 site under 33301).
  `map1_state_cleanup_near(lat,lng,radius_mi)` serves address mode.
- **Page:** `lib/state-cleanup.js` owns the mapping, marker (brown circle "C"), popup, list and
  switch. Every Map 1 surface asks `HS.isStateCleanup`. The sites never enter the EPA facility
  count, the development counts, the lifecycle rails or the indexability decision.
- Tests: `test/state_cleanup_pg` (36 checks, 8 mutations killed; `state-cleanup-suite.yml`),
  `test/state-cleanup.test.mjs`, `test/map1-state-cleanup.browser.test.mjs`.
- ✅ **Applied 2026-10-21 17:03Z** (`db-sql.yml` run `39640349827`; `apply_migration` timed out on the
  file's size, so the committed file ran instead; the tables went in first as migration
  `state_cleanup_sites_tables`). First load (run 1, fired by hand) was complete: 10,525 sites stored,
  10,525 first-seen observations; 23 sites have no point and are stored but never drawn. **406 of the
  441 Florida ZIP pages carry at least one site (5,307 pins, at most 171 on one page).** ZIP 33301 shows
  9 by its polygon, where DEP's own ZIP5 field listed 7 (one of them in 33309). Visitors can run only
  the two readers.
- **The ZIP detail page (`community.html`) deliberately does not list them.** The 2026-09-25 founder
  decision limits What's Changing to Development, Government and Local news. The sites are on Map 1.
- **More states share one loader (2026-10-21).** A state list is one row in
  `public.state_cleanup_sources` plus one branch in `state_cleanup_map_feature`. The fire
  (`state_cleanup_fire(source)`), the collect (`state_cleanup_collect()`), the completeness check,
  the history and the readers are shared; `state_cleanup_fl_fire/_fl_collect` are now wrappers.
  - **Washington Ecology is the second source.** It loads the 6,428 sites whose SiteStatus is not
    "No Further Action" (of 14,727). Each pin links to the site's own Ecology page,
    `apps.ecology.wa.gov/cleanupsearch/site/<CleanupSiteId>`, which answered 200 for a real site
    and 404 for a made-up id. Status words are shown as published. The layer has no category.
  - ⛔ **Not loaded, because a pin must link to the site's own public record:**
    - New Jersey's Known Contaminated Sites (12,600). Its per-site search, njems.nj.gov/DataMiner,
      answers a bot challenge.
    - Michigan Part 201 (19,000). There is no public per-site page; RIDE needs a MiLogin.
  - Tested in `test/state_cleanup_pg`: 50 checks, 11 deliberate breaks, each caught. Three of the
    breaks are new: a Washington run removing Florida sites, anyone being able to fire a source,
    and a new OBJECTID counting as a change.
- **Audit follow-up (2026-10-22), five fixes:**
  - **Health alert.** homesignal-ingest's `state_cleanup_loads` check pages when a source has no
    complete load in 30 h, or when its newest run failed.
  - **Private homes are not named.** The readers send "Residential property", with
    `name_withheld: true`, decided once by `public.state_cleanup_display_name`. The stored row
    keeps the publisher's name.
    - The rule has three narrow patterns. Measured: 104 current hits (FL 5, WA 99), every one read
      and every one a home.
    - "<Name> Property" (683 sites) is deliberately not matched, because it cannot tell a person
      from a county or a company.
  - **"Checked" date.** Every popup says "From <agency>'s list, checked <date>". The date is the
    reader's `checked_at`, i.e. `last_seen_at`. FL `source_loaded_at` partly echoes our own run
    time and WA has none, so it is not used.
  - **Shared links.** A link shared by several sites reads "facility documents (N cleanup sites
    here)", from the reader's `record_url_sites`, which counts current sites only.
    - Measured: 453 DEP facility pages cover 1,188 sites, the largest 74.
  - **One pin per point.** Sites at the same point are one pin, "N cleanup sites at this
    location".
    - Grouping is decided once, in `HS.stateCleanupSitesFrom`, so all three map views draw the
      same thing.
    - The list and every count stay per site (`HS.stateCleanupMembers`), and the popup lists up
      to 8 of the sites.
    - Measured: FL 463 points carry 1,174 sites; WA 107 carry 303.
  - Tests: the SQL suite has 59 checks and 15 deliberate breaks, each caught; plus
    `test/state-cleanup.test.mjs` E1–E17 and the browser test's shared-point case.

## 7.12j STATE WATER-RIGHTS FILINGS ARE THEIR OWN SECTION ON EVERY ZIP PAGE ⚖️ FOUNDER DECISION (2026-10-28)

**Why:** a water-rights application is filed with a STATE agency, so no permit, planning or notice reader saw one.
Utah application a55167 (Bar H Ranch Inc., a Stratos alias, filed 2026-10-15) was on no page while three papers reported it.
- **Data:** `docs/state-water-rights.sql` (cleanup-sites pattern): `water_rights_filings` (one row per point of diversion,
  history in `water_rights_filing_observations`), one fail-closed loader (`water_rights_fire(source)` + `water_rights_collect()`,
  pg_cron 11:37 / 11:43 / 11:49 UTC), one row per agency layer in `water_rights_sources`, and `water_rights_states` (all 50).
  Loaded: each agency's PENDING applications. Utah DWRi Points of Diversion, `SUMMARY_ST='U'` (6,779 rows); Idaho IDWR
  AppropriationApplicationPods (1,974, all "Active").
  **Nevada (2026-10-29):** NDWR's layer stores status as undecoded 3-letter codes, so Nevada was held. The codes were
  then read off NDWR's own permit pages (`tools.water.nv.gov/permitinformation.aspx?app=…`, one real record per code,
  all 24 codes). Loaded: APP "APPLICATION", RFA "READY FOR ACTION", RFP "READY FOR ACTION (PROTESTED)" (2,309 points),
  stored in NDWR's words, dated by `file_date`. The use and source columns are codes too and are not stored. The layer
  has no applicant column. The other 47 states are `not_checked`.
- **Reader:** `water_rights_for_zip(zip)` answers every ZIP page: `complete` (polygon members via
  `geo.zip_point_membership_in`, maybe none), `unavailable` (no complete load in 48 h), `not_measured` (no ZCTA), or
  `not_covered`. ⛔ `not_covered` is about US: never say a state publishes nothing.
  A person is never named (`water_rights_display_applicant`; family trusts included). The status word is the agency's own.
- **Measured 2026-10-28 after the first load:** 12,744 pages answered (403 complete, 18 not_measured, 12,323 not_covered);
  313 pages carry 2,119 filings. a55167 is on 84336 (Snowville).
- **Page:** `lib/water-rights.js` renders the answer as its own block directly under Development & growth (founder, 2026-10-28: "water rights should sit under development and growth"), never a fourth What's Changing group.
  Undecoded use codes (Utah "OP") are not shown.
- **Adding a state** = one `water_rights_sources` row + one branch in `water_rights_map_feature` + its `water_rights_states`
  row set to 'loaded' (a replay never overwrites a state row). Verify the layer's status vocabulary, filing date and per-record
  link first.
- **Map 1 layer (2026-10-29):** its own layer and switch, "Water rights filings" (blue circle "W", `?water=0/1`),
  `lib/water-rights-map.js`. ZIP mode reuses `water_rights_for_zip`, whose points now carry the `'member'` verdict, through
  `HS.zipModeSites`. Address mode reads `map1_water_rights_near(lat,lng,radius_mi)` (every loaded state, the circle decides,
  radius capped at 20 mi). Both readers build filings with one helper, `water_rights_filings_json`. Pins are never counted as
  EPA facilities or projects. Filings at one point are one pin. Lists count filings, not points.
  Tests: `test/water-rights-map.test.mjs`, `test/map1-water-rights.browser.test.mjs`.
- **Missed loads page:** homesignal-ingest `water_rights_loads` in `pipeline_health_tick()` (#957, applied 2026-10-29).
- **Not yet built:** the other western states.
- Tests: `test/state_water_rights_pg` (40 checks, 12 mutations killed; `state-water-rights-suite.yml`),
  `test/water-rights-section.test.mjs`, `test/water-rights-section.browser.test.mjs`.

## 7.13 AN EPA REGISTRATION IS NOT OPERATION — FACILITY LIFECYCLE IS `unknown` UNLESS A SOURCE STATES IT ⚖️ FOUNDER GATE (2026-09-24)

**NO SOURCE-SUPPORTED PHYSICAL LIFECYCLE → CANONICAL LIFECYCLE `unknown`.** Never → another
inferred status. EPA FRS returns no lifecycle field, yet every surface said "Operating" for every
EPA facility (measured: 197,991 / 197,991 facility rows). Cromby Generating Station (19475) was
"Operating" while EPA's own ICIS-Air lists it **Permanently Closed** and its NPDES permit is issued
to **"FORMER CROMBY GENERATING STATION"**.

- ⛔ **EPA program/permit statuses are REGULATORY evidence, not lifecycle.** Effective, Terminated,
  Admin Continued, Permanently Closed and "discontinued reporting" are NOT mapped to anything —
  there is no Closed lifecycle, and none may be added without documented EPA field semantics AND a
  contract change. Cromby is `unknown`, not Operating and not Closed; the facts stay verbatim in
  `facility_env`.
- **ONE authority, reused:** `trackerSiteItem` (what counts as evidence) → `statusTier`
  (`proposed|approved|operating|unknown`). An FRS element's `type` is not evidence (the producer
  stamped `built` on all of them); an explicit `bucket` still is. Stored rows carry the existing
  unknown value `'On file'`.
- ⚖️ **ONE lifecycle VOCABULARY, and it is not in `lib/map.js` (founder decisions, 2026-09-24).**
  The keys, labels and status → key rule (`LIFECYCLE_KEYS`, `LIFECYCLE_LABELS`, `lifecycleKey`,
  `HS.canonicalLifecycle`) moved into `lib/project-type.js` — the #1328 pattern — so the ZIP page
  can say the lifecycle in Map 1's words without loading the map runtime. `lib/map.js` adds only
  the colour and throws if the vocabulary is missing. Every surface says **"Lifecycle unknown"**:
  Map 1 popups, the ZIP facility card (`HS.facLifecycleLabel` → "LIFECYCLE UNKNOWN · INDUSTRIAL";
  ⚠️ that card is retired 2026-09-25, the helper remains) and the facility detail pill. None prints the raw storage value `On file`.
- ⚖️ **Map 1 has a "Lifecycle unknown" LIST BAND.** Records whose canonical lifecycle is unknown —
  EPA facilities, permits and area notices alike — are listed there, chosen by the same `bucketOf`
  that colours the pin and drives the Stage chips, never by record kind. Before this the EPA
  facilities (and every unknown-lifecycle development record) appeared in no list at all.
  Pinned by `test/lifecycle-unknown-presentation.test.mjs` and `map1-stage-filter-chips` §0L.
- **Seven places asserted it; all now read the one decision:** the producer's `type:"built"`, the
  `app_refresh_zip` literal (migration `facility_lifecycle_unknown_20260924`, md5
  `6591d7f7…` → `821a951b…`, reversal proven), `resolveMarker`'s three facility branches, the Map 1
  popup's "operating now", the Map 1 **"Operating now" rail** (it appended every facility), the ZIP
  card and the facility detail page.
- ⚠️ **Do not replay a dated full `CREATE OR REPLACE` of `app_refresh_zip`** from `docs/` or the
  ingest repo — nine such artifacts predate this and still carry `'Operating'`. They are kept as
  receipts, and the DATABASE now refuses what a replay would write: trigger
  `app_projects_facility_lifecycle_guard_trg` (`docs/facility-lifecycle-guard.sql`, migration
  `facility_lifecycle_guard_20260924`) raises on any facility row becoming `Operating`, so a replay
  fails loudly into `app_refresh_failures` instead of writing false rows. Proven by a rolled-back
  replay of the exact pre-change body (md5 `6591d7f7…`) against 19475: refused on its first
  facility. `public.facility_lifecycle_guard_selftest()` checks both directions (refuses the
  defect; accepts `On file` and a development `Operating`). The guard writes nothing.
  A future source that genuinely STATES a facility lifecycle must change the guard and the
  materializer in the same reviewed change.
- Rollout: stored rows change as the sweep revisits each ZIP (~10.8 h cycle); cached report sites
  keep the old stamp until re-collected and are refused client-side meanwhile; the producer change
  lands on the next `deploy-edge-functions` dispatch.
- Pinned by `test/facility-lifecycle-unknown.test.mjs` (Cromby fixture
  `fixtures/epa/zip19475-dfr-programs-2026-09-24.json`, md5 `d9354fad…`, extracted in-database);
  10 of 10 mutations killed on exit code.

## 7.1 EPA / REGULATORY IS A SEPARATE DATA PLANE FROM CORE MAP 1 PROJECTS ⚖️ FOUNDER DECISION (2026-09-07)

**Map 1 has TWO INDEPENDENT DATA PLANES.** The **core project plane** (project records, ZIP
coverage, Type, Lifecycle Status, location, source/evidence, detail, refresh + completion logic)
is REQUIRED. The **regulatory overlay plane** (EPA/FRS facilities, EPA-linked state/local/tribal/
federal records, purple `R` markers, regulatory freshness and refresh) is an OPTIONAL contextual
layer. The core plane must function fully when EPA is unavailable, empty, wrong, replaced, or
removed entirely.

⚖️ **DISPLAY LANGUAGE — OVERLAY ON TYPE, GLOBAL (founder, 2026-09-07, reversing the
keep-purple pin).** This is **every Map 1**, not a ZIP or a pin. `HS.resolveMarker` is
the sole pin authority for all ~12,722 ZIP reports, address mode, 2D / 3D aerial /
satellite, and the dashboard preview. Regulatory is an **overlay**, never the pin.

An EPA/FRS record whose **class fields** (`type` / `use_type` / `layer` / `category`)
map a project Type draws that **Type shape + operating/lifecycle colour**, with a
**purple R** on the Type pin. Turning Regulatory **OFF** drops the R and **leaves the
Type pin** (membership is `[typeKey, 'facility']`). Unmapped EPA (no classifiable class
field; FALLBACK:other / TERMINAL_NEUTRAL) stay a **purple square, no letter** — and under
the 2026-09-15 ruling below they have no base pin at all, because they match no Type.

⚖️ **REGULATORY IS ALWAYS AN INDEPENDENT VISUAL OVERLAY — FOUNDER RULING 2026-09-15.
It never decides whether a base pin exists.** Stated as the code, because this is the one
place a future session will be tempted to "simplify":

```js
basePinVisible          = recordIsInCurrentLoadedGeographicView
                          && recordMatchesAtLeastOneSelectedType;
regulatoryOverlayVisible = basePinVisible && regulatoryOverlayEnabled
                          && recordHasRegulatoryStatus;
```

Regulatory is **not** a Type, **not** a Type filter, **not** a status filter controlling
marker membership, **not** a condition that can remove / hide / count / classify /
suppress / render a base Type pin, and **not** a condition that can hide, disable, remove
or change the count of a Type chip. The seven Type chips always render, always clickable,
even at zero matches.

- **Reg ON → OFF** removes the R annotation only; **every base pin stays**, same shape,
  same colour, same count.
- **Reg OFF → ON** adds the R annotation only; **no new pin appears**.
- **Type ON → OFF** removes that Type's pins in **both** switch states, identically.

**`HS.categoryVisible` is where this lives, and the regulatory key is now ABSENT from it**
— it filters the membership set down to its Type keys and asks only the Type row. ⛔ **Do
not reintroduce `facility` there in any form**, flat any-of or special limb;
`test/map1-regulatory-not-a-type-bypass.test.mjs` §6 refuses the flat any-of by name, and
§3/§4 refuse the two limbs the superseded three-case rule carried.

**Membership is UNCHANGED** — still `[typeKey, 'facility']`, still one record → one
marker. What moved is which dimension ADMITS the record, never what it IS.

⚠️ **An untyped EPA record (`['facility']` alone — the standalone purple square) therefore
has NO base pin in any switch state.** Measured before shipping so the change is known to
cost nothing: **0 of 216,405 production facility records are untyped** (industrial 154,512
· energy 37,281 · logistics 23,868 · datacenter 744), so that shape is a contract guard,
not a live population.

*The dated measurements that produced this ruling stand as the receipt:* `facility` had
been an EXISTENCE GRANT outranking the Type row, reported twice from live ZIP pages — with
**Data center** the only Type checked, 78617 drew **30** pins and 75009 drew **27**, and
**not one of the 57 was a data centre**. They were EPA industrial/energy records
(`CONCRETE BATCH PLANT CELINA`, `CELINA HOT MIX PLANT`, `SANDHILL POWER PLANT`) drawn with
the Industrial triangle the resident had just unchecked; turning Regulatory off then
emptied the map, which is what "regulatory hides my data centers" looked like. Full
before/after matrix on both ZIPs: `docs/map1-regulatory-type-bypass-2026-09-15.md`.

🛑 **SUPERSEDED — the interim "three cases" rule (#1218, merged `f680eba`, same day).** It
kept two limbs where Regulatory could still decide a base pin: it could REMOVE one (an
untyped record with the switch off) and it could RENDER one (typed EPA records when no
Type was selected, the *"turn OFF every Map 1 type except EPA"* scenario). Both are gone.
Evidence on 542 real 78617 records after the fix: Reg ON→OFF with all types on **542 →
542**; Industrial only **53 → 53**; Data center only + Reg ON **0 pins**; no Type selected
+ Reg ON **0 pins**. The assertions that moved with it are in the seven test files this
change touches — `map1-dual-identity.browser` §4 now asserts an empty map rather than the
old acceptance scenario.

📌 **STILL OPEN, measured and deliberately NOT fixed here: regulatory is STILL a STATUS
bucket.** `STATUS_FILTER_KEYS` contains `'facility'`, and `resolveMarker` stamps
`statusKey:'facility'` / `statusLabel:'Regulated facility'` on every facility branch while
the same object says `lifecycle:'operating'` — two contradictory status answers per record,
already frozen into **29 of 66** rows of `test/fixtures/delvalle-golden/expected.json` as
`popup_lifecycle: "Regulated facility"`. **Zero resident-visible effect today** (no
production surface reads `statusLabel` or `HS.statusVisible`; the page's status dimension
reads `mk.lifecycle` via `bucketOf`, and unchecking "Operating now" correctly removes all 30
EPA pins on 78617), so it is latent. Fixing it regenerates the golden baseline — a separate
unit, not to be bundled with a resident-visible filter change.

Logistics (`LAYER_EXACT`) maps to **Industrial**, not Commercial: that is how
**DE-ANDA TRUCKING** (`type: 'logistics'`) lands on the Industrial chip. It is an
example of the global rule, not a special case. Classification is class-fields-only —
the name is not a Type.

**Considered and rejected as #1121 wrote it:** overlay-on-Type with
`categories: ['facility']` only, so toggle OFF **removed the pin**. That membership
was the defect; the Type-shape + R language is now the ruling. Do not revive
facility-only membership. Dual-identity data centres are unchanged
(`[datacenter, facility]`, octagon + R).

**PHASE 1 IS SHIPPED (A + B). PHASE 2 IS NOT — and the difference matters.**

### ✅ Phase 1A — the EPA recovery path can no longer control the core cron
`epa_recovery_proof_check()` paused `dev-reports-rolling-refresh` (jobid 14, the NATIONAL core
project refresh) when ONE ZIP's EPA facility count came back short, and `epa_recovery_step2()`
refused to resume it until EPA was healthy. Both `cron.alter_job` calls are gone; a **DB
assertion refuses any `epa_*` function that can mutate a cron job**. EPA-only recovery work is
untouched — step2 still refuses to fire the proof while EPA is failing, and
`epa_recovery_repair()` still raises without a passed proof.
SQL of record: `docs/epa-decouple-phase1a-core-cron-switch.sql`.

### ✅ Phase 1B — the core write no longer rides on the EPA write
ONE `update development_reports` set `sites`, `counts` and `refreshed_at` together with the EPA
guard in its WHERE clause, so **refusing the regulatory half refused the core half**. Step (d) now
composes two planes independently. SQL of record: `docs/epa-decouple-phase1b-split-write.sql`.

- 🔑 **THE DISCRIMINATOR IS `x ? 'registry_id'`, and it was proven in BOTH directions before use.**
  Across ALL 3,515,892 stored sites, three independent tests agree with **ZERO disagreements**:
  has-a-`registry_id`-key (215,398), `relevance is null` (215,398), `src` starts with `EPA FRS`.
  On 359 live payloads the registry_id count **equals `counts.facilities` on 359 of 359**, so the
  split REPRODUCES the engine's number rather than recomputing it. Control: 3,300,494 non-facility
  sites, so the zero means something.
- ⚠️ **THE REFUSAL SEMANTICS ARE NOT RELAXED — only its BLAST RADIUS changed.** A failed or
  untrustworthy EPA read still never overwrites a stored facility layer with zero. When it fires,
  stored facility sites and count carry forward verbatim, `facilities_unavailable` still reports
  the count as UNKNOWN rather than 0, and the overlay clock does not advance.
- 🆕 **`development_reports.facilities_refreshed_at`** exists because the split created a NEW
  honesty gap: core now advances while EPA is down, so a shared timestamp would have started
  claiming the facility layer was refreshed when it was not. Backfilled to `refreshed_at`, the
  correct historical value (before the split the planes could only move together).
- **The old combined-zero guard is SUBSUMED, not dropped** — `cachedDev>0` → CORE GUARD 2 fires;
  `cachedDev=0` → the core write is 0-over-0 and the facility half is caught by the EPA refusal.
  Both limbs are pinned; removing either fails `test/dev-refresh-plane-split.test.mjs`.

### What it was costing, measured live during a real FRS outage (2026-09-07)
Both probes were failing (429 / peer-reset) while the audit ran, so this is measured, not modelled:
**51 ZIP refreshes refused in ONE HOUR, 46 of them holding project data, 6,532 core project
records fetched from first-party permit sources and discarded.** Structural exposure: **11,565 of
12,722 cached reports (90.9%)** carry `counts.facilities > 0`; 10,344 also carry projects. The
refusal also froze `refreshed_at`, so **2,533 of the 2,563** rows attempted-but-not-written in 48h
carried cached facilities — EPA outages were rendering as core staleness.

### Verified after apply (one `dev_refresh_collect()` run, 78 rows written)
Cohort frozen beforehand in `public.epa_split_probe_20260907`. **26 EPA-refused → all 26 advanced
their CORE plane (was 0), all 26 held the overlay clock, all 26 preserved facility count AND sites
exactly, 0 zeroed.** 52 wrote both planes. **2 core-blocked** (22192, 22307 — `ArcGIS error: Token
Required`, protecting 373→33 and 40→21, `epa_refused` FALSE on both, so the core guard fires
independently of EPA). 26+52+2 = 80; 26+52 = 78 = rows written. Exact. Table-wide after:
`counts.facilities` ≠ stored facility-site count on **0 of 12,722**; overlay clock ahead of core on
**0**; legitimately behind on **32** (the split, visible in the data).

### Two standing answers this build paid for
- 🔑 **ADDING A COLUMN A HOT-PATH FUNCTION MUST MAINTAIN IS ONE MIGRATION, NOT TWO.** Part 1
  (column + backfill) landed 14:25:50Z and part 2 (the writer) 14:26:57Z; `dev-reports-rolling-
  refresh` runs `*/2`, so its 14:26:00Z tick ran the OLD function in the 67-second gap and
  advanced `refreshed_at` while leaving the new clock at its backfill value. 6 rows.
  **It surfaced as ONE row** failing a table-wide invariant ("overlay held BUT facilities = 0",
  which the split makes structurally impossible) — a count of 1 against 12,722 is exactly the
  anomaly size that gets rounded away. Repaired scoped BY TIME (the two migration versions), so
  the 42 genuine refusals could not be touched; the repair migration raises on collateral damage.
  Control: **0** rows with a behind clock BEFORE the window, which is what proves the backfill
  itself was right.
- 🔑 **NEVER `create table as` A COHORT IN `public`.** `epa_split_probe_20260907` inherited the
  project's default grants and landed **RLS-disabled with `anon` holding `arwdDxtm`** — anon-
  readable AND WRITABLE through PostgREST, the `page_cache` posture this file flags as a defect,
  for a diagnostic with no consumer. Dropped; its findings live in the parked SQL. A cohort that
  will be summarised into a doc should be TEMP or doc-only; one that must persist (the
  gov-notices `gn_*_cohort_*` tables) gets RLS, no anon grant, and a named owner and expiry in
  the same commit.

### ⚠️ PHASE 1 WAS REVIEWED AND THREE DEFECTS IN IT WERE FIXED (PR #1102)
Do not read the Phase 1A/1B sections above as the whole story — they describe the FIRST build.
- 🔑 **A PARKED MIGRATION THAT IS MOSTLY COMMENTS IS NOT A MIGRATION.** The first
  `docs/epa-decouple-phase1b-split-write.sql` reproduced step (d) as a COMMENT. Replaying it
  added the column and skipped the writer — permanently recreating the 67-second hazard the same
  file documents, while looking complete. It is now one executable atomic script (column +
  backfill + predicate + the FULL `dev_refresh_collect` body + repair + invariants), and the
  structural tests read EXECUTABLE statements only.
- 🔑 **THE PARKED BODY NOW LEADS PRODUCTION BY TWO FIXES, AND THAT IS RECORDED IN THE FILE.**
  Live is md5 `bccdb1149f85cc71d31f5e949cb9e47e`. Parity was PROVEN rather than asserted:
  normalizing both bodies and removing the two fixes from the parked copy reproduces live
  exactly (`1f75eb3d5a0205a908ff5e01dcf4d4a5`, 139 lines, both sides). **Apply the file and
  re-record the md5 before any release.**
- 🔑 **A NON-ARRAY `sites` PAYLOAD KILLED THE WHOLE TICK.** `jsonb_array_elements` raises 22023
  and aborts the statement for every ZIP in the 20-minute window, re-failing every 2 minutes.
  The split introduced it (the old code never iterated the payload). Guard:
  `and jsonb_typeof(j->'sites') = 'array'` at the write eligibility boundary — withhold the row,
  never the batch. NOT applied to `d.sites`: steps (a)/(c) already iterate the stored array, so
  a malformed STORED value is pre-existing and out of scope.
- 🔑 **A FLAG EXPRESSION WRITTEN FOR "BOTH PLANES WROTE" IS WRONG ONCE ONE PLANE CAN REFUSE.**
  On the freshness limb (EPA healthy, legitimate 0, row <7d, cached >0) the pre-split
  `facilities_unavailable` expression cleared to FALSE over a preserved count EPA had just
  contradicted. 0 rows at review time; reachable on any EPA recovery. The refusal branch now
  LEADS: no trusted facility write ⇒ the count renders UNKNOWN, never as fact.

### ✅ `app_refresh_zip()` WRITES ONLY THE `app_projects` ROWS THAT CHANGED (2026-09-25)
SQL of record: **`docs/app-refresh-zip-write-only-changed.sql`**, a splice of the live body (never
retyped). Pinned by `test/app-refresh-zip-write-only-changed.test.mjs`.
- 🔑 **THE HEARTBEAT WAS THE REAPER'S INPUT, SO EVERY ROW HAD TO BE REWRITTEN TO SURVIVE.** Both
  upserts set every column plus `last_seen_at` unconditionally, and stale rows were
  `last_seen_at < _run`. Measured: ~250 rewrites per refresh against ~245 rows per ZIP.
- ⛔ **THE CONDITIONAL UPDATE IS ONLY SAFE TOGETHER WITH THE IDENTITY REAPER.** A stale row is now
  "key absent from this refresh's expected set" (captured from the same `src` CTE that feeds the
  insert, for BOTH the development and the facility statement). Skipping unchanged rows while the
  reaper still reads `last_seen_at` would delete every valid unchanged row.
- **`last_seen_at` now means "last time the materializer WROTE this row's content"**, not "last
  refresh". Readers checked: the fingerprint excludes it; `dc_resident_lineage_ledger` passes it
  through; `geo.n5_shadow_projects_for_zip` (N5, not applied) orders cross-ZIP copies by it. Nothing
  resident-facing reads it.
- ⚠️ **A SKIPPED `DO UPDATE` STILL LOCKS THE ROW.** The first revision relied on
  `on conflict do update ... where is distinct from` alone: physical updates fell ~92%, but WAL
  and dirtied blocks did not (ON CONFLICT locks the conflicting row before evaluating WHERE; 394/394
  unchanged rows sampled carried a fresh `xmax`). Identical rows are now anti-joined out BEFORE the
  insert, so they never conflict. Measure locks with `xmax` taken immediately before the run: a lock
  from a rolled-back savepoint stays on the tuple, and autovacuum clearing aborted `xmax` values
  reads as a false lock.
- The coordinate post-pass condition now lives in `public.app_coord_outlier()`, used by BOTH the
  upsert and the post-pass. Without that, a clamped row would be rewritten on every refresh forever.
- Deliberately NOT changed: `app_changes` (no stable identity for every change type),
  `app_community_meta` (`updated_at` is the sweep's ordering key), `app_zip_source_ids`.
- Rollback: `public.app_refresh_zip_def_archive` holds the pre-change body (tag
  `pre-write-only-changed`); execute it and drop `public.app_coord_outlier`.

### ✅ A FAILED SOURCE KEEPS ITS STORED RECORDS; THE REST OF THE REPORT REFRESHES (founder, 2026-11-05) — APPLIED
SQL of record **`docs/dev-refresh-collect-carry-failed-sources.sql`** (+ `-reverse.sql`); applied 2026-11-05 21:30Z
(ledger `20261105213023`), live `dev_refresh_collect` md5(prosrc) `b17263cc…` (was `5afbb783…`).
- **Why:** CORE GUARD 1 refused the WHOLE ZIP write when any source with stored records failed, so one dead source
  froze every other source on the page. Measured that day: 690 of 12,744 reports older than 7 days, 74 older than 30.
- **Now:** `public.dev_with_carried_sources(j)` appends each failed source's stored project records to the response and
  adds them to its counts by the engine's own rules (index.ts COUNTS, decision.ts `isActiveUndecided`). CORE GUARD 1 is
  retired; CORE GUARD 2, the shape guard and the EPA plane are unchanged. A source that sent any record this read is
  never padded with old rows. Failures are still logged (`blocked_update = false`, `detail.carried_forward = n`), and the
  page's source box says that source's latest read did not complete.
- **Proven live** the same day: ZIP 35613 refreshed with all 132 Huntsville records kept while Huntsville was down.
- ⚠️ `blocked_update` is false from this date, so `v_dev_refresh_source_health.blocked_24h` and
  `dev_change_source_fetch_health.blocked_*` count only older rows; read `fetch_failures_*` for current failures.
- Tests: `test/dev_collect_carry_pg` (CI `dev-collect-carry-suite`; rebuilds production's body and reproduces the
  freeze first). ⛔ Any later splice of the collector must start from `b17263cc…`, not from an older docs file.

### ✅ `dev_refresh_collect()` EVALUATES EACH RESPONSE ONCE (2026-09-24)
SQL of record for the collector is now **`docs/dev-refresh-collect-once-per-response.sql`**; it
supersedes the body parked in `docs/epa-decouple-phase1b-split-write.sql` (the ROLLBACK path).
- 🔑 **THE 20-MINUTE WINDOW WAS THE ELIGIBILITY RULE, AND IT REPLAYED EVERYTHING.** Job 14 ticks
  every 2 minutes, so a response stayed "newest in window" for ~10 ticks: measured **1,401
  responses → 12,070 evaluations (avg 8.62, median 10)**, each accepted replay rewriting `sites`
  and re-firing its trigger, and each blocked one re-logging the same `fetch_failed` row.
- **The fix is ONE nullable column, `development_reports.last_collected_response_id`** — processing
  state, not data — set for EVERY evaluated response (accepted or refused) in the same transaction
  as its diagnostics. Eligibility = newest in window AND id > cursor. The window is only a scan bound.
  `dev_refresh_inflight` could not carry it: five other get-address-report producers never write it,
  and `dev_refresh_log_fire_failures()` deletes its rows the tick a response lands.
- ⛔ **RETRY IS A FRESH REQUEST, NEVER A REPLAY.** A refused ZIP keeps its old `refreshed_at`, and the
  UNCHANGED fire side re-fires it after the cooldown. Do not "fix" a refusal by clearing the cursor.
- NULL cursor = not yet evaluated = the safe state, so there is **no backfill**; backfilling to the
  newest id would skip a response that landed after the last tick.
- Pinned by `test/dev-refresh-collect-once-per-response.test.mjs`. Its §1 proves that the new body,
  minus the named additions, **equals** the superseded body.

### ✅ DENSE ZIPS START THE EPA LADDER WHERE THEIR STORED LIST FITS; THE GUARD USES THE FACILITY CLOCK (2026-10-18) — APPLIED
SQL of record **`docs/dev-frs-start-hint.sql`** (migration `dev_frs_start_hint`, spliced from the live bodies).
Engine: `sources/epa-frs.ts::frsStartRung`, `index.ts::facilitySites`. Pinned by `test/epa-frs-start-rung.test.mjs`.
- **Why:** 1,170 ZIPs had an EPA layer >7 days old. At the 40-facility cap, ZIPs whose stored list fits in
  ≤1 mi were 46% stale (41 of 89) against 1.4% for those that need the full 3 mi: each dense ZIP spent 3-4
  process-limit refusals before an answer, and about half of single EPA requests failed that day.
- `public.dev_frs_start_mi(zip)` gives the smallest rung below 3 mi that holds the stored list, only when it
  is at the cap; the fire functions send it as `frs_start_mi`. The engine starts there, and runs the full
  ladder again if the hinted answer has fewer than 40 or is a zero at the smaller circle, so the kept
  nearest-40 is the same answer. A failed hinted read stays "no answer" (never a zero, never a shrink).
- **The clock half of the parked file below is now LIVE on its own:** `dev_refresh_collect` passes
  `d.facilities_refreshed_at` to `dev_epa_write_refused` (4 calls). The rest of that file (epa_last_outcome,
  reverse coupling, the fail-closed `epa.ok`) is still parked; do not replay its full body.
- Not helped: dense ZIPs stored BELOW the cap (e.g. Manhattan 10095 with 9) still walk the full ladder.
- ⛔ **Do not drain `dev_refresh_targets` to "catch up" (checked 2026-10-19).** About 1,423 unfired rows sit
  there and no cron fires them, but the rolling sweep (job 14) already covers them. Measured: 1,380 were
  core-refreshed in the last 53 h and 1,212 have an EPA layer under 7 days old. The other 43 were all
  ATTEMPTED in the last 53 h, and their writes were refused, so firing them again changes nothing. Nationally,
  EPA-stale ZIPs fell 1,170 → 1,061 the same day, at about 200 EPA writes an hour. Draining the queue only adds
  EPA load. Do not clear the table either: `commercial_fire_batch` and `dev_echo_queue_wipe_retries` read it too.

### ✅ THE EPA WRITE-GUARD JUDGES FRESHNESS BY THE FACILITY CLOCK (2026-09-27) — PARKED
SQL of record: **`docs/dev-epa-facility-clock-and-outcome.sql`**, spliced from the once-per-response
body (never retyped). Pinned by `test/dev-epa-facility-clock-and-outcome.test.mjs`. **Not applied.**
Do not re-apply `docs/dev-refresh-collect-once-per-response.sql` after this file: that body still
passes `d.refreshed_at` (the CORE clock) to `dev_epa_write_refused` and would restore the defect.
- 🔑 **REVERSE COUPLING IS CUT.** Step (e) now writes the EPA plane when core is withheld
  (same write-guard as step (d)). A shape-withheld row cannot iterate sites; it flags a
  stale nonzero count as unavailable. The 74 ZIPs that presented old facilities as current
  can recover, and they can no longer masquerade.
- 🔑 **MISSING `epa.ok` FAIL-CLOSES TO FALSE.** The audit's latent case G coalesced a missing
  key to `true`, so a payload with no `epa` object was treated as a healthy retrieval. Both
  `dev_epa_write_refused` and the `facilities_unavailable` third branch now use
  `coalesce(..., false)`. A genuine zero must carry `epa.ok=true`.
- 🔑 **THE 7-DAY FRESHNESS LIMB WAS READING THE WRONG CLOCK.** Development refreshes on a ~53 h
  sweep, so `d.refreshed_at` stayed inside 7 days forever and a genuine EPA zero could never
  replace a cached nonzero count. Measured 2026-09-27 (read-only): healthy EPA + zero + cached 12
  + core 1 h → refused; 6.9 d → refused; 7.1 d → accepted. `facilities_refreshed_at` was never an
  input. Live: **1,004** ZIPs had a fresh core, a facility layer older than 7 days and a nonzero
  count; **418** were older than 30 days.
- **The refusal predicate is unchanged** — only the clock that "fresh" consults moves. CORE GUARD 2
  still reads `d.refreshed_at`. An EPA failure still cannot block a core write.
- 🆕 **`development_reports.epa_last_outcome`** stores the per-ZIP `epa` object (`ok`, `radius_used`,
  `raw_rows`, `pre_cap`, `kept`, `reason`, `attempts`) plus `collected_at` / `response_id` /
  `write_refused` on every evaluated response — accepted in step (d), withheld/core-refused in
  step (e). `net._http_response` is temporary (1,590 rows at 00:36Z, **0** at 00:37Z). Without this
  column, source-zero / partial-scope / product-filtered / cap-hit are not instrumented.
- The engine now emits `pre_cap` (product-filtered count before `MAX_FACILITIES=40`) so a ZIP at
  exactly 40 can be told apart from a cap-hit after the next deploy.

### ✅ EPA PROBE HARVEST MATCHES THE INGEST ENVELOPE (2026-09-27) — PARKED
SQL of record: **`docs/epa-frs-probe-schema-align.sql`**, a CREATE OR REPLACE of
`epa_frs_probe_tick` only. Pinned by `test/epa-probe-schema-align.test.mjs`. **Not applied.**
`docs/epa-frs-probe-migration.sql` remains the table + original function + cron; do not
re-apply it after this file or the loose `"Results" and not "Error"` harvest returns.
- 🔑 **`{"Results":{}}` IS NOT HEALTHY.** The live probe called a body ok on HTTP 200 + the
  text `"Results"` + no `"Error"`. Ingest used to accept any 2xx and any parseable JSON.
  Both treated an empty Results object as a successful answer. The engine now schema-fails
  that shape; this file makes the probe fail it too. `ok` requires HTTP 200 AND `"Results"`
  AND (`"FRSFacility"` OR `"Facilities"`) AND no `"Error"`. Still text-matched, never
  jsonb-cast (FRS unescaped backslashes).
- Official FRS wraps in Results. A bare `{FRSFacility:[…]}` still counts as retrieval on
  ingest and still fails the probe. That split is deliberate: the probe asks the official
  envelope; ingest accepts the list it can use.
- Ingest `frsAt` now treats any status other than 200 as transient (was any non-2xx). A 204
  used to fall through to parse and become a schema miss or, before that, a silent zero.

### ✅ COMMUNITY ZIP TILE MATCHES MAP 1 ON AN UNKNOWN EPA COUNT (2026-09-27)
`lib/community-page.js` used the materializer's `regulated facilities` component score
alone. A refused EPA read with no stored markers (`overlay_unknown` /
`facilities_unavailable`) rendered as **"0 Regulated facilities"** — the same false
zero Map 1 already refuses. The strip now shows an em-dash on that flag, never
inferred from a zero, so a genuine rural empty still reads 0. Pinned by
`test/facilities-unavailable-copy.test.mjs`. Cache keys on `community.html` and
`scripts/gen_zip_pages.py` moved with the file.

### ⛔ PHASE 2 IS NOT DONE — EPA STILL DETERMINES COMPLETION AND INDEXABILITY
Do not assume the decoupling is finished. Still coupled, deliberately, pending a founder call:
- `app_refresh_zip`: `data_quality = (_nd+_nf+_nc)>0` and `indexable = … and (_ndp>0 or _nfc>=3)`
  — `_nf`/`_nfc` are EPA. **766 ZIPs are `pass` only because of EPA facilities; 1,004 are
  `indexable` with zero development records.**
- `app_coverage_states`: `facilities_only` is a CORE coverage state and CI pins it to `⇒ pass`.
- One `sites` jsonb still carries both planes (blocks "removable without a schema migration").
- ~~`Promise.all([devSites, facilitySites])` keeps EPA's 6-step radius back-off on the critical
  path.~~ ✅ **UNIT 4 IS MERGED AND DEPLOYED (v249, see below): the FRS ladder is CAPPED at
  45s+grace, not taken off the write.** The join still waits for both planes — a BOUND, not
  independence — until Unit 3 splits `sites`.

**Fixing these moves ~1,000 pages out of `indexable` — a truthfulness correction, but a visible
sitemap/robots delta. It is a founder decision, not autonomous work under the §3 standing grant.**

⛔ **DECIDED 2026-09-27 — THE FOUNDER REJECTED IT. EPA-only ZIPs STAY INDEXABLE.** Verbatim:
*"Do not unlist ~1,005 map pages just because they have plants and no new construction.
'Nothing is being built' is a valid answer. Those pages stay listed. This was the old Unit 1
idea; it is rejected."* The `_nfc >= 3` limb of `indexable` stays. Checked live the same day:
`app_refresh_zip` still carries it and none of Unit 1's markers; 11,696 of 12,722 ZIPs are
indexable. **Do not re-propose "EPA presence manufactures completeness" as a reason to
unlist a page** — a ZIP with regulated facilities and no new construction is an honest,
useful page, and its answer is "nothing is being built".
Full inventory + rule-by-rule verdict: `docs/epa-regulatory-decoupling-audit-2026-09-07.md`.

### ⛔ PHASE 2 · UNIT 1 IS REJECTED (founder, 2026-09-27) — built and parked 2026-09-07, never applied
The parked SQL now raises `PHASE 2 UNIT 1 IS REJECTED` as its first executable statement, so
running it changes nothing (pinned by checks 0/0b in its test; weakening the raise fails
them). The record below is kept as the dated receipt of what was proposed.
SQL of record `docs/epa-decouple-phase2-unit1-core-completion-markers.sql` (executable, atomic,
**not applied**), pinned by `test/epa-phase2-core-markers.test.mjs` (41 assertions, proven
load-bearing by six mutations). Production still stamps the old expressions; the sitemap,
robots and coverage states are untouched. Full record: audit §14.

- 🔑 **THE AUDIT'S OWN §10.2 RECOMMENDATION IS WRONG ON ITS `data_quality` HALF — do not
  implement it.** `data_quality` is not only a completeness claim, it is the **layout gate** in
  `lib/community-page.js` (`if (status !== 'pass')`), and the non-pass branch renders neither
  Development nor the *"Regulated facilities nearby"* section. Dropping `_nf` there would stop
  **766** pages rendering **real, sourced EPA facility records they hold today** and replace them
  with *"Coverage for this ZIP is being wired."* A page with public records claiming it has none
  is the same dishonesty this workstream exists to remove, reached from the other direction.
  **Unit 1 therefore leaves `data_quality` alone** and gives core its own EPA-free markers —
  `core_project_scan_status` (`not_scanned` · `projects_found` · `no_qualifying_projects_found`)
  and `core_records_present`, both computed from `_has_report`/`_nd`/`_nc` only.
- **What Unit 1 changes is `indexable`, and only `indexable`:**
  `((_nd+_nf+_nc)>0 and (_ndp > 0 or _nfc >= 3))` → `((_nd+_nc)>0 and _ndp > 0)`.
  Stored-stamp measurement: **11,704 → 10,699, −1,005, sole cause the `_nfc >= 3` limb on
  1,005 of 1,005, 0 pages newly advertised**, all 1,005 carrying a `development_reports` row.
  *(The "1,004" above was an estimate; −1,005 is exact.)*
- ⚠️ **NAME THE INSTRUMENT WITH THE NUMBER — two correct readings disagree by 463.** The 766
  comes from the STORED stamps (`component_scores`, one self-consistent row read). Recomputing
  the same question live from `app_projects`/`app_changes` returns **303**, and again later
  something else, because `app_changes` is deleted and reinserted per ZIP refresh and `_ndp` is
  stricter than `_nd`. The stamped read is the stable one.
- 🔑 **`_nd`, NOT `_ndp`, decides the scan status.** A ZIP with area-scope development records
  HAS projects — it just has none precise enough to pin. `no_qualifying_projects_found` there
  would be a §11 false negative; pin-precision is `indexable`'s question, not completeness's.
- **Community / Alerts pages are unaffected.** Their robots and sitemap entries come from
  **Rule F** at build time; `gen_zip_pages.py` fetches `indexable` and never reads it. The
  −1,005 is entirely Map 1 / development pages, which stay real, reachable and fully rendered.
- **Unit order is forced:** doing §3's `data_quality` half first would break the CI pin
  `legacy: populated/facilities_only => pass` (`scripts/verify-coverage-state.mjs:64`) by
  construction. Unit 1 leaves that pin true; reworking `facilities_only` is Unit 2, the
  `sites` split Unit 3, and taking EPA off `Promise.all` Unit 4.
- **Six comment sites describe the CURRENT rule and are deliberately untouched** until the
  apply, or the repo would document behaviour that does not exist yet: `gen_sitemap.py:6` and
  `:124`, `verify-development.mjs:140`, `gen_zip_pages.py:383`, `homesignalmap.html:1089`,
  `lib/community-page.js:70`.
- 🔑 **`_nc` IS CIVIC-ONLY BY ORDERING, NOT BY A FILTER — so a BACKFILL needs the filter the
  function never did.** `app_refresh_zip` deletes the ZIP's `app_changes` rows, inserts the
  civic ones, counts `_nc` at line 264, and inserts Local News at line 288. A backfill runs long
  after that ordering has passed. Measured: without `category <> 'Local News'`, **630 of 12,722
  ZIPs** would have been stamped `core_records_present = true` on Local News alone (12,308 vs
  the correct 11,678) — the 2026-08-02 "news is content, not coverage" defect reintroduced in a
  brand-new column. The corrected figure reconciles exactly with Unit 2's partition
  (11,678 + 766 + 278 = 12,722). Invariant `(e0)` raises if any row claims core records on news
  alone.
- ⚠️ **A PIN THAT NAMES THE STRING IT FORBIDS CANNOT ALSO SEARCH THE WHOLE FILE FOR IT.** The
  first pin for the above passed with the filter deleted, because the invariant mentions the
  same string in order to forbid it. Only the narrower pin failed, which is what exposed it —
  **scope a structural pin to the statement it is about.**
- 📌 **OPEN, deliberately unresolved: the area-scope shape.** Test case 4 models `{nd:3, ndp:0}`;
  production's area-scope population is `{nd:0, nc:N}` (an area-scope record materializes as an
  `app_changes` notice, never a development `app_projects` row), so such a ZIP reports
  `no_qualifying_projects_found` while `core_records_present` is true. Recorded as a printed
  SKIP in the test; **no new definition of `projects_found` was spliced.** Founder product call.

### ✅ PHASE 2 · UNIT 2 IS APPLIED (2026-09-07) — `facilities_only` has LEFT the CORE enum
Migration `20260907200252 epa_decouple_phase2_unit2_coverage_state_split_from_d25efff`, applied
from `docs/epa-decouple-phase2-unit2-coverage-state-split.sql` at `main` `d25efff`. DDL of
record `docs/coverage-state-model.sql` updated in the same change. Pinned by
`test/epa-phase2-coverage-state-split.test.mjs` (53 assertions). **Independent of Unit 1, which
is still PARKED.** Full record: audit §15.

- **Live after apply** (measured, not recalled): view md5 `20df44e40d53699183aadd4d8dbe3e8e` →
  `a2fda9feca0bcc3d0ca412cd9b54b2b8`; `security_invoker=true` intact; `facilities_only` absent
  from `pg_get_viewdef`; `anon`/`authenticated` select intact; columns APPENDED —
  `… news_items, regulatory_overlay_state, facilities_refreshed_at, facilities_unavailable`.
  The six keyed probe ZIPs read exactly as expected (01001/01002 `populated`+`overlay_records`;
  03224/03268 `honestly_empty`+`overlay_records`, `data_quality` `pass`; 01034/02543
  `honestly_empty`+`overlay_unknown`).
- 🔑 **A MIGRATION WHOSE VERIFICATION CANNOT RUN IS NOT VERIFIED — IT IS ONLY LONG.** The first
  Unit 2 file ran FIVE unfiltered aggregates over this view and could never finish, so it was
  reviewed, mutation-tested, byte-fidelity-checked and **never once executed**. `EXPLAIN` proved
  the plan CORRECT (index scans on both laterals) at cost **9,334,858**: 12,722 ZIPs × ~622
  `app_projects` rows ≈ **7.9M index+heap reads PER PASS** against a **3,214,081**-row table.
  One pass >60s warm; the slice `zip < '15000'` alone >50s; five passes >300s, past the DB's own
  **120s** `statement_timeout` — not merely past a client cap. **Do not put an unfiltered
  aggregate over `app_coverage_states` inside a migration.** #1116 replaced them with six KEYED
  probes (49 ms) plus catalog reads; pin `14f` forbids the general shape, not just the old line.
- ⚠️ **`honestly_empty` NO LONGER IMPLIES `coverage_coming`.** A core-empty ZIP whose overlay
  holds records is legitimately `data_quality = 'pass'` — `data_quality` still counts EPA
  because it is the LAYOUT gate (Unit 1 leaves it alone). `scripts/verify-coverage-state.mjs`
  already states the composed pair.

- **The defect:** `app_coverage_states.coverage_state`'s fifth branch is
  `WHEN fac_markers > 0 THEN 'facilities_only'`, so a ZIP whose CORE plane is genuinely empty
  is reported as `facilities_only` **because EPA has records for it** — rule #1 in the
  presence direction, and rule #11 outright (delete the overlay and a core enum value goes
  with it). The health ladder above it is already core-correct: Phase 1B gave the overlay its
  own clock, so `refreshed_at` is core-only.
- **The split:** `coverage_state` keeps `populated | honestly_empty | unsupported_source |
  failed_ingest | temporarily_unavailable | stale_data`; a new `regulatory_overlay_state`
  carries `overlay_records | overlay_empty | overlay_unknown | overlay_unsupported` with
  `facilities_refreshed_at` and `facilities_unavailable` beside it. `create or replace view`,
  columns APPENDED, so no grant or dependent is lost.
- 🔑 **`overlay_unknown` EXISTS BECAUSE "WE COULD NOT READ EPA" AND "EPA HAS NOTHING" ARE
  DIFFERENT FACTS** — the same rule Phase 1B applied to `counts.facilities`, now applied to
  the state.
- 🔑 **ONE RENDERED SENTENCE CHANGES, ON UP TO 226 PAGES, AND IT IS A CORRECTION.** The
  honest-empty copy claims *"We checked … the EPA facility registry … and found no qualifying
  records yet."* Measured: of the 278 ZIPs empty on both planes, **226 carry
  `facilities_unavailable = true`** (1,197 ZIPs carry it overall) — the read was REFUSED, so
  they assert a verified absence they never verified. The sentence is now gated on the overlay
  agreeing; those pages fall through to the existing *"Coverage for this ZIP is being wired"*
  copy. A dedicated "could not reach the EPA registry" sentence is a founder copy decision and
  was deliberately not invented.
- **The 766 keep their banner, in the same words.** `lib/community-page.js` re-keys it on the
  composition (`honestly_empty` + `overlay_records`) **while still accepting `facilities_only`**.
- ⚠️ **EVERY READER MUST SURVIVE BOTH SHAPES, AND `select('*')` IS LOAD-BEARING, NOT LAZY.**
  Naming a column PostgREST does not have 400s the whole request, and both readers swallow
  that into a null — a named column list would silently blank the coverage copy AND the
  `data-coverage-state` attribute between the code shipping and the migration landing.
  Likewise `scripts/verify-coverage-state.mjs` normalizes both shapes: deleting
  `facilities_only` from a `VALID` set there would have turned that DAILY job red on merge,
  days before the change it describes.
- **The SQL fails closed on a VACUOUS split** — keyed to 03224 since #1116; if that ZIP is not
  core-empty-with-overlay-records it raises rather than reporting success over nothing.
- ✅ **`docs/coverage-state-model.sql` was updated in the same change as the apply.** Unit 1's
  six comment sites are deliberately still untouched — Unit 1 is not applied.
- 📌 **OBSERVED WHILE MEASURING, NOT ACTED ON, NOT EPA'S FAULT: 3,575 of 12,722
  `development_reports` rows are older than 72 h** and 580 sit in the `failed_ingest` shape,
  so `verify-coverage-state`'s "zero unintentionally STALE ZIPs" assertion is failing in
  production. Both crons are `active` and the newest core write is minutes old — this is
  rolling-refresh THROUGHPUT against a 12,722-ZIP corpus, and Phase 1B made core writes more
  frequent, not less. Separate work; do not re-derive it.
  - ⚠️ **CORRECTED 2026-09-15 — THE SECOND HALF OF THAT SENTENCE IS WRONG, AND THE WAY IT WAS
    WRONG IS THE LESSON. `verify-coverage-state` IS NOT FAILING AN ASSERTION; IT HAS NOT RUN
    ONE.** The stale-row COUNT stands (it is a dated measurement and is left as written). What
    does not stand is "the assertion is failing": the job dies on its FIRST read, before any
    invariant is evaluated. Measured — `app_coverage_states` LEFT JOINs a per-ZIP LATERAL
    aggregate over `app_projects` (3.19M rows / 2.9 GB) whose visibility map is **0.1% set**
    (`relallvisible` 210 of `relpages` 370,510), so it cannot go index-only despite
    `app_projects_zip_kind_date_idx (zip, record_kind, …)` covering it, and pays ~144 random
    heap fetches per ZIP. `EXPLAIN ANALYZE` on one 1000-row page: **55.6 s cold, 33.1 s warm**
    (86,678 page reads even warm). The `anon` role carries **`statement_timeout = 3s`**
    (`pg_db_role_setting`), so Postgres logs `canceling statement due to statement timeout`
    and PostgREST returns **500** in ~3 s.
  - 🔑 **THE INSTRUMENT IS WHY THE RECORD WAS WRONG, not carelessness in reading it.** The
    reader threw `REST <path> -> 500` and **discarded the response body**, where PostgREST had
    put SQLSTATE `57014` and the message naming the timeout. A read failure and an assertion
    failure produced the same shape of red, so the plausible one got written down. Fixed: the
    body is surfaced, `57014` drives an adaptive page ladder, and a read failure now prints
    `INFRASTRUCTURE:` plus "NOTHING WAS VERIFIED". **A verifier that cannot say which half
    broke will have its failures misfiled, and the misfiling is invisible.**
  - ⚠️ **A SMALLER CONSTANT PAGE SIZE DOES NOT FIX IT — page cost varies ~17x across the ZIP
    range.** A 50-row page measured **206 ms** at the range start and **3,516 ms** at
    `zip > '40000'` (dense ZIPs carry 275 `app_projects` rows against 127), so any fixed size
    is simultaneously too slow for one end and wasteful at the other. The reader uses the
    `verify-development` ladder (halve on failure, floor 1, recover after clean pages).
  - 📌 **THE DURABLE FIX IS DATABASE-SIDE AND IS DELIBERATELY NOT BUNDLED — it is a founder
    call.** Setting the visibility map (a `VACUUM` on `app_projects`, plus autovacuum tuning
    so it stays set against the `*/2` refresh churn) makes that lateral an index-only scan and
    takes the whole read back to roughly its historical ~1 min. Until then the job is bounded
    at 30 minutes rather than 15 and runs ~19 min (measured — the ladder pays 3 s for each page
    that trips the cap before halving, so it is slower than the ~7 min the raw per-ZIP cost
    predicts). **Do not read the raised bound as the fix.**
  - ✅ **RESOLVED, AND THE ORIGINAL CLAIM TURNS OUT TO BE RIGHT — say both halves.** First full
    run after the repair (`35001393633`, 18m50s, all 12,722 ZIPs): **every structural invariant
    PASSES** — validity on both planes, no duplicate ZIPs, all five impossible-combination
    checks, planes independent (**741** core-empty-with-overlay-records ZIPs), all three legacy
    `data_quality` rules, news-is-not-coverage (9,430 ZIPs carry Local News, 194 carry news and
    nothing else), full-universe classification, no coordinate-bearing `app_changes`,
    determinism 3/3, and 22/22 desktop+mobile render checks. **2 fail, and they are REAL:**
    `zero FAILED materializations` (19350, 19390, 19701, 19702, 19703 — `failed_ingest`) and
    `zero unintentionally STALE ZIPs` (05001, 10460, 11420, 19013, 19317). Plus **167** ZIPs
    inside the designed 7-day transient hold, which is INFO, not failure.
    ⚠️ **So the sentence this block corrects was right about WHICH assertion and wrong about
    WHY — and could not have known either.** It was inferred from a 500 that never reached an
    assertion; being correct by inference is not the same as being measured, and the two are
    indistinguishable in the record until someone makes the instrument run. The stale-ZIP
    failure is the rolling-refresh throughput item already logged above — still separate work,
    now with a working detector behind it.
  - ✅ **CORRECTED AND FIXED 2026-09-15 — THE STALE-ZIP FAILURE WAS NOT THROUGHPUT. IT WAS THE
    CLASSIFICATION BOUNDARY, AND THE SCHEDULER WAS HEALTHY THE WHOLE TIME.** The line above
    hands the stale-ZIP failure off as "the rolling-refresh throughput item" — that attribution
    is wrong, and it is the third time in this block that a plausible cause was recorded ahead
    of a measured one. SQL of record: `docs/coverage-state-recent-attempt-window.sql`; migration
    `coverage_state_recent_attempt_window_72h`; pinned by
    `test/coverage-state-attempt-window.test.mjs` (36 assertions, proven load-bearing by six
    mutations measured on EXIT CODE).
    - **The ladder's `failed_ingest` and `temporarily_unavailable` branches both required an
      attempt within 48h** to mean "still being actively retried"; anything else fell through to
      `stale_data`, which asserts there is **no recent failed-attempt evidence**. 48h was right
      for the scheduler the ladder was written against — 250 rows/tick every 15 min, a ~16.7h
      sweep against a 24h SLA (`docs/dev-reports-rolling-refresh.sql`), so 48h was ~2x it.
      **The scheduler changed and the classification did not follow.** Measured from `cron.job`
      jobid 14: `*/2 * * * *` → `dev_refresh_tick(8, 20)` = 8 × 30 = **240 attempts/hour** ⇒
      **12,722 / 240 = 53.0h per sweep**. 53.0h > 48h, so for ~5 hours of every sweep an
      on-schedule ZIP has no attempt inside the window and is named `stale_data`.
    - 🔑 **THE BAND IS WHAT PROVES IT, AND IT IS WHY "THROUGHPUT" WAS THE WRONG READ.** Measured
      before the change: `never_attempted` **0**, attempted ≤24h **5,760**, ≤48h **11,520**,
      oldest attempt **53.03h** — a perfectly uniform 240/hr sweep reaching every ZIP. All **25**
      `stale_data` ZIPs sat in a **48.00h..51.94h** band with **ZERO outside it**, and **25 of 25**
      carried `last_refresh_attempt_at > refreshed_at`, i.e. every one HAD the retry evidence the
      state denies. `temporarily_unavailable` (164) and `failed_ingest` (94) both topped out at
      ~47.9h, pressed against the same ceiling — one population crossing a boundary as the sweep
      hand goes round. A throughput fix would have chased a sweep that was already on schedule.
    - **The correction is two constants, 48h → 72h, in those two branches and nothing else.** The
      72h/7d `refreshed_at` thresholds, the content branches, the overlay plane, the column list
      and the grants are untouched (column order and both grants re-verified after the apply;
      `security_invoker=true` intact, owner `postgres`, view md5 `7bf6e8ae…` → `902d707d…`).
      72h must exceed 53.0h or the defect persists by construction, and leaves ~19h for retry
      interleaving and jitter.
    - ⚠️ **IT DOES NOT WEAKEN VERIFICATION — IT SHARPENS IT, and the 3 are the proof.** Exactly
      25 rows changed state: **22 → `temporarily_unavailable`** (last success 4.18..6.43d, inside
      the designed self-releasing 7-day hold) and **3 → `failed_ingest`** (last success
      **19.21..23.54d**). The 7-day bound is measured from `refreshed_at` and is untouched, so it
      remains the backstop — nothing broken can hide. Those 3 had been failing for 19–23 days
      while being retried, buried among 22 false positives the boundary itself manufactured. The
      instrument went from **25 findings of which 0 were real to 3 of which 3 are real**. After:
      `stale_data` **0** · `temporarily_unavailable` 187 · `failed_ingest` 97, and **97 of 97**
      genuinely carry a last success older than 7d.
    - **Of the five ZIPs named above as STALE, only 10460 and 11420 are attributable to this
      change** (attempt 51.67h / 51.40h — outside 48h, inside 72h, success 6.43d / 6.42d → now
      `temporarily_unavailable`). 05001 was genuinely refreshed (success 0.03d → `populated`);
      19013 and 19317 happen to sit at 0.6h / 0.17h since their last attempt, so they read
      `temporarily_unavailable` under either window at this instant. **The five `failed_ingest`
      ZIPs (19350, 19390, 19701, 19702, 19703) were NOT rescued** and still fail — all five carry
      a last success of 7.33–11.63 days. That is the correct outcome: the noise cleared, the real
      signal did not.
    - **RESIDENT-VISIBLE SURFACE: NONE, measured rather than assumed.** `lib/community-page.js:97`
      renders `stale_data`, `temporarily_unavailable` and `failed_ingest` through **ONE** banner
      whose text is derived from `refreshed_at` ("Records on this page were last verified N days
      ago"), never from which of the three it is — and all 25 rows are inside that group before
      AND after, so the copy is byte-identical on all 25 pages. `lib/coverage-copy.js` does not
      read `coverage_state` at all ("THE GATE IS LIVE CONTENT"). The `data_quality` layout gate is
      untouched. What changes is the `data-coverage-state` attribute on 25 pages, an instrument.
    - 🔒 **THE COUPLING IS NOW ENFORCED, NOT COMMENTED — that is the durable half.** The defect
      was a constant that silently stopped matching the scheduler, so "keep these in sync" as a
      comment is precisely what already failed. Migration invariant **(d)** computes the implied
      sweep from the live `cron.job` row (`zips / (batch × fires_per_hour)`) and RAISES if the
      window is shorter; `scripts/verify-coverage-state.mjs` asserts the window against the
      **observed** sweep daily, from rows it already fetches, so the next cadence change fails
      loudly **naming the scheduler** instead of relabelling healthy ZIPs one page at a time. A
      `stale_data` failure now also prints the attempt-age band and the retried count, because a
      genuine abandonment and this boundary defect are otherwise indistinguishable in the log —
      which is the whole reason this was misfiled as throughput for a week. The cron read is
      wrapped so a permissions error warns rather than rolling back a correct view, and an
      unevaluated check says `NOT EVALUATED` rather than passing silently.
    - ⚠️ **NOT FIXED, AND DELIBERATELY SEPARATE: the sweep is 53h against a design that called
      for ≤24h.** The cron carries `dev_refresh_tick(8, 20)` where the shipped design was 250/tick
      every 15 min. Whether 240/hr is the intended cadence is a founder question (it may well be a
      deliberate cost control — cf. the ingest repo's Actions-budget cuts). This change makes the
      classification honest about the scheduler that actually exists; it does not speed it up, and
      the new invariants will fail loudly if the two diverge again.
- 🔒 **`create or replace view` DROPS reloptions — MEASURED, not recalled, and it is a
  privilege escalation.** The live view carries `security_invoker=true` and is owned by
  `postgres`. Probe on this database: create WITH the option → `security_invoker=true`; bare
  `create or replace view` WITHOUT it → **`(none)`**. So the first draft of the Unit 2 file
  would have turned an anon-readable view into one running with the OWNER's rights, bypassing
  RLS on `app_community_meta`, `development_reports`, `app_projects` and `app_changes` — the
  `page_cache` posture, arrived at by omission, with nothing in the SQL reporting it. **Always
  restate `with (security_invoker = true)` on a replace**, schema-qualify every source relation
  so `search_path` cannot re-point it, and assert `'security_invoker=true' = any (c.reloptions)`
  after the replace.
- ⚠️ **A `pg_get_viewdef` SLICE MUST NOT DEPEND ON KEYWORD CASING.** `position('CASE' in def)`
  returns the wrong substring the day the renderer changes case, and an EPA term inside the
  isolated ladder then goes unseen — a guard that stops guarding without failing. Lower the
  haystack once and keep every needle lower case.
- ⚠️ **A SAMPLER MUST USE THE PAGE'S OWN CONDITION, NEVER ITS COMPLEMENT.** The verifier picked
  the honest-empty page with `overlay !== 'overlay_records'`, which also admits
  `overlay_unknown` — where the page deliberately suppresses that sentence. It would have
  asserted copy the page is right not to show and turned the DAILY job red on a correction. The
  complement is still correct in the LEGACY `data_quality` rule (both empty and unknown are
  `coverage_coming`), so the pin forbidding it is scoped to the sampler, not the file.
  The `overlay_unknown` sample is gated on `SPLIT_LIVE` and names its skip reason.


### ✅ PHASE 2 · UNIT 4 IS MERGED AND DEPLOYED — v249 (2026-09-07) — code, no SQL
`Promise.all([devSites(...), facilitySites(...)])` at both call sites in
`supabase/functions/get-address-report/index.ts` is replaced by `sources/planes.ts::resolvePlanes`,
which runs the two planes concurrently under **separate, capped deadlines, then still waits for
both** (`max(core, overlay+grace)` — a bound, not independence). Pinned by
`test/epa-plane-deadlines.test.mjs` (44 assertions, including a composition grep of both call
sites and a pin that the overlay is handed the same instant the outer guard is derived from,
proven load-bearing by mutation). **Units 1 and 3 are untouched; `data_quality`,
`indexable`, `coverage_state`, the crons and N5 are untouched.**

- 🔑 **UNIT 4 NEEDED NO SQL, AND THAT IS THE FINDING — NOT AN OMISSION.** A deadline miss is
  routed into the refusal path a 429 already takes: `epa.ok:false`, which is the **single**
  field `public.dev_epa_write_refused()` reads (`not (… and coalesce((_j->'epa'->>'ok')::boolean,
  true))`). So a timed-out EPA read already preserves the stored facility sites and count, holds
  `facilities_refreshed_at`, stamps `facilities_unavailable = true`, and renders as
  `overlay_unknown` — with **zero** DB change. `reason` is observability only; grepped, and
  nothing anywhere switches on its value, so adding `"deadline"` to the union is additive.
  **Inventing a new state would have been the defect.**
- **The asymmetry is the design, and it is asserted in both directions.** CORE miss → **THROW**
  (`CoreDeadlineError`), because a partial core written as complete is fabrication by omission and
  the refresh layer already keeps the previous cached row on a failed report — the same contract
  `devSites`' paginated read already has. OVERLAY miss → the unavailable value, **never** a throw,
  so EPA can no longer fail a core report either.
- ⚠️ **THE UNBOUNDED SHAPE IS MIXED, NOT A PURE HANG — the first version of the test was wrong
  and the code corrected it.** Three transient failures at ONE radius already return early (the
  2026-08-27 "a transient failure must not shrink the search area" rule), so a pure hang was
  never the 18-attempt case. The real worst case INTERLEAVES two slow transients with a fast
  process-limit refusal, which breaks to the next smaller radius and RESETS the transient counter.
  Measured on the shipped module with an injected clock: **18 attempts / 360,000 ms undeadlined**,
  against a stop near the 45 s budget with one. That control is what makes the bounded number
  mean something — a bounded run and a run that was never long look identical without it.
- **`OVERLAY_DEADLINE_MS` (45 s) is deliberately ABOVE `FRS_ATTEMPT_TIMEOUT_MS` (30 s).** A budget
  under one full attempt would cut off slow-but-SUCCESSFUL reads and manufacture
  `overlay_unknown` out of healthy ones — losing real facility records, which is the same harm as
  a false zero reached from the other side. Pinned: a 29 s successful read still succeeds.
  `CORE_DEADLINE_MS` (60 s) is the longer *budget*. Overlay routinely outlives core *completion*
  (core is hundreds of ms); the join duration is `max` of the two races, not their sum.
- ⚠️ **THE JOIN IS A BOUND, NOT INDEPENDENCE.** Both planes start together and the caller still
  waits for the overlay up to 45 s + 2 s grace. Until Unit 3 splits `sites`, the report cannot be
  written without an overlay verdict. What Unit 4 removes is the unbounded 18×30 s FRS ladder and
  an overlay throw failing the core report. A miss is the existing 429 refusal path.
- ⚠️ **ECHO / CWA ENRICHMENT IS STILL ON THE PATH AFTER FRS, AND IS OUT OF SCOPE.**
  `echoEnrich` + `cwaPermitEnrich` are two sequential 25 s pairs. On a deadline miss `fac` is
  empty and both no-op. On a slow-but-successful FRS read they can still add EPA.gov I/O after
  the 45 s budget. Do not fold them into this unit.
- **The deadline is an ABSOLUTE instant, enforced twice from ONE budget.** `resolvePlanes` computes
  `overlayDeadlineAt = now + overlayMs` and hands it to the overlay; the outer hard stop is
  `overlayMs + OVERLAY_GRACE_MS` on the same clock. Pinned by §3i (the handed instant) plus §3a
  (the outer wait). A mutation that hands `now + overlayMs*10` while leaving the outer timer
  alone was previously survivable — the ladder tests never received the join's value. With no
  `deadlineAt` the ladder is byte-for-byte its previous self — ONE code path, asserted, so the
  deadlined and undeadlined ladders cannot diverge.
- ✅ **DEPLOYED — `get-address-report` v248 → v249**, squash `6558112` (#1120), shipped by
  `deploy-edge-functions.yml` run `34164020261` on `f3002e3`. The Supabase CLI bundles the
  MULTI-FILE source on the runner, so **`dist/get-address-report.bundle.mjs` was never involved
  and is still stale from `9c52841`** — the ~30 KB MCP inline-bundle ceiling does not apply to
  this path. ⚠️ **That workflow has no ref/SHA guard: it always ships whatever `main` is.** It ran
  on `f3002e3` (#1119 had merged on top), not on the merge commit — safe only because the
  edge-function tree hash is identical at both (`776c463c…`), which was checked, not assumed.
  The deployed artifact was then read back and greps clean: `resolvePlanes` at both call sites
  with `deadlineAt`, `facilitiesUnavailable` → `ok:false`, the cooperative stop, `Math.min(
  FRS_ATTEMPT_TIMEOUT_MS, remaining)`, 45_000/60_000/30000 — and the only `Promise.all([devSites`
  left is inside a comment quoting what it replaced.
- 🔑 **THE OVERLAY-MISS OUTCOME IS PRODUCTION-PROVEN ON v249; THE 45s CAP ITSELF IS NOT — say
  which.** A batch of 6 facility-dense ZIPs fired concurrently drove **2 of 6 into the refusal
  path live**: 59044 and 48186 returned `epa.ok:false, reason:"transient", attempts:3,
  radius_used:null, counts.facilities:0` — **with HTTP 200 and core records present**
  (proposed 1 / approved 1, development 1). Not an empty core, not a failed report. The payload's
  zero was then fed to the REAL predicate: `public.dev_epa_write_refused(true, <payload>, …)` →
  **true** on both, stored `counts.facilities` still **40**, `facilities_unavailable` **true**.
  Re-fired a minute later both read `ok:true` with 40 back — preserve, hold unknown, recover.
  ⛔ **`reason:"deadline"` never fired, so the 45s cap was NOT exercised in production.** FRS
  refused FAST (3 transients at one radius → the 2026-08-27 early return), it did not hang slow;
  the three bracketed calls all returned inside a 15s client timeout, which times the FAST path
  and bounds nothing about a hang. **The cap is evidenced by the deployed source plus
  `test/epa-plane-deadlines.test.mjs` §7/§8 under an injected clock — there is no production
  receipt for it and none can be manufactured without an inject the engine does not have.**
  ⚠️ **The 84302 happy-path smoke (200 / ok:true / radius 3 / 23 facilities) proves the change is
  INERT when EPA is healthy. It is not, and was never, evidence of the bound.**
- ⚠️ **THE PROBE INSTRUMENT FAILED TWICE BEFORE IT WORKED, AND BOTH ARE REUSABLE LESSONS.**
  (a) **Not every canonical ZIP is pinned in `ZCTA_CENTROIDS`** — 8 dense ZIPs returned
  `422 no pinned centroid for ZIP <zip>; pass {zip,lat,lng}` in 0.0s. Drive centroids from
  `development_reports.home_lat/home_lng`, never assume the pin. (b) **12 concurrent requests on
  ZIPs carrying ~19,000 development records each COLLAPSED pg_net**: `net._http_response` emptied
  to 0 rows and request ids reset to 11, losing that batch entirely. Choose probe ZIPs by
  FACILITY density (what stresses FRS), never by record count (what only inflates the payload).
  (c) **`net._http_response.created` is NOT a response-arrival clock** — every delta read exactly
  0.0s. Bracket wall time with `timeout_milliseconds` instead.
- ⚠️ **A MUTATION HARNESS THAT COUNTS `FAIL` LINES CANNOT SEE A CRASH.** One mutation (letting an
  overlay rejection propagate) reported **0 FAIL lines** and looked survivable; it was aborting the
  run at §4 on Node's unhandled-rejection default, before printing anything. **Measure a mutation
  on the EXIT CODE.** The test now pre-attaches a catch so that regression prints four named
  failures instead of a stack trace — a crash hides every later section.
- ⚠️ **A SUITE THAT NEVER READS `index.ts` CANNOT SEE A CALL-SITE REVERT.** Replacing both
  `resolvePlanes` joins with `Promise.all([devSites, facilitySites])` left every helper assertion
  green (measured). §0 now greps the two call sites. **The composition is the load-bearing pin.**
- ⚠️ **DO NOT READ THE `verify` BADGE AS A TYPE-CHECK.** `verify-edge-function` is pre-existing
  dead (last changed on `main` in #1060): `git fetch --depth=1 origin main` then
  `git diff origin/main...HEAD … || true` yields an empty diff when there is no merge base, and
  the location regex cannot match Deno's ANSI-coloured `at file://` lines. Measured: 16 real
  `deno check` errors, gate printed "0 error location(s)" and PASS. Zero of those 16 are in
  `planes.ts` / `epa-frs.ts`. Repairing the gate is a **separate session**. Under a working gate
  this PR would go red: the pre-existing `SupabaseClient` never-generic moved onto the new
  `devSites(...)` lines. Do not repair the gate inside Unit 4.


### Status
- 🟢 **THE PLACE CONTEXT MAP NOW FITS ITS IFRAME — the filter panel could be SCROLLED out of
  the frame by a zoom click** (browser-measured 2026-09-15; founder-reported from a live ZIP
  page, `community.html?zip=78617`). A resident clicked the embedded map's zoom control and
  the STATUS / PROJECT TYPE / REGULATORY panel vanished. **Nothing hid it and no filter state
  changed — the embed DOCUMENT scrolled.**
  - 🔑 **TWO CORRECT NUMBERS WERE WRONG TOGETHER, which is why no structural pin could have
    caught it.** `.map-frame` is a hard **600px** and the panel measures **288px** at desktop
    widths (**412px** at 390px wide), so the embed document stood **957px tall inside a 520px
    iframe — 437px of overflow, on every embed, at every width**. The panel sits ABOVE the
    map, so the panel was the half that left. Leaflet focuses its own container on any
    interaction, the browser scrolls that 600px container into view, and **scrollTop went
    0 → 343 — exactly `.map-frame`'s offset**. Zoom-OUT did not restore it and the next click
    re-hid it, so the controls read as gone. A wheel-up over the map did scroll it back
    (`scrollWheelZoom:false`), which is the only reason it was recoverable at all.
  - **The fix is geometric and embed-scoped:** in `.hs-embed` the card is a flex column one
    frame tall and `.map-frame` takes what the panel does not, so there is no overflow and
    nothing to scroll; where the panel genuinely does not fit (narrow widths) it scrolls
    **inside its own box** under a 45dvh ceiling. **The panel is never hidden** —
    `test/place-context-map.test.mjs` pins that, and it is a founder decision. Both hosts'
    iframes went `clamp(320px,58vw,520px)` → **`clamp(560px,58vw,720px)`**
    (`lib/community-page.js`, `property.html`), so the map gets 363px at desktop / 252px on a
    phone instead of 217px / 78px.
  - ⚖️ **SUPERSEDED FOR THE ZIP HOST, 2026-10-02 (founder: "a map should be on this page …
    at the top and small but you can click on View Development Map … to expand to full map
    development page").** The ZIP page map is now shown to EVERY visitor, signed in or not,
    at development.html's preview size `clamp(300px,42vw,400px)`, with "View full Development
    Map →" (`#zipMapFull`) under it on the parent. This reverses the 2026-09-10 A-022 posture
    that kept the map signed-in only (#1141 closed); ZIP health keeps that gate. The map fits
    the small frame the same way development.html's does: the panel scrolls inside its own
    box and the map keeps its 160px minimum, measured at 868x400 and 358x300 (fits-frame §1,
    §2h, §4c–4e). `property.html` keeps its 560px floor (§4a). A signed-out visitor sees the
    pins and controls but not the ZIP outline, because `public.app_zcta_boundary` is still
    not granted to anon (`docs/app-zcta-boundary.sql`); changing that grant is a separate
    database decision. Pinned by `test/zip-map-preview.browser.test.mjs`.
  - **Full-page Map 1 is UNTOUCHED** — measured `.map-frame` still 600px at 1280x900, and the
    change is four `.hs-embed` rules. Pinned by `test/place-context-map-fits-frame.browser.test.mjs`
    (24 checks), proven load-bearing by three mutations: reverting the CSS reproduces the
    defect exactly (**8 fail, scrollTop=343, all three headings off-screen**), reverting the
    iframe floor to 320px fails §4a, and making the fit-frame rules GLOBAL fails §5 (the full
    page's map drops 600 → 532px) — the over-flagging direction, so the pin cannot pass a
    change that shrinks Map 1's own page.
  - ⚠️ **OBSERVED, NOT CHANGED: the FULL page scroll-jumps on a zoom click too** — same
    focus-scroll (scrollTop 0 → 656 at 1280x900). It is benign there (the panel stays in
    view, and a page scroll brings it back at shorter heights) and pre-existing. Not folded
    into this fix.
  - ⚠️ **The sandbox cannot reach `jodytracks.com` or jsDelivr** (egress policy 403), so every
    number here is from the repo's own browser harness against the shipped page with Leaflet
    served locally — not from production. Confirm on the real site.
- 🟢 **MAP 1 RESIDENTIAL — QUALIFICATION IS NOW TOTAL, AND SOURCE PROVENANCE CAN QUALIFY A
  RECORD** (DB-verified 2026-09-06; full receipt `docs/map1-residential-total-qualification-2026-09-06.md`).
  Corrects the four defects the independent adversarial audit proved against `48214b3`.
  - ⚠️ **THE PREVIOUS BUILD'S CLAIM "qualification = rail count = rendered population" WAS FALSE.**
    `zipAuthMergeSites` dropped report sites only at `scope='point'`, so **41,661 area-scope
    development sites — 2,288 of them Residential candidates across 90 ZIPs — reached the rails,
    `devCount` and all three map views un-qualified.** Gating the two places a site is BUILT was
    not enough because a cached report site has no `app_projects` row: the site IS the record.
    **Standing answer: the gate belongs at `render()`**, the ONE funnel every user-facing
    Residential population comes out of, plus `renderProperty()` which does not pass through it.
    A site ADAPTER (`residentialEvidenceFromSite`) reads the same three evidence fields off a
    report site so there is one contract, never a second copy. After: 1,666 routine + 340
    unresolved removed, 282 genuine developments kept, **0 bypassing**.
  - 🛑 **CORRECTED 2026-09-27: "one contract" was not true. The draw-time check dropped records
    the builder had qualified.** The adapter read the class field as `site.type_raw`. The ZIP-mode
    builder carries it as `permit_class` (a data-centre-only field), and address mode doesn't carry
    it at all. So a record qualified on its class field alone was built as Residential, then judged
    UNRESOLVED in `render()` and never drawn.
    - **Measured over all 12,722 ZIPs** (`residential-measure.yml` run `36347224473`; 12,016
      measurable, 706 not measured, 0 unavailable): **19,838 Residential projects across 54 ZIPs
      were built and not drawn.** Examples: 76227 (5,426), 75068 (4,108), 76226 (2,077). All
      18,646 `denton-county-dev-permits` records were among them.
    - **Fix (#1411):** both builders call `HS.residentialGateAtConstruction`. It records the fields
      the rule judged (`type_raw`, `name`, `registry_id`) on the site as `residential_evidence`,
      and the draw-time adapter returns that object. The rule and `permit_class` are unchanged.
    - **After the fix, nationally:** in every ZIP and slice, built = qualified by the rule on the
      full row = kept by `render()`'s check (shipped modules, not a browser). That is 49,551
      projects: proposed 4,642 · approved 35,442 · operating 9,467.
    - **Real browser, same run, on the 54 ZIPs:** the page drew 20,653 of 20,653 assigned
      projects, where the pre-fix check drew 815. The count was taken from the page's own
      Leaflet markers.
    - **Why the census missed it:** it stopped at the builder and never ran `render()`'s check.
      It now does, and fails when drawn ≠ assigned.
  - ⚖️ **FOUNDER RULING 2026-09-06 — source provenance MAY qualify a record, but only where the
    corpus is demonstrably bounded to a development class.** 8 granted, **each re-proved from its
    own production `type_raw` census** (austin-subdivision-cases, austin-site-plan-cases,
    chester-county-pa-act247-plans, delaware-county-pa-subdivisions-land-developments,
    york-county-pa-planning-subdivisions, fairfax-active-site-construction,
    seattle-land-use-permits, casa-grande-active-development-sites) — **1,930 → 12,243 qualifying
    of 12,922**. **5 REJECTED on the same evidence and they must not be "restored":**
    `dallas-specific-use-permits` (530 `type_raw` values that are USES — Videoboard 1,067, Bus
    Passenger Shelter 914, Billiard Hall 655), `slc-planning-petitions` (34 of its 44 residential
    rows are `Routine and Uncontest Home Occ`, a home-occupation licence),
    `slo-county-planning-permits` (Zoning Clearance 6,605, SolarAPP+, Vacation Rental),
    `burlington-vt-zoning-permits` (`type_raw` is a ZONING DISTRICT), `arlington-permit-applications`
    (occupancy class). A drafted **Montgomery County** family rule for worktype `CONSTRUCT` (2,041
    rows) was killed by its own sample: sheds, decks and bike sheds. **Provenance sits BELOW
    row-level routine evidence** — Fairfax's 68 real pools are still pools.
  - 🔑 **A PROJECT NAME IS NOT AN ACTIVITY, and the fix is FOUR WORDS, not a general relaxation.**
    Measured across the ten development registries, the routine words firing from `name` but not
    `type_raw` are dominated by ` addition ` (**261**, every sampled hit a subdivision NAME — in
    American plat vocabulary an "Addition" IS a subdivision) with ` tree ` a distant second (5 —
    "The Woods at Rose Tree", York's plan "Cherry Tree"). **` pool ` was deliberately NOT demoted:
    all 68 of its hits are real pools**, and demoting it would have restored the exact noise the
    rule exists to remove. The label-vs-activity split is **generated from the registry's own
    `column_map.title` column names** (`scripts/residential-name-kind.mjs`, 55 of 239 families) and
    pinned against drift by a test that re-derives it.
  - **Vocabulary + precedence:** `subdivide`/`subdivided`/`subdividing`/`resub` added from
    production text (space-delimited, so `resub` cannot match `resubmission`); unambiguous
    multi-word construction phrases now match anywhere in ACTIVITY text, not only at its head
    (Naperville's `RESIDENTIAL Single Family New Construction - Lot 168` was UNRESOLVED); and
    **strong routine evidence now outranks every development rule**, which removes the
    `DEV_ANYWHERE` leak the audit measured at 144 records.
  - 📌 **MEASURED, NOT FIXED — do not re-derive.** **4,237 multifamily records sit under another
    Type by `type_map` config, not by keyword fallback**: `nashville-building-permits-issued`
    `Building Residential - New` → **Development, 3,517 rows** (genuinely Residential) and Austin's
    `Commercial Multi Family` → Commercial, 718 (mixed-use). Correcting them is a
    Commercial/Development taxonomy change, deliberately out of the Residential unit.
  - 📌 **INGESTION FOLLOW-UP REQUIRED — 449,071 rows (35.0%)** come from families whose only
    mapped class field is a building USE/OCCUPANCY/UNIT type (Brunswick 133,241 · Sioux Falls
    81,609 · Huntsville 71,872 · San Jose 59,561 · **Loudoun 45,618, which also maps NO
    `file_date` at all and is therefore 100% undated** · Durham 35,202 · seven smaller). Whether a
    work-class column exists upstream **cannot be verified from the sandbox** (no egress to the
    source hosts), so nothing was guessed. The next operation is a field-list probe per layer, then
    a `column_map` addition — config, no code.
  - **What "one card" guarantees, stated exactly: ONE QUALIFIED SOURCE OBJECT = ONE CARD**, never
    one real-world project. Nothing merges two source records describing the same building, and
    nothing should — DeKalb's `1881` townhome development files New Construction, General Combined
    Plumbing and Electrical Combined Line separately, and only the first qualifies.
- 🟢 **PHOENIX BUILDING PERMITS wired — `phoenix-building-permits` (arcgis, registry 86 → 87);
  Maricopa development pages 40 → 97** (DB-verified 2026-07-28). The City of Phoenix Planning &
  Development Department's **own** MapServer (`maps.phoenix.gov/pub/rest/services/Public/Planning_Permit/MapServer/1`),
  70,791 rows, point geometry, spatial 3-mi ZIP scoping (no ZIP column). **Config only — no
  connector, engine or schema change.** ⚠️ **Corrects the ARIZONA WIRE PASS**, which recorded
  "Phoenix: no first-party per-record permit dataset" — true of the CKAN *catalogue*, false of
  the city; **standing answer: an empty open-data catalogue is not evidence a city publishes
  nothing — probe the city's own GIS host before recording a rejection.** Both vocabularies are
  complete and each sums to EXACTLY 70,791: **4 `PERMIT_STAT`** (DONE 42,488 → operating ·
  OPEN 28,222 → proposed · EXPR 64 + VOID 17 → excluded) and **238 `PER_TYPE_DESC`** (not the
  brief's "250+"), enumerated three agreeing ways — groupBy `n DESC`, groupBy `n ASC` (the
  Mesa/Gilbert `$limit`-truncation defence) and `returnDistinctValues` → **0 unclassified**.
  Go-live: **78 ZIP pages carry 96,352 Phoenix records**, and across every one of them
  **0 missing `record_url`, 0 missing coordinates, 0 unclassified, 0 non-`point` scope**.
  Bidirectional gate proof with live receipts: Phoenix rides **AZ/Maricopa pages ONLY**
  (78 ZIPs, cache-wide), while 85701 (Pima) and 85122 (Pinal) returned 0 through the deployed
  engine; `test/phoenix-connector.test.mjs` asserts the stronger unit fact that an
  out-of-coverage ZIP **never fetches** the layer. Prior sources unchanged (Tucson 24+26 ZIPs,
  Mesa 25, Scottsdale 13, Gilbert 9, Casa Grande 3, UDOT 104).
  ⚠️ **`recency_days` is 365, NOT the brief's 1095 — the brief's own 3.5 MB ceiling was
  measured, not assumed.** Deployed at 1095 first and measured live via `pg_net` with nothing
  persisted: 85003 **7.16 MB**/9,375 records · 85008 4.74 · 85015 4.65 · 85032 3.62 — every
  probe ZIP over the ceiling, so the named contingency could not satisfy the constraint it was
  given for. At 365 the same ZIPs land at 2.84 / 1.80 / 1.79 / 1.51 MB, and the choice is
  verified against **all 136 modelled Maricopa ZIPs** (not a sample): worst case 85006 at
  3,954 records → **3.21 MB cached, 0 of 136 rows over 3.5 MB**. The window is exact — oldest
  surviving `file_date` 2025-07-28. **Two more standing answers:** (a) **`record_url_precision:
  "none"` does not exist** — the connector's type is `"record" | "dataset"` and the
  anti-fabrication gate requires every site to carry a URL; both Phoenix per-record URL patterns
  were probed and neither discriminates (`/pdd/search/permits/<num>` renders
  `<title>P&D Online - Error</title>`; `?permitNumber=<num>` returns the same search shell as
  the bare path), so it is `dataset` precision on the city's own permit search. (b) **`use_type`
  is a CLOSED six-value vocabulary** (`lib/map.js::TYPE_EXACT`), so the brief's "Other" bucket is
  written as **`Development`** — the generic member that maps to the "Other project" circle;
  an off-vocabulary `"Other"` would miss `TYPE_EXACT` and fall through to keyword guessing.
  Self-describing values were resolved against the layer's **own `PER_TYPE` department code**
  (a live `PER_TYPE × PER_TYPE_DESC × SCOPE_DESC` crosstab): `F####` is the Fire range, and
  **63 of its 136 values are not `FP `/`FIRE`-prefixed** (DEDICATED FUNCTION MONITORING F175,
  PRE-ACTION SYSTEM F107, PRIVATE FIRE FLOW TEST F810 …). 🛑 **CORRECTED 2026-12-04 (founder):
  the fire range is NOT Civic/Public.** Fire-prevention (FP) types are a code-compliance class, not a
  subject, and all 96 stay mapped to "other project". A permit is Civic by its SUBJECT: its own title
  names a school (`HS.projectType.civicSubjectName`, opt-in `civic_subject` on this entry), or the source itself
  states a Civic/Public class (AVIATION FACILITY). Nothing else is inferred; see
  `docs/maps-go-live-governance.md` §0ab. Where the fire permit's SUBJECT is industrial (INDUSTRIAL
  OVEN, WRECKING YARDS, HIGH PILE COMBUSTIBLE STORAGE …) the subject wins, and solar PV (5,558 rows)
  is Utility, not a fire inspection.
  ⚠️ **CI status, so nobody re-investigates: `verify-development` FAILED (run 30319267075) but
  NO Phoenix page is in its failure list** — 390 lines over 165 ZIPs, the only Arizona-range
  entries being 85724 + 85745, **both Tucson/Pima**; **0 of the 136 Maricopa ZIPs failed**. It is
  pre-existing and *improving* for AZ (the pre-change run 30305825744 had **8** failing 85xxx
  ZIPs, all Tucson/Pima → now 2), with the 97→390 growth entirely in Dallas 75xxx / NV 89xxx /
  San Diego 92xxx from PRs #413-415; 385 of the 390 lines are the `counts.* !== rendered rail`
  class already red on `main` (three consecutive ~3 h failures) that `claude/verify-development-fa…`
  owns. **`verify-geocodes` was CANCELLED at 6:00:18 — GitHub's hard 6 h job cap, not a failure**
  — and had nothing to check here regardless: **all 96,352 Phoenix records are
  `geo_precision:"point"` with 0 geocoded**, and source-supplied geometry is never fenced. The
  containment check was run directly instead: pins span lat 33.2907–33.8892 / lng −112.3078–−111.7597
  against the publisher's declared extent 33.2905–33.8929 / −112.3044–−111.7589, and the **2
  records of 96,352** outside it are real (11580 W INDIAN SCHOOL RD ≈ 115th Ave, ZIP 85392, two
  TCO cases) — **new standing answer: a declared ArcGIS `extent` is cached metadata, not a
  containment guarantee; a small overshoot is not a geocoding defect.**
  Receipts: docs/source-registry.md "PHOENIX BUILDING PERMITS".
- 🟢 **AUSTIN ZONING CASES wired — `austin-zoning-cases` (socrata, registry 85 → 86)**
  (live-verified 2026-07-28). City of Austin's own portal, dataset `edir-dcnf`, 6,919 rows,
  fresh (`data_portal_update` 2026-07-27). Config only. **New standing answer (so no session
  re-derives): a Socrata entry using `spatial_zip_radius_mi` MUST also set `spatial_point_col`
  — without it the connector QUARANTINES the entry and emits ZERO records**
  (`sources/socrata.ts`: `if (spatial && (!deps.zipCentroid || !entry.spatial_point_col))`).
  That is the Arlington / `harris-county-permits` failure class: config that looks complete,
  passes every unit test, and silently produces nothing. Austin publishes a Point column
  `location` alongside its flat `latitude`/`longitude`, and the exact SoQL was verified before
  wiring — `within_circle(location, 30.2672, -97.7431, 4828)` → 2,201 rows with real coords and
  links. Both vocabularies are complete and sum to EXACTLY 6,919: **22 `detailed_status`**
  (operating 5,386 · exclude 902 · approved 337 · proposed 294, none in two buckets) and
  **12 `sub_type`** → 0 unclassified. `link` is 100% populated so `record_url_precision` is
  `record` (a real per-case `abc.austintexas.gov` URL, never a template). Smoke (deployed run
  30316761128): 78701 451 → 2,318 sourced · 78702 682 → 2,489 · 78704 907 → 2,416, with
  **1,818 / 1,753 / 1,448 Austin records and 100% of them pinned, 0 missing `record_url`,
  0 unclassified**; rows land at 2.18–2.35 MB, under the working ceiling. Gate proof: rides
  TX/Travis pages ONLY. ⚠️ **Correction to the brief's expectation:** the 1,019 rows with no
  lat/lng do NOT "list without pinning" — a row with no `location` can never satisfy
  `within_circle`, so it drops at source; hence 100% pinned rather than an 85/15 split.
  Receipts: docs/source-registry.md "AUSTIN ZONING CASES".
- 🟢 **POLYGON WIRE PASS #2 — NDOT · Dallas SUPs · Henderson ×2 wired (registry 81 → 85)**
  (live-verified 2026-07-27). **Config only** — all four are polygon layers riding the
  `featurePoint()` centroid path from the pass below. `nvdot-project-boundaries` (STATEWIDE NV,
  563), `dallas-specific-use-permits` (TX/Dallas, 1,338, **525-value `SPECIFICUSE` type_map**),
  `henderson-residential-permits` (NV/Clark, 28,391) and `henderson-commercial-permits`
  (NV/Clark, 8,490). Every vocabulary enumerated live; **each set sums exactly to its layer
  count**. Smoke (deployed run 30314664115, 7 ZIPs, all 200): 75201 · 75202 Dallas both 0 → ~400
  sourced; 89002/89011/89012 Henderson 0-1 → 4,400/3,933/4,888; 89101 Las Vegas 369 → 420; 89501
  Reno 65 → 137. **Across all 14,028 records from the four new sources: 0 missing `record_url`,
  0 missing coordinates, 100 % `scope:"point"`, 0 unclassified except the 2 NDOT rows whose
  `Project_Type` is null** (logged, never guessed). Bidirectional gate proof: Dallas rides ONLY
  TX/Dallas, Henderson ONLY NV/Clark, NDOT ONLY NV (Clark + Washoe).
  **Four standing answers (so no session re-derives):** (a) **`extra_where` can NEVER work around
  a `where=1=1` failure** — `buildWhere()` always prefixes the spatial zipClause `1=1` and ANDs
  `extra_where` after it, so the connector sends `1=1 AND (…)` regardless; the reported NDOT
  "1=1 → HTTP 500" quirk did not reproduce anyway (200/563, and 200/52 features on the exact
  connector query shape). (b) A server reported as returning **0 counts from groupBy may simply
  work** — Henderson's did, and that surfaced 2 STATUS values and 3 CASETYPE values the brief had
  missed. (c) **A `null` is not the string `"None"`** — Dallas's 3 "None" rows are JSON null and
  fail closed. (d) **Never let a keyword default swallow self-describing values**: the brief's
  Dallas rules would have labelled `Electrical Substation`, `Power Plant`, `Quarry`, `Meat
  Packing`, `Multifamily`, `College`, `Airport` and `Nursing Home` as **Commercial**, and
  `use_type` drives the pin SHAPE — the added keywords are recorded verbatim in the entry's
  `_receipts`. Henderson is wired **https** (workbook said http); the repo's own
  `official-links` guard caught it and https returns identical counts.
  ✅ **Henderson row size RESOLVED — `recency_days: 1095` on both entries** (live-verified
  2026-07-27): 89012 **4.68 → 1.00 MB**, 89002 4.18 → 1.30, 89011 3.72 → 1.54, all far under
  3.5 MB, with 0 missing coords / 0 missing `record_url` and control ZIPs (75201, 89101)
  unchanged. `APPLICATIONDATE` was chosen over `ISSUEDATE` because it is 100% populated
  (28,391/28,391 and 8,490/8,490 vs ISSUEDATE's 27,280) AND is when the permit process STARTED;
  it is `esriFieldTypeDate`, so the `DATE '<cutoff>'` literal applies (no Anaheim string-compare
  workaround). The window is exact — oldest surviving `file_date` is 2023-07-28, the 1,095-day
  boundary. ⚠️ **New standing correction: the "3.5 MB / 3,160-site Minneapolis 55407"
  high-water mark quoted across these docs is STALE.** With Henderson trimmed, the real ceiling
  is **CLEVELAND — 44127 at 5.98 MB / 5,511 sites** (plus 44104/44115/44102/44103/44113 all
  above 5 MB). Recency is not the lever there: `cleveland-issued-building-permits` is already
  windowed to 365 days and supplies 5,471 of 44127's 5,511 sites by itself — it is raw permit
  density in a 3-mile circle, so the levers are `spatial_zip_radius_mi` or an `out_fields`
  projection. Not touched (out of scope, and radius changes what residents see); logged with
  numbers. Receipts: docs/source-registry.md "POLYGON WIRE PASS #2".
- 🟢 **POLYGON / POLYLINE GEOMETRY PASS — the ArcGIS connector can now PIN non-point layers;
  5 sources wired (registry 76 → 81 entries)** (live-probe + unit-verified 2026-07-27). Until
  now `sources/arcgis.ts` flattened **point geometry only**, so every polygon/polyline layer
  produced records with **no coordinates** — listed, never pinned on the 2D / satellite / focus
  views. New `featurePoint()` resolves a pin from the feature's OWN geometry: point `{x,y}`
  (unchanged) → the server's centroid → polygon `rings` via a signed (shoelace) area-weighted
  centroid, holes subtracting and multipart parts combining → polyline `paths` at half the
  cumulative length of the longest path (a point ON the line). No geometry still yields no
  coordinates — the record stays area-scoped, never a fabricated pin. **The derivation is not a
  convenience approximation: it reproduces ArcGIS's own `returnCentroid` to 2.6e-5° (~2.9 m) and
  8.3e-6° (~0.9 m) on the two layers that publish both.**
  **New standing answer (so no session re-derives): `returnCentroid` is OPT-IN per registry
  entry (`return_centroid`), NEVER derived from "geometryType is not `esriGeometryPoint`."**
  Three live behaviors: a **polyline layer HARD-REJECTS it** (HTTP 200 carrying
  `{"error":{"code":400,…"Return geometry centroid is only supported on layer with polygon
  geometry type."}}` — TxDOT), classic ArcGIS Server **MapServer layers silently ignore it**
  (rings, no `centroid` key — Houston/Harris/Fort Worth/NRH/Washoe), and only hosted AGO
  FeatureServers honor it (Clark, Douglas). The literal "not a point → add the param" rule would
  have broken the statewide TxDOT source and still pinned only 2 of 9. Wired: **`txdot-projects-info-all`**
  (polyline, statewide TX, 85,422 rows, 16 verbatim `PROJ_STG` values — mapped instead of
  `PROJ_STAT`, whose 'Active' spans Planning→Construction and could not be bucketed without
  guessing), **`houston-plat-applications`** (36,774), **`harris-county-plats`** (573, statuses
  right-padded upstream → trimmed both sides by the connector), **`fort-worth-zoning-cases`** (96),
  **`clark-county-active-projects`** (236, the only `return_centroid: true` entry). **4 rejected
  with receipts:** Houston layer 0 "Final Plats" is a **proven subset** of layer 1 (same AppIds +
  AppNos; wiring both would have double-emitted ~25,777 plats per Houston page — the engine-v22
  duplicate class, uncatchable by exact-identity dedup across two `source_registry_id`s); Washoe
  Accela **stalled at 2016-10-27**; North Richland Hills "Special Use Permit" has **no status and
  no date column** (1990s adopted zoning overlays); Douglas County NV Major Projects has
  **free-text prose statuses** and content frozen ~2020. `SA-PC` is a geometry-less Table, out of
  scope by instruction. Regression: `test/arcgis-geometry.test.mjs` drives the **shipped**
  connector over a real captured feature — which needs Node type stripping, so `unit-tests` CI
  moved **20 → 22** (full 57-file suite green). **Live go-live smoke** (deployed run
  30312463714, six ZIPs re-run through the live engine, all 200, persisted via
  `dev_refresh_collect`): 76104 · 76110 (Tarrant) · 78617 (Travis) · 89101 · 89106 (Clark NV) ·
  **77393 (Harris — lifted off the facilities floor for the first time, 0 → 35 sourced records,
  all from TxDOT)**. **The invariant that proves the build: across all 175 records from the three
  new sources — 132 TxDOT polyline, 41 Clark polygon, 2 Fort Worth polygon — 0 missing
  `record_url`, 0 missing coordinates, all `scope:"point"`**, with geographically correct spreads
  (TxDOT lat 30.128–32.792 Austin→Fort Worth; Clark 36.072–36.210 Las Vegas). ⚠️ **Open
  follow-up: `houston-plat-applications` + `harris-county-plats` are correctly wired but have no
  surface — Harris County has exactly ONE modeled `level=zip` page (77393), whose centroid
  30.329/−95.4635 is in Conroe, ~50 mi north of Houston and outside Harris County** (Tarrant has
  99, Travis 86, Clark 76). Not the Arlington missing-ZIP-scoping bug: live envelope probes
  return 5,542 plat applications within ±3 mi of downtown Houston and 61 Harris plats county-wide.
  The unlock is a **Harris County ZIP expansion** (the NYC-borough / Boston-Suffolk /
  Philadelphia-County precedent); until then both entries sit dormant behind the coverage gate.
  Receipts: docs/source-registry.md "POLYGON / POLYLINE GEOMETRY PASS".
- 🟢 **TEXAS DEV-COVERAGE PASS — `frisco-active-building-permits` WIRED; TX development pages
  110 → 118** (DB-verified 2026-07-27). Recon over the five TX counties with the most
  facilities-only pages. **Config only — no connector, engine or schema change.** The City of
  Frisco's own ArcGIS Server (753 active permits, point geometry, per-record eTRAKiT links,
  single verbatim status `ISSUED`, 4-value Type vocabulary → 0 unclassified) lifts **8 pages**
  off the facilities floor: 75035 (281 dev), 75034 (232), 75036 (232), 75078 (151), 75056 (69),
  75024 (45), 75033 (21), 75025 (13). Coverage declares **both Collin and Denton** (Frisco
  straddles the line); bidirectional gate proof — Frisco records ride ONLY those 5 Collin + 3
  Denton pages. 0 unsourced, 0 coordless, 0 unclassified. **Two standing answers applied:**
  `recency_days` is deliberately ABSENT because `Issued_Date` is a STRING (`M/D/YYYY`) and
  `recency_days` emits a `DATE` literal (Anaheim); `isoDay()` already parses `M/D/YYYY`
  (`arcgis.ts:541`). **New standing answer: a dead host in an AGO search result is not a dead
  source** — Frisco's search-result host (`mapcache.friscotexas.gov`) fails DNS; the live server
  was recovered by walking the city's own app item → web map → `operationalLayers`. Rejections
  with receipts (docs/source-registry.md "TEXAS DEV-COVERAGE PASS"): Denton County's own permit
  layer **stalled at 2023-06-09** on both server copies; Fort Bend's permitting web map **403
  access-restricted**; Montgomery surfaced only a **Midland TX cross-city lookalike**; McKinney's
  EnerGov layers carry **no usable filing date** (founder call, logged); El Paso re-probed **200
  from pg_net but its WAF still 403s the edge runtime** — unchanged, still the largest TX prize
  at 145 pages.
- 🟢 **DUPLICATE DEVELOPMENT RECORDS ELIMINATED — engine v22 + materializer safeguard + one-time
  cleanup** (DB-verified 2026-07-23). The arcgis/socrata connectors page with resultOffset/$offset but
  no guaranteed-unique total order, so one source row could be emitted on several pages of a single
  fetch — 4,759 exact-identity duplicate groups / 9,631 excess copies across 273 cached
  `development_reports` rows (worst: one Minneapolis permit cached 510×), inherited verbatim by the
  Maps materializer. **Standing answer (so no session re-derives): the dedup identity is
  title|label|case_number|record_url|url|file_date|decision_date|lat|lng|bucket|scope|relevance|
  registry_id|source_registry_id|source_id — file_date and case_number MUST stay in the key** (same
  case re-issued on a new date = a distinct real filing, e.g. NYC DOB renewals; same-title per-unit
  permits, e.g. Mesa 85234's 27 distinct cases, are separate real records — never collapse either).
  Fix: engine v22 `dedupeExactPermits` at report assembly (counts computed downstream, so they stay
  accurate); production migration `dev_sites_exact_identity_dedup` (`dev_sites_deduped()` +
  `app_refresh_zip` reads every cached site through it); one-time order-preserving cleanup of exactly
  the 273 rows (696,500 → 686,869 elements = −9,631 exactly, nothing else lost) + re-materialization
  of exactly those ZIPs. After: 0 duplicate groups cache-wide. SQL of record:
  `docs/maps-dedup-migration.sql`.
- 🟢 **ALL 136 modeled Utah ZIPs are LIVE** (DB-verified) — statewide across Box Elder, Utah,
  Salt Lake, Davis, Weber, Tooele, and Cache counties, on the **multi-county engine (v11)**.
  Every modeled UT ZIP has a cached `development_reports` row: **local EPA facilities** (national
  floor) + its **own county's planning notices**. **0 unsourced across all 136, 0 count
  mismatches** (facilities == mapped point sites). **46 ZIPs carry planning content** (Box Elder +
  Utah County + Eagle Mountain — full pages, e.g. a Utah County ZIP shows its 91 hearings/notices);
  the rest are **facilities-only** (valid — the national floor). 84684/84685 were absent from the
  `zipcodes` dataset and **quarantined** (excluded, not guessed). Centroids pinned to `zipcodes`
  PyPI v3.0.0; each in the sitemap (zero-touch generator). Full tree (reproducible refresh script):
  `docs/utah-development-reports-seed.sql` (supersedes the Box Elder subset seed). Same egress
  caveat — `verify-development` CI does the live browser check on all 136. **The frontier is now
  ingest feeds, not code**: a county gets *full* pages once its planning feed is wired in
  `homesignal-ingest`; until then it ships facilities-only. Box Elder regression-verified identical
  to v10 (84302 → facilities 23 · development 41).
- 🟢 **EPA-facilities under-return FIXED — engine v13 (FRS radius back-off + transient retry)**
  (DB-verified). Found this build: the facilities query used a fixed 5-mile FRS `search_radius`;
  in dense/suburban areas that exceeds FRS's process limit, so FRS returns an **error object** the
  old code read through `?? []` as **0 facilities** — silently zeroing **90 of 136** cached UT ZIPs
  (not just downtown cores: Provo 84606, all of SLC/Ogden, Davis/Weber suburbs). A second latent bug:
  FRS emits invalid JSON (unescaped `\` in facility names) that made `r.json()` throw into the same
  `catch → []`. **Standing answer (so no session re-derives): NEVER treat an FRS non-200 / error /
  parse-fail as "0 facilities."** `frsFacilities()` now starts at the needed radius and (a) shrinks
  ONLY on the deterministic process-limit `Error` (floor 0.25 mi), (b) RETRIES the same radius on a
  transient 5xx/parse fail (shrinking there undercounts — a flaky FRS 502 made Box Elder read 23→18),
  (c) escapes FRS's invalid backslashes before `JSON.parse`. Re-cached the affected ZIPs with an
  **improvement guard** (only overwrite when new `facilities` > cached, so a transient 0 can never
  clobber a good row): **77 of 90 zero-fac ZIPs corrected** to real EPA counts (e.g. 84101 0→40,
  84606 0→40, 84010 0→40); the rest are genuinely-empty west-desert/mountain ZIPs (Dugway, Ibapah,
  Wendover, Grouse Creek — 0 industrial is valid). Parked ref: `supabase/functions/get-address-report/index.ts`
  (deploy via MCP, not commit). Anti-fabrication invariant still 0 (every rendered site keeps a `record_url`).
- 🟢 **Backbone geo-fabrication FIXED — engine v18 (deployed, get-address-report version 26)** (DB-verified).
  Root cause found on the first non-Utah page to get government CONTENT (Travis County TX, ZIP 78617): the
  `devSites()` placement of jurisdiction-level (scope=area) planning notices used a **Box-Elder-only place map**
  (`centroid()`/`PLACES`). At national scale it was wrong two ways — (1) it **DROPPED every non-Box-Elder
  ALERT** (`centroid()` → null → `continue`, so real out-of-state planning notices never rendered) and (2) it
  **stamped every non-Box-Elder MEETING with Box Elder County, UT coordinates** (`?? PLACES["box elder county"]`
  = 41.5105,-112.0155). Verified: the Travis County "Commissioners Court Employee Hearing" carried a Utah
  lat/lng. **Standing answer (so no session re-derives): area items have NO trustworthy point — the page
  positions them synthetically (all three map views use `placeAreaSites`/`siteLL`/`siteEN`), so the engine
  anchors every area item at the REPORT CENTROID (`homeLat`/`homeLng`), never a hardcoded place.** `centroid()`,
  `PLACES`, and the dead `BOX_ELDER_COMMUNITY_ID` were removed (they were the bug). The fix is
  **display-identical everywhere** (area coordinates are never rendered) while removing the fabricated
  coordinate and the dropped-record content loss. Blast radius before the fix was **1 live page** (78617 —
  the only non-Utah page with meeting content so far), but it was the landmine for the 12,000-page rollout as
  government content expands to the 13+ live non-Utah counties. Re-cached 78617 through the live v18 function
  (`net.http_post`, 200): the meeting now anchors at 30.1745,-97.6134 (the ZIP centroid), counts unchanged
  (facilities 29 · development 5 · civic 1). Cache-wide check: **0 area sites landing in Utah on any non-Utah
  page.** Deployed as ONE esbuild bundle (multi-file source is the parked reference; §MCP-deploy ceiling note).
- 🟢 **Staleness + status-accuracy hardened — engine v14 + auto-refresh + honest dating** (DB-verified).
  A tracker is worthless if it's a frozen snapshot with a hardcoded stage, so three fixes: **(1) it now
  updates** — `development_reports` was only ever refreshed by a MANUAL pg_net run (nothing re-ran it), so a
  new hearing never reached a ZIP page until a human re-cached. Added a **pg_cron daily auto-refresh**
  (`dev_refresh_fire` 09:00 UTC → `dev_refresh_collect` 09:08, both `SECURITY DEFINER`, self-contained via
  pg_net — no egress/secret needed) with a **transient-safe upsert** (never overwrite a row that has content
  with an all-empty response, so a flaky FRS night can't blank good pages). Parked:
  `docs/development-reports-refresh-cron.sql`. **(2) it's honestly dated** — the page reads `refreshed_at`
  and shows **"Updated <date>"** (ZIP snapshot) / **"Live results"** (address mode); previously it never read
  the field, so undated snapshots silently drifted. **(3) status is less of a guess** — v14 stamps
  `decided` (title matches approved OR denied/withdrawn/tabled/rescinded) so the page **never shows a resolved
  item as "open for public comment"** (a denied item with a future date used to count as open + show a
  "closes in N days" countdown); it now shows the plain date + a "decided" tag. v14 also **dedups** dev items
  (url|title+date — ingest can double-emit, which inflated counts) and **ages out concluded hearings** older
  than 90 days (`MEETING_LOOKBACK_DAYS`) so old items stop lingering as "Proposed" (Utah County 91→89 on
  re-cache — 2 stale items dropped). **Known residual (NOT fixed — needs ingest-side work):** there is still
  no project *identity/lifecycle* — each notice is classified independently, so "proposed→approved→built"
  isn't tracked as one entity. Also **EPA ECHO violations are effectively 0 everywhere** — the
  `echo_violation_counts` table is near-empty (3 rows, 0 with violations), so every facility shows "0 recorded
  violations" regardless of real history (fetched from a table, not live ECHO). Logged for a future build.
- 🟢 **ENVIRONMENTAL-RECORDS LAYER — engine v19 (real EPA ECHO + TCEQ Central Registry, geo-matched &
  cached)** (STEP-0 + dedup verified via pg_net; **deploy is the remaining operator step**). This is the
  "future build" the v14 note above logged: it replaces the near-empty `echo_violation_counts` table with a
  **live ECHO pull** and adds **TCEQ** state records. **Cached, not live** — the engine geo-matches during
  data generation and stamps `s.env = { link_type:"geo_matched", epa?, tceq? }`; the page renders the cached
  fact (the "client-side rendering of cached data" property is preserved). **ECHO** (federal): one
  `get_facilities → get_qid` pair per report joins each facility's real compliance summary onto the FRS
  facility by `registry_id` (the `frsRid()` hook) → `env.epa` = statutes currently in violation, SNC flag,
  quarters-in-non-compliance, last formal-action year, penalties. **TCEQ** (Texas state, coverage-gated):
  the Central Registry via the Texas Open Data Portal (Socrata, free, no key) → each RN's state programs
  (stormwater, petroleum tanks, leaking-tank cleanup, IHW/MSW, VCP, air, wastewater). **Dedup FRS↔RN**: a
  site with BOTH an FRS id and a TCEQ RN renders **once** with both badges — matched by `siteKey`
  (house# + street word + ZIP) **AND a shared name token** (precision over recall; verified against real
  78617 data — 28 confident industrial matches, same-address false positives like AutoZone↔parkade rejected).
  **No paid services** — ECHO/FRS coords are reused, TCEQ has no coords so it dedupes onto an existing FRS
  point (no geocoder). **Honest labeling**: every env record carries `link_type:"geo_matched"` (site-level,
  never parcel-keyed), one interpreted plain-language line ("1 open water violation (2024)", "enrolled in a
  state cleanup program", "petroleum storage tank on record"), and an honest absence line ("No regulated
  EPA/TCEQ facility at this parcel") — via **shared helpers wired into all four render paths**
  (`popupHTML`, `kind3`, `tip3`, `infoCard3`) + the list view + the property page. Engine:
  `supabase/functions/get-address-report/` (`index.ts` + new `sources/tceq-cr.ts`; parked bundle
  `dist/get-address-report.bundle.mjs`, deploy via MCP). No schema change — `env` rides inside the existing
  `sites` jsonb. Scope: ECHO + Central Registry only; program drill-downs (TPDES/PST/LUST/VCP detail) are a
  later build. **Deploy note:** the build sandbox has no egress to Supabase's deploy API and the ~30 KB
  inline-bundle MCP deploy could not be hand-transmitted this session — deploy the parked bundle via MCP
  (`deploy_edge_function`, one file) then re-cache a TX ZIP (78617) to populate `env`; `verify-development`
  CI does the live browser check.
- 🟢 **COLORADO IS POPULATED TO THE GO-LIVE STANDARD — 139/139 modeled CO ZIPs cached, 5
  first-party permit sources, NOINDEXED until the founder flips it** (DB-verified 2026-07-14).
  The Texas playbook, third state: every modeled Front Range ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  app page — **135 pass + 4 coverage_coming honest empties** (Sedalia/Bellvue/Calhan rural;
  Broomfield 80020 returns 0 consistently from the live engine — logged residual). **65 of
  139 ZIPs are development-backed (47%)** via 5 live-verified first-party sources
  (jurisdiction-registry.json + docs/source-registry.md "CO metro permit sources"): Denver
  commercial+residential construction permits, Boulder construction permits (BLDS table,
  native ZIP, geocoded addresses), Fort Collins current building permits (point + native ZIP
  + PER-RECORD Accela links), Colorado Springs Planning_Applications (the city's own
  Development Tracker backend). 0 unsourced sites, 0 rows missing source_ref/coords; UT
  136 / TX 654 pass unchanged. **New additive connector capability — `spatial_zip_radius_mi`**
  (sources/arcgis.ts): point layers with NO ZIP attribute anywhere query an envelope ±N mi
  around the ZIP centroid (the engine's standard ZIP approximation); records keep their OWN
  per-parcel points. **Standing answer:** ArcGIS groupBy statistics can CASE-FOLD values
  (Denver residential returned UPPERCASE from groupBy but stores mixed case) — always confirm
  value casing with `returnDistinctValues`, never groupBy alone; the fail-closed status lookup
  correctly published nothing until the entry was corrected. Rejections with receipts: Aurora
  DNS-dead, Douglas 500, Arapahoe/Larimer/Weld no first-party catalog, Adams/Jeffco polygon
  district layers only, data.colorado.gov aggregate-only. Reproducible seed:
  `docs/colorado-development-reports-seed.sql`. Index policy UNCHANGED (INDEX_STATES = UT+TX).
- 🟢 **GEOCODE GEOFENCE — engine v20 (arcgis connector)** (unit-tested offline; deployed via
  `deploy-edge-functions.yml`). The first full `verify-geocodes` run (after its pagination fix —
  the unbounded `development_reports` read hit the 57014 statement timeout at ~1,000 cached ZIPs,
  PR #221) surfaced **23 real out-of-polygon geocodes**: Census range-interpolation matched the
  same street name in another city/state, so Fort Worth permits rendered markers in **Michigan /
  South Carolina** and Boulder permits crossed adjacent-ZIP lines. **Standing answer (so no
  session re-derives): a GEOCODED point is trusted only when (a) the Census matched-address ZIP
  equals the record's filed ZIP and (b) it sits within `GEOCODE_FENCE_MI` (25) of the report ZIP
  centroid; a miss NULLS the coords (record stays listed, area scope — no content loss, no
  fabricated marker). Source-supplied geometry is NEVER fenced** (a real parcel can legitimately
  sit far from a big county's centroid). PR #222; affected FW/Boulder ZIPs re-cached through the
  live v20 engine.
- 🟢 **WASHINGTON IS LIVE UNDER THE SUBSTANCE GATE — 361/361 modeled WA ZIPs cached, 6
  first-party permit sources, 327 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fourth development state (UT/TX/CO playbook): every modeled WA ZIP has a cached
  `development_reports` row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized app
  page — **350 pass + 11 coverage_coming honest empties**; **0 unsourced sites**. **118 of 361
  ZIPs carry development records (33%); 76 ZIPs carry parcel-precise projects (2,239 records)**
  via 6 live-verified first-party sources (receipts in jurisdiction-registry `_receipts` +
  docs/source-registry.md "WASHINGTON WIRE PASS"): Seattle Building + Land Use Permits
  (Socrata, native ZIP, per-record links; noise dropped at source via the NEW additive
  **socrata `extra_where`**), Bellevue (native ZIPCODE, 35-code type whitelist), Tacoma Accela
  (native zip, per-record links), Pierce County PALS (53-type whitelist, spatial ZIP scoping),
  Clark County active cases (the recon "dead" was a wrong-URL guess — live at /arcgisfed/).
  **The substance gate did the index decision autonomously**: 327 pass+substance pages stamped
  indexable, 23 pass-but-thin + 11 empties stay noindexed; the throttled sitemap listed 250
  newcomers day one and deferred 77 to the next daily run. All three verifiers green on the
  full walk — which surfaced and fixed a latent class: **PostgREST caps un-paginated reads at
  1,000 rows** (bare `limit=100000` truncated silently once the meta table passed 1,000 rows) —
  every verifier read is now keyset-paginated. Standing answer: unscoped
  `sharing/rest/search` on ArcGIS Online returns cross-org lookalikes (a Calgary
  "Building_Permits" surfaced for three WA orgs) — always scope `q=… orgid:<orgId>`.
  Rejections with receipts: Snohomish polygon-only generalization, King County no permit
  layer, Spokane/Vancouver/Everett private or absent orgs, Bellingham no API. Reproducible
  seed: docs/washington-development-reports-seed.sql.
- 🟢 **MINNESOTA IS LIVE UNDER THE SUBSTANCE GATE — 172/172 modeled MN ZIPs cached, 1
  first-party permit source, 166 pages auto-indexable (no manual flip)** (DB + CI-verified
  2026-07-15). Fifth development state: every modeled MN ZIP has a cached row (zipcodes
  v3.0.0 centroids, 0 quarantined) and a materialized page — **170 pass + 2 coverage_coming
  honest empties; 0 unsourced sites**. **28 of 172 ZIPs dev-backed (16%), 1,344 parcel-precise
  records** via **minneapolis-ccs-permits** (fresh 2026-07-13, the Denver
  `spatial_zip_radius_mi` pattern — zero new code; trades dropped at source; 'Closed'
  EXCLUDED on purpose, conservative lifecycle). The corrected-URL retries found the REAL
  portals behind all four first-pass URL-guess rejections — none wireable: **St. Paul's org
  is live but its permits layer STALLED at 2025-06-30** (added to the nightly monitor's
  reprobe list; PAULIE is an address registry, not permits), Ramsey org has 0 permit
  services, Rochester/Olmsted have no public org, Dakota's layer is a year-granularity
  assessor extract through 2025. Receipts: docs/source-registry.md "MINNESOTA WIRE PASS".
  **New standing answer: verifier bulk reads are row-SIZE-dominated** — dense-metro rows
  reach 3.5 MB / 3,160 sites (Minneapolis 55407), so verify-development/geocodes now use
  ADAPTIVE page sizes (halve on failure, floor 1 = the live page's own single-row read
  path, verified servable). Reproducible seed: docs/minnesota-development-reports-seed.sql.
- 🟢 **ILLINOIS IS LIVE UNDER THE SUBSTANCE GATE — 474/474 modeled IL ZIPs cached, 1
  first-party permit source, 445 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Sixth development state: every modeled IL ZIP has a cached row (zipcodes
  v3.0.0 centroids) and a materialized page — **469 pass + 5 coverage_coming honest
  empties; 0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **131 of 474
  ZIPs dev-backed (28%)** via **chicago-building-permits** (Socrata `ydr8-5enu`, the
  city's own permit ledger) — carried by a NEW additive **socrata spatial-scope option**
  (`spatial_zip_radius_mi` + `spatial_point_col` → SoQL `within_circle`, mirroring the
  arcgis pattern) because the dataset has per-record lat/lng but NO ZIP column; noise
  permit classes (signs, electrical, easy-permit, elevator, scaffolding) are dropped AT
  SOURCE via `extra_where` (only NEW CONSTRUCTION / RENOVATION-ALTERATION /
  WRECKING-DEMOLITION / PORCH count), 365-day recency, fail-closed status buckets.
  Dense-metro note: adjacent Chicago pages' 3-mi circles overlap, so the same permit
  legitimately appears on neighboring ZIP pages (per-page counts are honest; heaviest row
  618 KB — well under the MN 3.5 MB adaptive-loader ceiling). The corrected-URL retries
  closed all five first-pass rejections with FIRM receipts — none wireable: Rockford org
  live but 0 permit services, Champaign's "Building_Permit_Data" is a mislabeled 1-row
  subdivision polygon layer, Will County's real root (gis.willcogis.org) exposes 0 public
  permit services, Kane publishes only adopt-a-highway/bridge layers, DuPage's
  address-points is an address registry (not permits). Receipts: docs/source-registry.md
  "ILLINOIS WIRE PASS". Reproducible seed: docs/illinois-development-reports-seed.sql.
- 🟢 **MICHIGAN IS LIVE UNDER THE SUBSTANCE GATE — 360/360 modeled MI ZIPs cached, 5
  first-party permit sources, 331 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-15). Seventh development state, and the first with a FRESHNESS-FIRST gate on
  the headline source: the Detroit BSEED trio was verified FRESH before wiring (max
  issued_date — building/trades 2026-07-14, demolition 2026-07-10; pg_net max-stat
  receipts). Every modeled MI ZIP has a cached row (zipcodes v3.0.0 centroids, 0
  quarantined) and a materialized page — **355 pass + 5 coverage_coming honest empties;
  0 unsourced sites, 0 count mismatches, 0 sites missing coords**. **50 of 360 ZIPs
  dev-backed (14%), 27,506 dev records** via 5 sources: **detroit-building/trades/
  demolition-permits** (native zip_code + own lat/lng; issuance ledgers with NO status
  column → NEW additive arcgis **`status_const`** option, guarded by `issued_date IS NOT
  NULL`; **Trades kept — FOUNDER-SPECIFIED trio**, unlike the trades-noise drop in
  WA/MN/IL; single-entry revert restores comparability), plus two corrected-URL retry
  captures: **ann-arbor-energov-permits** (Tyler EnerGov behind the city's Public Permit
  Map web map; fresh 2026-07-14; **per-record STREAMURL → stream.a2gov.org,
  record-precision**; Building kept / trades dropped; spatial ZIP scoping) and
  **independence-twp-construction-permits** (the "Oakland County" retry's real find —
  10,020 rows fresh 2026-07-09, extent = the township only, named honestly; public view
  NULLs addresses — rows place by their own points). **The recon "lexicon lacks
  issued_date" flag was a TYPE gap**: Detroit's dates are `esriFieldTypeDateOnly`
  (string-serialized) and the monitor recognized only `esriFieldTypeDate` — both now
  count (standing answer; the engine's `DATE '…'` recency literal was live-verified
  against DateOnly). Firm rejects with receipts: Grand Rapids (org-scoped: 0 permit
  layers; SESC service = base layers; EPA_* = aggregate counters), Macomb (live host, no
  public REST), Kent (no org; AGO hits are DE/RI Kent — cross-state trap), Lansing (both
  domains dead). Also: unknown `<guess>.maps.arcgis.com` subdomains return the GENERIC
  anonymous portal (a 200 there is NOT an org). Receipts: docs/source-registry.md
  "MICHIGAN WIRE PASS" + "MI checkpoint C". Reproducible seed:
  docs/michigan-development-reports-seed.sql.
- 🟢 **MASSACHUSETTS IS LIVE UNDER THE SUBSTANCE GATE — 627/627 modeled MA ZIPs cached
  (incl. the founder-approved SUFFOLK 35-ZIP EXPANSION), 4 first-party permit sources,
  587 pages auto-indexable (no manual flip)** (DB-verified 2026-07-15). Eighth
  development state, and the first with a **CKAN source**: the new ADDITIVE
  `sources/ckan.ts` connector (datastore_search_sql; same coverage-gate/fail-closed/
  anti-fabrication contract as socrata/arcgis; offline unit-tested incl. a bidirectional
  gate proof) carries **boston-approved-building-permits** — fresh same-day (issued_date
  2026-07-15T01:47), native `zip` + own lat/lng over 656,762 rows, statuses verbatim
  (Open+Issued→approved, Closed→operating, Stop Work→exclude), FOUNDER WHITELIST (keep
  Erect/New Construction, Long Form/Alteration, Amendment to a Long Form, Foundation,
  Use of Premises; DROP Short Form Bldg Permit — 189k minor jobs), founder-accepted
  dataset-precision record_url (no per-row URL column — templating one would be
  guessing). Boston pages exist because the **Suffolk expansion** modeled 35 standard
  ZIPs (Boston/Chelsea/Revere/Winthrop, migration `suffolk_boston_zip_expansion`) under
  the existing county root. Plus the **Cambridge Socrata trio** (new-construction /
  addition-alteration / demolition; fresh daily; Active/Complete verbatim; Socrata
  `point` column → the IL spatial within_circle option, zero new code). Every modeled
  MA ZIP has a cached row (zipcodes v3.0.0, 0 quarantined — 05501/05544 are Andover IRS
  ZIPs physically in MA) and a materialized page — **610 pass + 17 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **53 of
  627 ZIPs dev-backed (8%), 22,112 dev records.** The **bidirectional coverage-gate
  proof ran with live receipts**: 02128 carries ONLY boston-*, 02138 ONLY cambridge-*
  (the Suffolk entry stayed off the Middlesex page), 48226 ONLY detroit-* — plus the
  unit-level never-fetches assertions. Statewide/metro rejects with receipts: no MA
  statewide per-record permit source exists (MassGIS = MassDEP environmental permits +
  polygons; data.mass.gov is a Hub, not Socrata); **Worcester STALLED at 2025-09-09**
  (→ nightly reprobe list; NOTE: AGO hosted-table LIKE counts are unreliable — order-by-
  desc is the freshness probe); Springfield has no first-party source; Somerville
  ungeolocatable. Receipts: docs/source-registry.md "MASSACHUSETTS WIRE PASS".
  Reproducible seed: docs/massachusetts-development-reports-seed.sql.
- 🟢 **NEW YORK IS LIVE UNDER THE SUBSTANCE GATE — 764/764 modeled NY ZIPs cached (incl.
  the FIVE-BOROUGH EXPANSION), 2 first-party permit sources, 734 pages auto-indexable
  (no manual flip)** (DB-verified 2026-07-15). Ninth development state, state 1 of the
  founder's four-state run. **Key structural fix:** NY's modeled counties didn't include
  the NYC boroughs, so the DOB feeds had zero page lift until migration
  `nyc_borough_zip_expansion` (Boston precedent) added the New York/Kings/Queens/Bronx/
  Richmond county roots + 245 `level=zip` pages (zipcodes v3.0.0; 10470 excluded — already
  live under Westchester via the Census crosswalk); NY 519→764 ZIP pages, 0 dup slugs.
  Every ZIP has a cached row and a materialized page — **758 pass + 6 coverage_coming
  honest empties; 0 unsourced, 0 count mismatches, 0 sites missing coords**. **210 of 764
  ZIPs dev-backed (27%), 66,006 dev records** — ⚠️ **CORRECTED 2026-08-02: every one of those
  records came from `nyc-dobnow-approved-permits` alone. `nyc-dob-permit-issuance` contributed
  ZERO and had never placed a record** — its `issuance_date` is TEXT in MM/DD/YYYY while the
  connector emitted an ISO literal, so the comparison was lexicographic and matched nothing
  (ZIP 11214: 23,761 rows unfiltered → 0 with the connector's own clause). The "still updates
  daily for pre-DOB-NOW jobs" description below was true of the DATASET and false of our
  ingest of it. Fixed the same day via the additive `recency_expr` escape hatch in
  `sources/socrata.ts`; see docs/source-registry.md "DEFECT: nyc-dob-permit-issuance". Via
  **nyc-dobnow-approved-permits** (Socrata
  rbx6-tga4, fresh same-day; native zip + lat/lng; Permit Issued/Signed-off verbatim; 5 of
  21 verbatim work_types kept — General Construction/Structural/Foundation/Earth Work/Full
  Demolition; 16 noise types dropped at source) + **nyc-dob-permit-issuance** (ipu4-2q9a
  BIS legacy — still updates daily for pre-DOB-NOW jobs; ISSUED/RE-ISSUED→approved,
  IN PROCESS→proposed, REVOKED excluded, 11k blanks fail closed; NB/DM/AL/FO whitelist
  drops EW 1.79M equipment-work rows, PL, EQ fences/sheds, SG signs at source). Receipts:
  Brooklyn 11201 → 1,013 permits, UWS 10025 → 748, Staten Island 10306 → 716; Buffalo/
  Rochester/Hempstead honest-0 on the facilities floor. Firm rejects with receipts:
  Buffalo (every catalog permit item is a restricted VIEW — 403 "Cannot read rows"),
  Syracuse (STALLED 2025-08-16 → nightly reprobe list), Rochester (no permit layer;
  demolitions token-required), Albany (no portal; state copy frozen 2013), NY State (no
  per-record source), Yonkers/Westchester/Nassau/Suffolk NY (no portals found). Receipts:
  docs/source-registry.md "NEW YORK WIRE PASS". Reproducible seed:
  docs/new-york-development-reports-seed.sql.
- 🟢 **CALIFORNIA IS LIVE UNDER THE SUBSTANCE GATE — 523/523 modeled CA ZIPs cached, 2
  first-party permit sources, 461 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Tenth development state, state 2 of the founder's four-state run, and the
  first with a **published-CSV source**: the new ADDITIVE `sources/csv.ts` connector
  (fetch-ONCE-per-cache-window module memo; include_types/recency/column projection at
  parse time; same coverage-gate/fail-closed/anti-fabrication contract; 18 offline unit
  checks incl. a bidirectional gate proof) carries **san-diego-approved-permits** — fresh
  same-day (max APPROVAL_ISSUE_DATE 2026-07-15 over 28,515 YTD rows, 15.0 MB file), 10
  construction/land-use types kept of 151 type|status combos (Traffic Control 5,807 +
  trades/PV/signs dropped at parse), **RECORD-precision record_url VERIFIED** (the OpenDSD
  API discriminates real-vs-bogus ApprovalIds — the SPA shell alone did NOT; new standing
  answer), and spatial ZIP scoping on each row's OWN coords (which self-excludes the
  file's garbage-coordinate rows — max GIS_LONGITUDE=324108.6 observed). Plus
  **anaheim-land-use-cases** (arcgis geometry-less TABLE → Boulder geocode path; 23
  statuses verbatim; **string `yyyy/mm/dd` dates → recency rides in extra_where as a
  string compare, never recency_days' `DATE` literal** — standing answer). Every modeled
  CA ZIP has a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized
  page — **496 pass + 27 coverage_coming honest empties; 0 unsourced, 0 count mismatches,
  0 point sites missing coords**. **69 of 523 ZIPs dev-backed (13%), 21,864 dev records.**
  Two engine hardening pieces shipped with this build: **slice-based parseCsv** (the naive
  per-char parse blew the edge worker's CPU budget on the 15 MB file — WORKER_RESOURCE_LIMIT
  546 after 37 s; now <400 ms, unit-test-identical) and the **recon-fetch `csv_stats`**
  aggregate (runner-side distinct-counts/max-date receipts for files pg_net can't carry).
  Firm rejects with receipts: San Jose planningpermits30 (every row carries the single
  opaque status code "30" — nothing to map verbatim, fail-closed) + the 60-180-day
  companion; Sonoma county datasets (no city/ZIP/coords — cannot scope or geocode).
  Receipts: docs/source-registry.md "CALIFORNIA WIRE PASS". Reproducible seed:
  docs/california-development-reports-seed.sql.
- 🟢 **UTAH + ARIZONA MAPS COVERAGE PASS — 5 first-party sources wired; UT 16→102 and AZ
  38→74 ZIP pages carrying REAL map records** (DB-verified 2026-07-27). Scope was the
  `0032Maps.IngestFeedInventory.xlsx` brief. **Config only — no connector, engine or schema
  change.** **New standing answer (so no session re-derives): the workbook's "Live" column is
  COVERAGE-GATE based, not record based** — a registry entry declaring `{state,county}` makes
  every ZIP page in that county count as Live even where no record lands. Measured as the brief
  actually defines Live ("actual source data populating the satellite, street and focus maps"),
  the true baseline was **UT 16/310 and AZ 38/364**, not the 65 and 136 the workbook reports.
  Always count `development_reports` sites with a non-null `source_registry_id`, excluding the
  EPA facilities floor. Wired: **tucson-commercial-building-permits** + **tucson-residential-building-permits**
  (AZ/Pima — the city's own PDSD `PermitsCode` MapServer layers 81/85; 4,805 + 19,388 rows;
  per-record Tyler EnerGov `CSS_URL` → RECORD precision; commercial has native POSTALCODE,
  residential has NO ZIP column so it rides spatial 3-mi — Pima 0→31 ZIPs, 12,112 records),
  **gilbert-energov-permits** (AZ/Maricopa — 214,662 rows, native AddressZip + per-record
  Latitude/Longitude columns), **casa-grande-active-development-sites** (AZ/Pinal — the ONLY
  wireable first-party per-record source found for Pinal; the county's own Accela FeatureServer
  fails DNS), and **udot-active-projects** (UT STATEWIDE — the Utah analogue of the workbook's
  own TxDOT-PIA "Utilities / Infrastructure" row; `coverage:[{state:'UT'}]` with no county, which
  the registry contract permits for a statewide dataset; 358 active projects lift **102 UT ZIPs
  across 14 counties**, incl. Weber 14/14 and Davis 10/14 which were fully dark). Anti-fabrication
  + map-render invariants across all 25,611 UT/AZ records from all 10 sources: **0 missing
  `record_url`, 0 missing coordinates** — coordinates are what make a record renderable, and all
  three map views (2D/satellite/focus) read the same `MAP_SITES` dataset, so a point that renders
  in one renders in all three. Bidirectional gate proof with live receipts: Tucson records ride
  ONLY Pima pages, Gilbert ONLY Maricopa, Casa Grande ONLY Pinal, UDOT only UT counties.
  **Two more standing answers:** (a) **ArcGIS Online `search` with a `bbox` does NOT geo-filter** —
  UT and AZ bboxes returned identical result sets full of Louisville KY / Charlottesville VA /
  Kisumu Kenya lookalikes, so `bbox` is not a substitute for `orgid:` scoping; discovery must go
  through per-portal DCAT catalogs. (b) **`column_map` arrays JOIN values, they do NOT fall back**
  (`readCol`, `sources/arcgis.ts`) — so a multi-field date fallback is unavailable and one date
  field must be chosen on live non-null counts (UDOT `start_dat` 43/358 was rejected for
  `created_dt` 358/358 after a smoke refresh emitted 11 of 12 records with no date).
  **Still dark and documented, not wired:** UT Washington/Iron/Tooele/Cache-city and AZ
  Navajo/Coconino/Mohave/Cochise/Yuma/Santa Cruz/Apache have no wireable first-party per-record
  permit source — an unusable source is documented, never wired. Pima County's own
  `Development Permits`/`Development Plans` are live and fresh but **polygon** geometry, and the
  arcgis connector flattens point geometry only. Receipts: docs/source-registry.md
  "UTAH / ARIZONA MAPS COVERAGE PASS".
- 🟢 **ARIZONA IS LIVE UNDER THE SUBSTANCE GATE — 364/364 modeled AZ ZIPs cached, 2
  first-party permit sources, 230 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Eleventh development state, state 3 of the four-state run. **293 pass +
  71 coverage_coming honest empties** (rural desert ZIPs — Navajo/Apache/Cochise; valid);
  **0 unsourced, 0 point sites missing coords. 37 of 364 ZIPs dev-backed (10%), 3,430
  dev records.** Sources: **mesa-building-permits** (Socrata dzpk-hxfb, fresh 07-14;
  22 statuses verbatim incl. BOTH hyphen and en-dash 'Finaled – C of C Required'
  variants; 47-type whitelist — **standing answer: Socrata group-by vocab is silently
  truncated by $limit; page with $offset until exhausted**, the missing S–Z page carried
  Single Family (Detached) 18,461+12,555) and **scottsdale-building-permits** (classic
  ArcGIS Server table — FIRST consumer of the additive `spatial_latlng_cols`
  attribute-bbox option; **standing answer: IIS caps GET query strings at 2,048 chars
  (404.15), so long verbatim whitelists 404 as GETs — `getWithBackoff` now auto-switches
  to form-encoded POST past ~1,900 chars, offline-tested**). Smoke receipts: 85201 →
  170/170 emitted 0 unmapped; 85251 → 18/18 after the POST fix. Not wired: Maricopa
  PermitHistory (application queue, no status semantic), Phoenix (no first-party
  per-record dataset — the CKAN hit is a 1 KB HUD aggregate). Receipts:
  docs/source-registry.md "ARIZONA WIRE PASS". Reproducible seed:
  docs/arizona-development-reports-seed.sql.
- 🟢 **MARYLAND IS LIVE UNDER THE SUBSTANCE GATE — 315/315 modeled MD ZIPs cached, 4
  first-party permit sources, 239 pages auto-indexable (no manual flip)** (DB-verified
  2026-07-16). Twelfth development state, state 4 of the four-state run — the CA/AZ/MD
  trio is CLOSED. **283 pass + 32 coverage_coming honest empties; 0 unsourced, 0 point
  sites missing coords. 44 of 315 ZIPs dev-backed (14%), 6,755 dev records.** Sources:
  the **Montgomery County trio** (Socrata res m88u-pqki / com i26v-w6bd / demo b6ht-fw3x,
  fresh 07-15; FIRST consumer of the additive socrata **dot-path readCol** for the nested
  `location.latitude/longitude` columns; recency rides `addeddate` so Open applications
  stay visible pre-issuance) + **baltimore-county-permits** (the county's own ArcGIS
  Server, native ZIP + per-record lat/lng columns, ISSDATE fresh 07-15, 11-class verbatim
  whitelist). **Baltimore city stays un-wired — the recon's DECISION NEEDED stands** (an
  issuance ledger with no status and no work-type column: minor-repair noise like "Repair
  one damaged rafter" cannot be dropped at source; founder call, logged, non-blocking).
  **Standing answer (found at go-live): a state seed's ZIP list must be generated FROM
  the live communities rows (level='zip' by state), never from the recon-pass county
  list** — the outage-night MD seed missed Prince George's (36) + Queen Anne's (16); the
  52-ZIP gap was filled from the same pinned zipcodes v3.0.0 source (seed appendix).
  Receipts: docs/source-registry.md "MARYLAND WIRE PASS". Reproducible seed:
  docs/maryland-development-reports-seed.sql.
- 🟢 **PENNSYLVANIA IS LIVE UNDER THE SUBSTANCE GATE — 560/560 modeled PA ZIPs cached
  (incl. the PHILADELPHIA COUNTY EXPANSION), 2 first-party permit sources, 522 pages
  auto-indexable (no manual flip)** (DB-verified 2026-07-16). Thirteenth development
  state, Tier 1 state 1 of 17 in the founder wire order, and the first with a **Carto
  source**: the new ADDITIVE `sources/carto.ts` connector (Carto SQL API — raw
  PostgreSQL/PostGIS over HTTP; geometry extracted in the SELECT via `ST_Y/ST_X` so
  records place by their OWN point; **ZIP+4 handled with a prefix `LIKE '<zip>%'`** and
  the emitted zip truncated to 5; recency as a PG interval; fail-closed statuses;
  SQL-error quarantine; 16 offline fixture tests incl. a bidirectional gate proof)
  carries **philadelphia-li-permits** — the L&I permit ledger on `phl.carto.com`, fresh
  2026-07-10 (the city's normal batch cadence), Building/Residential Building/
  Demolition/Zoning kept + 12-value verbatim typeofwork whitelist (trades/re-roof noise
  dropped at source), Issued→approved / Completed→operating / Amendment-*→proposed /
  Expired+Cancelled+Withdrawn+Stop Work+Refused+Denied→exclude, dataset-precision
  record_url (OpenDataPhilly is retired/404 — the SQL endpoint is the machine URL,
  Boulder precedent). Philadelphia pages exist because the **Philadelphia County
  expansion** (migration `philadelphia_county_zip_expansion`, NYC-borough/Boston-Suffolk
  precedent) added the county root + 46 `level=zip` pages (19118/19128 stay Montgomery,
  19153 Delaware — Census crosswalk, most-specific wins); PA 514→560 ZIP pages, 0 dup
  slugs. Plus **pittsburgh-pli-permits** (WPRDC **CKAN — connector reused, zero new
  code**; fresh 2026-07-15, 63,520 rows; 4-type permit whitelist of 14 enumerated;
  13 verbatim statuses; native zip_code + per-record lat/lng). Every modeled PA ZIP has
  a cached row (zipcodes v3.0.0 centroids, 0 quarantined) and a materialized page —
  **551 pass + 9 coverage_coming honest empties; 0 unsourced, 0 count mismatches, 0
  point sites missing coords**. **72 of 560 ZIPs dev-backed (13%), 15,246 dev records**
  (Philly 10,490 across 45 ZIPs; Pittsburgh 4,756 across 27). Bidirectional gate proof
  with live receipts: philadelphia-li-permits rides ONLY Philadelphia County pages,
  pittsburgh-pli-permits ONLY Allegheny pages. Firm rejects with receipts: Allegheny
  ACCD (a stormwater engineering extract — no zip/address, rejected on schema),
  OpenDataPhilly (retired portal), Montgomery DCAT hub live but 0 permit datasets, six
  county-hub URL guesses 404 (Bucks/Chester/Lancaster/York/Delaware/Centre → nightly
  reprobe list; their ZIPs ship on the EPA facilities floor). Receipts:
  docs/source-registry.md "PENNSYLVANIA WIRE PASS". Reproducible seed:
  docs/pennsylvania-development-reports-seed.sql.
- 🟢 **FLORIDA IS LIVE ON THE FACILITIES FLOOR — 441/441 modeled FL ZIPs cached, 0 permit
  sources (all four metro candidates REJECTED with receipts), 398 pages auto-indexable**
  (DB-verified 2026-07-16). Fourteenth development state, Tier 1 state 2 of 17. The first
  state where recon found real candidates but **live smoke rejected every one** — the honest
  outcome the anti-fabrication rules exist for: **Fort Lauderdale** perfect schema but
  STALLED at 2021-01-05; **Orlando** fresh same-day but UNGEOLOCATABLE at source
  (geocoded_column populated on 6% of 1.1M rows / 6 rows in the last year, street-only
  addresses, no ZIP column — Somerville precedent); **Tampa** live + fresh on the city's own
  server but the WAF 403s Supabase edge-runtime egress (identical URL 200 from pg_net —
  IP-range block, UA-invariant); **Miami** live + fresh but the host answers edge requests
  ~30-60s each size-invariant, so the report can't fit the worker budget (546/546/546/504
  across five smoke rounds; a Detroit control ran 200 mid-investigation proving the arcgis
  path healthy). Broward/Hillsborough/Miami-Dade county hubs carry no permit datasets; St.
  Pete has no catalog. Two ADDITIVE arcgis connector options shipped from the investigation
  and stay (default-off): **`out_fields`** (project mapped columns — outFields=* on wide
  dense-metro rows is a CPU hazard) and **`page_size`** (fewer, larger pages for slow
  hosts). Every modeled FL ZIP has a cached row (zipcodes v3.0.0, 0 quarantined) and a
  materialized page — **425 pass + 16 coverage_coming honest empties; 0 unsourced, 0 count
  mismatches, 0 point sites missing coords; 8,807 EPA facilities**. All rejected sources →
  the nightly reprobe list. Receipts: docs/source-registry.md "FLORIDA WIRE PASS".
  Reproducible seed: docs/florida-development-reports-seed.sql.
- 🟢 **OHIO IS LIVE UNDER THE SUBSTANCE GATE — 335/335 modeled OH ZIPs cached, 3
  first-party permit sources, 305 pages auto-indexable** (DB-verified 2026-07-17).
  Fifteenth development state, Tier 1 state 3. Three metros on existing connectors,
  zero-to-minimal new code: **Cincinnati** (Socrata BLDS ledger uhjb-xac9, fresh
  same-day, native zip + per-record link), **Columbus** (ArcGIS, nightly, native
  ZIP + ACA_URL — dense cores needed the additive `out_fields`+`page_size`
  projection, 2,413 wide rows/ZIP = the Miami CPU-hazard class), **Cleveland**
  (ArcGIS status_const issuance ledger via corrected-URL retry to
  data.clevelandohio.gov; per-record Accela URLs; spatial 3-mi). **323 pass + 12
  coverage_coming; 0 unsourced, 0 coordless, 0 count mismatches; 114 dev-backed
  (34%), 142,502 dev records.** Receipts: docs/source-registry.md "OHIO WIRE PASS".
  Reproducible seed: docs/ohio-development-reports-seed.sql.
- 🟢 **TENNESSEE IS LIVE UNDER THE SUBSTANCE GATE — 201/201 modeled TN ZIPs cached,
  1 first-party permit source, 159 pages auto-indexable** (DB-verified 2026-07-17).
  Sixteenth development state, Tier 1 state 7. **Nashville** (ArcGIS, Metro
  Nashville-Davidson) wired on the existing connector — found via corrected-URL
  retry: Nashville MIGRATED Socrata→ArcGIS Hub (the old catalog path 404s "Cannot
  GET"; standing answer: that means platform migration, pull the Hub DCAT before
  rejecting). Fresh 2026-07-15, native ZIP + Lat/Lon, status_const issuance ledger,
  12-value construction whitelist of the 34-value domain. **182 pass + 19
  coverage_coming; 0 unsourced, 0 coordless; 31 dev-backed (Davidson), 8,902 dev
  records.** Memphis/Knoxville/Chattanooga rejected with receipts (Memphis no Hub
  ledger, Knoxville private hub, Chattanooga dead Pantheon shell). Receipts:
  docs/source-registry.md "TENNESSEE WIRE PASS". Seed:
  docs/tennessee-development-reports-seed.sql.
- 🟢 **NEW JERSEY / CONNECTICUT / MISSOURI ARE LIVE ON THE EPA FACILITIES FLOOR**
  (DB-verified 2026-07-17). Tier 1 states 4/5/6 — no wireable per-record permit
  source survived recon (full receipts in the respective WIRE PASS sections):
  **NJ** 359/359 cached (355 pass + 4 empty; 354 indexable) — the mandated DCA
  dataset is aggregate-by-design (no address/ZIP), Jersey City is a planning-PDF
  library, Newark Cloudflare-walled; **CT** 288/288 (282 pass + 6 empty; 254
  indexable) — state publishes only aggregates, Hartford's Socrata decommissioned;
  **MO** 264/264 (241 pass + 23 empty; 200 indexable) — KCMO's BLDS ledger STALLED
  2025-05-09 (top reprobe candidate), STL RDX host unreachable dual-egress. All
  three: 0 unsourced, 0 coordless. Seeds: docs/{new-jersey,connecticut,missouri}-development-reports-seed.sql.
- 🟢 **84302 (Brigham City) prototype detail** (DB-verified): facilities 23 · development 41 ·
  proposed 41 · approved 0 · 64 sites · 0 unsourced; the page surfaces upcoming hearings as
  "comment windows open" (a live, date-derived count from each notice's `meeting_date`). Route:
  `homesignalmap.html?zip=84302` (pretty `/development/84302` redirects via `404.html`).
  Same egress caveat as the alerts builds — not eyeballed live from the sandbox; `verify-development`
  CI does the live browser check. City-council planning feeds beyond Box Elder County are the
  deferred engine-coverage item (logged, not blocking).
- 🟢 **`homesignalmap.html` is the full canonical page — THREE map views** (founder's refined
  Leaflet / Three.js / MapLibre page, ported and wired to live data): **2D map** (Leaflet + OSM),
  **3D aerial** (Three.js isometric blocks — built=green, approved=blue, proposed=orange wireframe,
  with orbit / time-of-day / "From home"), and **3D satellite** (MapLibre GL + Esri imagery + AWS
  terrarium terrain). All three share one dataset via `MAP_SITES`; the legend doubles as
  built/approved/proposed filters; the radius selector (½/1/2/3/5 mi) drives the address view.
  Libraries load from **jsDelivr** (CSP: self + jsDelivr for scripts, `worker-src blob:` for
  MapLibre, imagery hosts allow-listed). The **address box stays live** (`{address,radius_mi}`
  unchanged); ZIP mode reads the cache and centers on the centroid with **no "this address" pin
  until the resident searches**. `render()` drops any unsourced site and sets `window.__HS_SITES`;
  the Leaflet map lives in an inner `#mapInner` so the verifier's `#map .leaflet-container`
  selector matches even for an empty ZIP.

---

### ✅ A FACILITY COUNT EPA DID NOT CONFIRM TODAY SHOWS WITH ITS DATE (2026-10-23, Washington audit step 4)
When `development_reports.facilities_unavailable` is true, Map 1's counter and the ZIP page strip used to show a dash.
They now show the stored count with the day it was last confirmed ("· last confirmed Sep 10, 2026"), decided once by
`HS.facilityCount` (`lib/templates.js`). Basis, measured 2026-10-23 over the 2,045 flagged pages: all 1,570 with a stored
count above zero carry a facility clock (`facilities_refreshed_at`) older than the core refresh, i.e. the day of the last
real EPA answer; all 475 with a stored zero carry a clock equal to the core refresh, so a zero is never a confirmed zero
and stays a dash. No clock, or the ZIP has no facility measurement, also stays a dash. The outage note no longer names the
fixed date "2026-08-09" (false of every page flagged since). Tests: `test/facilities-unavailable-copy.test.mjs`
(the rule run on the shipped file), `test/map1-facility-count-dated.browser.test.mjs`.

## 7.2 Government Source Archive (`gov-archive.html`) — the archive lives in the INGEST repo

Preserved government evidence — DOJ, FinCEN, OFAC, SEC, EPA, OSHA, PHMSA, FERC and the rest — plus
the log of how it was acquired. **Read `docs/government-source-archive.md` before touching
anything near it**, and the full contract at
`homesignal-ingest/docs/government-source-integration-contract.md`.

Three things that must not be relaxed:

- **A new government source is an ADAPTER, never a new architecture.** No parallel archive table,
  no parallel acquisition log, no second storage bucket, no duplicate entity model, and **no new
  Property Card module** — FinCEN is a *source feeding* Entity Track Record, not a module.
- **`gov-archive.html` is internal.** Allowlisted through `dashboard_admins`, noindex, in
  `robots.txt`, absent from `partials/shell.html`. Every read is a `gov_archive_*` SECURITY DEFINER
  RPC and **no archive table has an `anon`/`authenticated` grant**, so there is no direct read to
  enable by accident. Privileged writes are service-role and server-side.
- **A document disappearing from a government website is `REMOVED_FROM_SOURCE`.** It is not
  vacated, rescinded or reversed; those require an affirmative government document and the database
  raises if one is set without naming it. The archived copy and the original URL both survive.

The archive is the INGESTION layer. `gov_actions` is the full-fidelity record; Entity Track Record
renders a projection of it, joined through `v_gov_action_attribution`, which exposes **verified
resolutions only**. An action belongs to the entity the government document named.

---

## 8. Source adapters (`get-address-report` enrichment sources)

The `get-address-report` edge function pulls from multiple public-record sources.
Full registry: **`docs/source-registry.md`** — the authoritative list of every source,
its API, schema mapping, coverage scope, build status, and Step-0 checklist.
Full site-side governance: **`docs/development-tracker-source-of-truth.md`**
(anti-fabrication prime directive, §10 legal framing, §12 stop list).

**Before writing any source adapter code:**
1. Read `docs/source-registry.md` in full.
2. If the source isn't in the registry, add it (with coverage scope, API, schema
   mapping, and counts bucket) before writing any code.
3. Confirm the source's Step-0 checklist is complete — fixtures captured, parser
   tested against real pages, interface pinned with vintage.

**The five rules that never bend:**

- **Coverage scope is mandatory.** Every source declares `covers: [{state, county}]`
  in the registry. The engine checks this before activating any source for a ZIP.
  A Utah planning feed does not run for a Texas ZIP. No exceptions.
  (`if (!source.covers(zip.state, zip.county)) continue;`)

- **Every emitted site must carry a `record_url`** pointing to the official public
  record. A site without one is dropped by the anti-fabrication gate in
  `verify-development.mjs` and fails CI. No exceptions.

- **Absent fields stay absent.** A field the source page doesn't state is not on
  the site object. Never default, never infer, never interpolate. This includes
  coordinates: an area-scope record whose geocoder returns coordinates outside
  the covered jurisdiction's bounding box gets its lat/lng nulled, not trusted.

- **Quarantine, don't stop.** Any per-record or per-ZIP failure (fetch error,
  parse miss, geocode failure): log to the quarantine list, skip the record,
  continue the batch. A run with quarantined records is a success; the quarantine
  log is the only human follow-up.

- **Additive only.** A new source adapter is a new branch. It never modifies
  existing source behavior. If adding it requires changing how FRS, ECHO, or
  PMN work, that is a §12 stop — ask before proceeding.

**counts buckets** (declared in the registry, not chosen at build time):
- `facilities` — EPA-registered or federally licensed physical facilities
  (FRS, TRI, SEMS, APHIS, FAA, RCRAInfo, NRC)
- `development` — permits, construction filings, planning notices
  (TABS, PMN, county permit portals)
- enrichment — adds fields to existing sites, no new count
  (ECHO violations, OSHA violations, TRI releases on FRS sites)

**The case study (always the acceptance test for TX sources):**
`docs/case-study-78617-caldwell-gap-analysis.md` — the Drey Dossier / Neuralink /
2200 Caldwell Ln investigation. When the TABS adapter and APHIS adapter are both
live, a refresh of ZIP 78617 must surface the five Caldwell permit filings and
the entity link connecting River Bottoms Ranch LLC ↔ Neuralink via shared phone
(813) 758-6679. That before/after is the proof the backbone works.

### Status (2026-07-10)
- 🟢 **TX TDLR/TABS is LIVE end to end** (engine v16/v17, registry mode, Travis pins):
  the 78617 refresh caches all 5 Caldwell filings (counts facilities 29 / development 5 /
  civic 1, `tabs_quarantined: []`), the coverage gate held on a UT spot-check (84302 → 0
  TABS fetches), and `verify-development` CI is the live page check. Fixture receipts:
  `fixtures/tabs/` + runbook §2.1.
- 🟢 **The PROPERTY PAGE (address dossier, §4.3+§4.3.1) is LIVE**: `homesignalmap.html?addr=…`
  reads `property_reports` (RLS on, public select, service-role writes), written by the
  engine's v17 ZIP-mode refresh — `canonicalAddr()` is the ONE normalizer (engine-side);
  both "Ln"/"Lane" filing variants collapse to the one key
  `2200 CALDWELL LN, DEL VALLE, TX 78617` (5 filings, 1 row). `sources_checked` lists only
  sources the refresh actually queried that returned empty at that address. ZIP-list
  `record ▸` on permit records routes to the property page; the external record link lives
  there. Verifier §4.5 covers every cached property page (record links, ≥2-evidence entity
  links, honest Also-checked).
- ⚠️ **Standing answer — MCP edge-function deploys have a ~30 KB payload ceiling**: the
  multi-file get-address-report deploy (~55 KB) reliably kills the tool permission stream.
  Deploy as ONE esbuild bundle (`esbuild index.ts --bundle --format=esm --external:jsr:*
  --minify-whitespace`) with a provenance header naming the repo commit; the repo's
  readable multi-file source stays the parked reference.


---

## ENVIRONMENT & UTILITIES HAS NO DATA CONTRACT — SO THE PAGE MAKES NO ENVIRONMENT CLAIM (2026-09-22)

**The community page's "Environment & utilities" group is not drawn**, and must not come back
until an authoritative Environment outcome exists. It used to render a count and, when empty,
*"No environment or utility notices on file for this ZIP yet"* — from
`changes.filter(/environment|utilit|water/i.test(category))`, a pattern over a value **no producer
has ever written**.

- **Measured 2026-09-22** (read-only `db-sql`): `app_changes.category` is exactly
  Government & civic **97,593** · Local News **62,171** · Planning & zoning **16,748** (sum =
  the 176,512 total); rows matching the old pattern **0 / 0 ZIPs**. The label exists in git only
  in the Phase-1 prototype seed (`seed/delvalle.js`, 2026-07-12), whose two examples say
  *"prototype placeholders pending the TCEQ/ECHO feed"*. `app_coverage_states` has no Environment
  state. So every page asserted a verified absence that nothing measured — #1307's defect class.
- ⛔ **NO CANONICAL ENVIRONMENT SUBJECT-MEMBERSHIP CONTRACT EXISTS.** Environmental facts live
  on OTHER planes and stay there: EPA/ECHO facilities → *Regulated facilities nearby* (⚠️ that
  ZIP-page section is retired 2026-09-25 — see the next section; facilities live on Map 1's
  Regulatory Records overlay);
  `Water districts & utilities` is a GOVERNMENT SUBSCRIPTION TOPIC → *Government & civic*;
  environmental Local News → *Local news*; utility-sounding permits → *Development*;
  `app_environmental_risk` has 0 rows; `gov_actions` (enforcement) has 0 rows. None of these is
  an Environment-section record, and moving or copying one here is not a fix.
- ⛔ **Do not restore the section through a category pattern, a keyword/title match, a flag or
  a ZIP list** — `test/environment-absence-requires-authoritative-outcome.test.mjs` fails on each.
  A keyword net is also measurably wrong: 50 government notices filed under OTHER topics carry
  "water" in the title (e.g. *Clean Water Services Board*).
- ✅ **What brings it back** is the separate architecture unit: canonical record identity,
  subject membership (one record, many sections — never a copied row), per-ZIP source coverage
  distinguishing VERIFIED DATA / VERIFIED ZERO / NOT ACQUIRED / READ FAILURE, and a reader the
  page consumes. That unit should rewrite §1 of the test to key on the outcome.
- Behavioural proof: `test/environment-absence.browser.test.mjs` hydrates a real generated
  document with every neighbouring plane populated (plus a row carrying the old category key)
  and asserts each renders once in its own section and nothing renders as Environment.

---

## WHAT'S CHANGING IS DEVELOPMENT · GOVERNMENT · LOCAL NEWS ⚖️ FOUNDER DECISION (2026-09-25)

**On the ZIP detail page, the Map and the What's Changing feed have different jobs.**

- **Map 1** exposes three independent dimensions — STATUS (Operating now · Approved · Proposed ·
  Lifecycle unknown), PROJECT TYPE (Data center · Industrial · Residential · Roads &
  infrastructure · Commercial · Civic & public · Other project) and REGULATORY RECORDS
  (Regulatory facilities). Regulatory is an overlay/attribute. **The Regulatory Records control
  and the purple R are correct and are unchanged.**
- **What's Changing** (`lib/community-page.js`) renders exactly **Development & growth ·
  Government & civic · Local news**. The standalone *"Regulated facilities nearby"* section that
  sat between Development and Government is **removed**, with its card template and the
  Development absence sentence's cross-reference to it (*"… the regulated-facility record below
  is the current public-record floor"*), and the `facilities_only` coverage banner's clause
  *"— the EPA-registered facility records below are live public data"* (a follow-up: the first
  merge missed it and left the banner pointing at a section that no longer exists).

**Why:** TYPE = what the entity is · LIFECYCLE = its current state · REGULATORY = an independent
R attribute · CHANGE = a qualifying real-world event. EPA/ECHO/FRS registry presence establishes
regulatory **inventory**; it does not by itself establish that anything changed. A future
qualifying event involving a regulated entity may appear in What's Changing with its regulatory
attribute preserved — that event architecture is a separate unit and is not built.

- **The data plane is unchanged.** `HS.data.facilities(zip, home)` is still read and still feeds
  `facTotal`, the *Regulated facilities* count tile in the summary strip above the lens cards
  (not inside What's Changing). `HS.facTypeBadge` / `HS.facLifecycleLabel` stay defined and
  tested as the shared facility presentation helpers.
- ⛔ **Do not restore the section on the strength of older tests or comments.** The tests that
  pinned its placement were narrowed rather than deleted — the data-plane half kept, the
  placement half inverted: `test/environment-absence-requires-authoritative-outcome.test.mjs`
  §4 D, `test/environment-absence.browser.test.mjs` (the EPA row renders in no What's Changing
  section, the strip tile still counts it, and the headings are exactly the three above), and
  the card-template checks in `community-facility-type-badge`, `facility-lifecycle-unknown` and
  `lifecycle-unknown-presentation`, which now exercise the helpers directly. Each new assertion
  was proven load-bearing by restoring the pre-change runtime (all fail) and re-applying (all pass).
- Out of scope and untouched: `development.html`'s own facility dossier heading and Map 1's
  `#kFac` counter label, both of which also read "Regulated facilities nearby".

## SALESHANDY CAMPAIGN ATTRIBUTION — ONE TOUCH DEFINITION, AGGREGATE CAMPAIGN STATS (2026-10-23, founder-approved design)

Measures how Realtor email campaigns (Saleshandy) turn into website visits, registrations, Development Activity
Reports and paying customers, **inside the existing Acquisition Dashboard** (new tab "15 · Saleshandy"; no new
dashboard, no Zapier). SQL of record, **parked, not applied**: `docs/saleshandy-attribution.sql`. Ingest half (the
daily sync): homesignal-ingest CLAUDE.md "SALESHANDY CAMPAIGN STATS".

- **Email links are plain first-party URLs, no redirect, open/click tracking OFF:**
  `?utm_source=saleshandy&utm_medium=email&utm_campaign=<campaign_key>[&utm_content=<step>]`. Campaign-level only:
  never an email, name or recipient id in a URL. Point them at a page that loads `shell.js`
  (`/development-activity.html`, `/`); the report page itself does not capture.
- **ONE definition of a touch: `lib/data.js` `HS.referralLib`** (`fromUrl`, `eventFields`). `shell.js::captureReferral`
  stores the FIRST touch (`hs:referral`, once) and the LAST TAGGED touch (`hs:referral_last`, refreshed by each campaign
  link). Labels are lowercased and must match `^[a-z0-9._~:/-]{1,80}$` or are dropped, so nothing person-shaped is ever stored.
  Conversions (signup, MAPS opt-in, area request) are credited to `HS.referralForConversion()` = the last tagged touch,
  else the first; `users.referral_*` still keeps the first non-null credit at the database level.
- **Visits:** one `campaign_landing` event per tab session per campaign (`public.events`, now with nullable
  `ref_source/medium/campaign/content`). **Reports:** `development-activity-reports.html` writes one insert-only
  `report_created` event, stamped from the same two localStorage keys, only for a saved report; it reads, never writes,
  browser storage (`test/development-activity-reports.test.mjs` 4d0). `report_snapshot` is untouched (immutable, and
  it must hold no customer context).
- **Dashboard:** `public.hs_saleshandy_metrics(p_days)` — `dashboard_admins`-gated, `authenticated` only, aggregates
  only (campaign label + counts; registrations/paying counted as distinct emails INSIDE the function and returned
  as numbers). Rendered by `lib/acq-saleshandy.js` (escapes every value; shows no opens/clicks; a rate with no
  denominator is a dash, not 0%). It reads live; it is not part of the snapshot blob.
- **APPLY ORDER:** apply `docs/saleshandy-attribution.sql` BEFORE this site change deploys — a client insert naming a
  missing column is refused and dropped silently. (The client only names `ref_*` when a campaign touch exists.)
- **Known limits, stated:** visitors before tagged links existed (and other devices; Safari may expire script-written
  storage after ~7 days) cannot be credited; **email security scanners fetch links even with tracking off**, so
  `visitors` can include scanner sessions — the count is "distinct browsers that ran our JavaScript on a tagged
  landing", not email opens. The dashboard's coverage card says how many registrations carry a campaign. The 73
  existing `users.referral_source` values are test data (`admin_test`, `bluesky/test-manual`).
- **Possible disclosure change for the founder:** whether `privacy.html` should mention first-party campaign
  measurement. Not edited here (legal wording).
- Tests: `test/saleshandy-attribution.test.mjs` (touch definition, event stamp, shell capture, report logger, SQL
  shape; mutation-checked), plus the SQL run against a disposable Postgres (apply, re-apply, gate, duplicate guard,
  label constraint, grants).

---

## SHARED REPORT: "Follow this property" RUNS INLINE, IN HOMESIGNAL'S OWN FLOW (2026-10-11)

`shared-report.html` stays isolated (one request, no shell, no account, no follow or sign-in code). Its top button (beside Download PDF, green primary; Download PDF is the quiet one) and the one in the bottom invitation share ONE state and ONE path. **Nothing opens or loads on page load.** A click moves one panel under the clicked button and creates a same-origin frame, `follow-embed.html#address=<address>` (fragment only, never sent to a server; noindex; disallowed in `robots.txt`; in `stage_site.py`'s named list). The frame is a normal shell page (`html.hs-embed.hs-follow`) that calls `HS.startFollowEmbed`, i.e. the SAME `HS.openHome` -> `HS.findHome` (Census) -> `HS.saveHome` -> `savePlaceRow` (idempotent by `app_properties_user_place_key`) -> `followCommunity` / `ensureAreaSubscribed`. The sign-in modal and address step are restyled inline (app.css untouched; styles live in the frame page). The address step is ONE line: the resolved property with **Confirm** / **Change** (Change returns to the pre-filled address). `HS.followEmbed` makes `saveHome` skip the place card, the reload and onboarding, and nothing else.

The frame tells the report page only `ready` / `height` / `following` / `unavailable` by `postMessage`; the page accepts a message only from its own frame (`e.source`) on its own origin, then flips BOTH buttons to "Following this property ✓". Nothing about the brokerage, agent, link or report goes into the follow, and the report is not re-fetched (no regeneration, no credit). With no address on file (private layer purged) neither button shows. The buttons' `href` (`https://homesignal.net/#follow=<address>`, handled by `index.html` -> `HS.consumeFollowHandoff`) is the no-script / frame-unavailable fallback and still works. **Known limit:** on a later visit the report cannot know the visitor already follows the property (it has no session); re-confirming returns the idempotent "existing" result and the button still ends at "Following this property". Events: `shared_report_follow_clicked` / `_completed`, no payload.

Pinned by `test/shared-report-follow-inline.browser.test.mjs` (behaviour in Chromium, fake Supabase), `test/shared-report-follow-inline.test.mjs` (shape), `test/shared-report-page*.test.mjs`, `test/shared-report-follow-handoff.test.mjs` (the fallback).

## DEVELOPMENT ACTIVITY REPORT, national-4 (2026-11-01): WHOSE RECORD, WHICH RECORD, AND MINOR WORK LISTED APART

Found preparing the NWMLS sample (3101 Western Ave, Seattle). All four rules live in the engine, `supabase/functions/_shared/national-report.ts`.
The report page only renders them, and a report saved before national-4 renders exactly as before. Test: `test/report-quality-national4.test.mjs`.
- **Every record names its publishing agency and dataset** (`source.agency`, `source.feed_ref`). Both come from
  `_shared/source-publishers.generated.json`, which is generated from the source registry's `jurisdiction`
  (`node scripts/gen-source-publishers.mjs`; `--check` runs in the suite).
  - Before this, 247 of 251 cleared sources showed no agency at all: the report printed only `report-rights.json`'s `attribution`.
  - ⛔ **That `attribution` is a credit line a publisher REQUIRES, and the file is generated.** Never add an agency name there; the
    rights suite fails on it. The view shows the credit line when one exists, otherwise "agency (dataset)". The coverage note lists every agency.
- **The agency's own record number** (`source.record_id`) is `app_projects.provenance.case_number` (hydrate now reads `provenance`).
  It is shown only when the record's official link carries the same number.
  - Records that share a title are told apart by it, e.g. three Ecology SEPA filings all titled "315 1ST AVE N".
- **Shortened titles** (`title_cut`): every connector stores a title cut at 120 characters (`SOURCE_TITLE_CAP`, pinned to the connectors).
  - A title at the cap ends in "…" and says the full description is in the official record.
  - Restoring the full text (and the SEPA `proposaldescription`) is an ingest change and was not made.
- **Minor building work** (`scope.key = 'minor_work'`): interior, single-unit, like-for-like repair and small-fixture permits go in their
  own section with their links. They get no map number and stay in the totals.
  - The record's own words must show it, and any significance phrase wins (new, demolish, change of use, land use, stories, addition…).
  - Roads & infrastructure is never minor.
  - Measured on a national 1% sample (28,301 records): 605 flagged (2.1%), and all 45 sampled hits were genuinely minor.

## DEVELOPMENT ACTIVITY REPORT, national-5 (2026-11-02): FIXES FROM THE 3101 WESTERN AUDIT

All 47 records were re-checked against live agency data on a runner. Addresses, distances, directions, agency stages, record numbers and links all
matched. Five presentation errors were fixed universally. Test: `test/report-quality-national5.test.mjs`.
- **A status the agency did not publish is never printed as the agency's.** A source with no status column stores its connector's `status_const`
  as the stage. The generated publisher file now carries that constant, and `agencyStage()` withholds it (`publisher_stage` null,
  `publisher_stage_unpublished` true). The card then says "The agency publishes no status for this record." Example: the WA SEPA Register showed
  "Source agency status: proposed".
- **A date says what it is when the registry says so** (`file_date_label`, carried to the report as `date_label`). The SEPA Register's only date is
  `publisheddate`, so it reads "Published in the SEPA Register", not "Filed".
  - ⛔ **Do not change `file_date_kind` to fix a label.** A `date_kind` change is a material ledger change, so it would fire "Status changed" on
    every record of that source.
- **"Phase Issued" is an issued permit** (stage-evidence-2). "Approved to Occupy" is unchanged, deliberately.
- **Seattle's "Institutional" permit class maps to Civic/Public** in both Seattle entries. It was Commercial on 171 rows in 24 ZIPs, e.g. the
  Pacific NW Ballet's Phelps Center and the Monorail station. The stored rows change when `get-address-report` is next deployed and each ZIP
  refreshes. A type change is not a material ledger event.
- **Change History shows the same stage words as the record's card**, and labels HomeSignal's own status "HomeSignal status".
- **Map markers that would overlap are set apart** (`spreadMarks`), each with a thin line to its true spot. Measured on the sample: 7 numbers were
  unreadable before the fix and none after.

## DEVELOPMENT ACTIVITY REPORT, national-6 (2026-11-02): OCCUPANCY APPROVED IS ITS OWN STAGE ⚖️ FOUNDER

An agency stage that says occupancy was approved is shown as **"Approved for occupancy — business opening not verified"** (chip and legend:
"Approved for Occupancy", hollow square on the map), never Approved / Coming and never Operating / Built. Found on the 3101 Western sample:
Seattle record 7108878-CN, agency status "Approved to Occupy", read as Approved / Coming.
- **Decided in the report engine** (`national-report.ts` `OCCUPANCY_EVIDENCE`, `presentationStage`, stage-evidence-3), not in the registry's
  status map: moving the stored status would make the change ledger record a "status changed" event for each record that never happened.
- **A closed list, measured on all production development rows (2026-11-02):** the only occupancy words filed under Approved were Seattle
  "Approved to Occupy" (3), Arlington TX "TCO Issued" (56) and Mesa AZ "Temporary C of O" (7). Every other occupancy word is already Operating.
- The chip and legend entry appear only in a report that has such a record; a report saved before national-6 renders as saved.
- Map 1 still draws these records as Approved (its lifecycle is unchanged). Test: `test/report-quality-national6.test.mjs`.

## DEVELOPMENT ACTIVITY REPORT, national-7 (2026-11-02): ONLY DOCUMENTED NEIGHBORHOOD-FACING CHANGES ARE LISTED

Founder brief "Universal Development Activity Report corrections". Jody is not a permit inventory. Record: `docs/report-quality-national7-2026-11-02.md`.
Tests: `test/report-quality-national7.test.mjs` on `test/fixtures/report-quality/seattle-3101-western-2026-11-02.json` (a read-only production capture).
- **`relevance()` in `_shared/national-report.ts` judges every record BEFORE anything is built** (sections, counts, map, history, the Watch, which reads
  `assemble().intelligence.projects`). Included records carry `relevance.basis` (new construction, demolition, site work, change of use, land use,
  addition, substantial or building-wide exterior work, street access, public facility, nightlife use, temporary event, or a Type that is itself the use).
  Routine work and records whose words establish nothing are left out and kept in `relevance_review` (no customer surface reads it). A bare "remodel",
  "repair" or "alteration" decides nothing on its own; significance outranks routine words.
- **Residential records consume `lib/residential-qualify.js`** through `_shared/residential-qualify.generated.js` (`node scripts/gen-residential-qualify-module.mjs`;
  the test fails when the copy differs). Do not restate residential rules in the report.
- **The Minor Building Work section is gone**; the view also hides an older saved report's `minor_work` records.
- **Stage wording:** "Permit issued" or "Under construction" from the agency's own word (never both on one record), "Approved" (not a construction
  permit), "Completed (agency record)" (not occupied/open). A stage the agency did not publish (a connector `status_const`) gives no stage unless the agency
  published an issue date; a temporary event gives no stage. The national lifecycle engine is unchanged.
- **Quality-of-life notes are per record** (`recordNote` keyed on `relevance.basis`); heavy-facility sentences stay.
  ⚖️ **Founder (2026-11-02): a note may never name fewer impacts than the Type sentence it replaced.** So `qolImpact` puts the record line first and
  the Type's own sentence (`QOL_BY_TYPE`, unchanged from national-6) after it. A report saved before national-7 (no basis) reads the scope-only
  sentence; the founder accepted that ("this is fine"). Pinned by national7 E2.
- **Temporary activity is judged on its documented window** (`temporaryTiming`): earliest to latest date in the record's fields or text, set-up and removal
  included. Upcoming and under way are listed; ended is left out unless a separate continuing scope qualifies; `temporary_timing_not_stated` when the
  full record has no dates; `temporary_timing_not_captured` when ingestion cut the text and stored no description. Bumbershoot 2026 is the last kind:
  its official record says removal by 9/8, the stored title is cut before that. The fix is connectors emitting the full description as `scope_text`.
- **Occupancy (#2526) runs after relevance**: an occupancy approval for routine work is not listed; TCO / Temporary C of O keep "Temporary".
- **Sources that publish a work description in a column the title never read now carry it as `scope_text`** (2026-11-02, `sources/scope-text.ts`,
  one helper used by all five connectors; `column_map.scope_text` on Brunswick, Durham, Cleveland, Sioux Falls, San Jose, Arlington TX, both Seattle
  permit datasets and the WA SEPA register). Cut at a word at 300 characters; emails and "User: …" account names removed; never a comments, notes,
  conditions or party column (test 3c). The ledger ignores `scope_text`, so no change events. Takes effect per ZIP on its next rolling refresh.
- ⚠️ **Measured on a 5,000-record national sample: 34% included, 23% routine, 43% relevance not established**, mostly families that publish no work
  description (Brunswick NC, Sioux Falls, San Jose, Loudoun ...). Areas served only by those sources get thin reports until ingest adds a description column.
- ⚖️ **The overview puts the largest new buildings first (founder 2026-11-02, "rank biggest impact developments first", "yes build nationally").** The engine
  reads each record's documented scale (`documentedScale`: units, stories, square feet, from the record's own words; never estimated, never from an existing
  building, never an address like "28467 Unit 1517") into `relevance.scale`. The view gives up to 4 of the 6 lines to new buildings largest first (units, then
  stories, then floor area; no stated size goes last), then changes of use that state units; the last lines stay one per kind. Test: `test/report-overview-scale.test.mjs`.
- ⚖️ **PARTNER-SAMPLE REVIEW, 2026-11-03 (founder, on the site-generated 3101 Western Ave PDF): applied in the shared code, `relevance-3`.**
  - Impact notes are the record's own scope only; the Type sentence (`QOL_BY_TYPE`) is no longer appended (supersedes the 2026-11-02 rule). A completed
    record says the work is recorded as completed, never "while the work is under way".
  - A temporary structure/market/booth/kiosk/canopy/exhibit/platform/seating/inflated structure is temporary activity (`TEMPORARY_INSTALLATION_RE`), never
    new construction; temporary activity keeps its agency stage (duration and stage are separate). The overview gives its documented window, the agency
    status and "Not confirmed: whether or when the installation or activity takes place".
  - A change of use that also builds a new building ("Construct new mixed-use building") is `new_construction` with its use and scale.
  - Change History prints Jody's stage in the report's words (Operating → "Completed (agency record)"); the ledger keeps the internal values. The legend and
    Stage chips split "Permit issued" and "Under construction"; a "Stage not stated" chip makes the chips add up. The printed PDF shows no filter chips.
  - The overview lists each street address once and its note states the selection method. Titles use the agency's full description when the feed cut the
    name or the name is only the address (SEPA). `@page` defines its own header; the subject loses a trailing comma; one read date is "on <date>".
  - Not changed: Jody Type labels (one classifier, `lib/project-type.js`, shared with Map 1) and the workspace name in the header (the account's own).
  - Tests: `test/report-partner-review.test.mjs`, `test/temporary-installation.test.mjs`.
- ⚖️ **Decided 2026-11-02 (founder "agree do all"): a fourth outcome, `NO_SIGNIFICANT_CHANGES`, "No significant nearby changes found"** (`activity-outcome-2`).
  An empty report whose records were all read and left out by the relevance rule says what Jody checked ("Jody checked N official records within R of
  this property. All of them describe routine work, such as interior remodels, repairs and office fit-outs. None documents a change the neighborhood would
  notice."), counted by kind from `activity.records_judged`. Nothing judged stays "No data ingested". **It never uses a free report** (`credit-rule-2`):
  these reports were "No data ingested" before, so charging did not change; making it charged is a separate founder call. Tests: national-report 10a2/11d2, the report view's tests 5l2-5l5, national7 R3.

## INDEXNOW / EVENT-DRIVEN SEO FRESHNESS — ONE SEMANTIC PAGE AUTHORITY (2026-10-07)

**Notify a search engine only when a public page meaningfully changed, only after the new bytes are
live.** Full record: `docs/indexnow-seo-freshness.md`. The rules that must not be re-derived:

- **ONE authority: `scripts/page_semantics.py`.** `gen_zip_pages.py` hands every document it renders to
  `PageState`; the fingerprint is taken from the SAME string that is written. Never add a second
  "which page changed?" path, a per-source IndexNow call, or a hand-kept URL list.
- **Not content, therefore not in the fingerprint:** the build day (the renderer gets `BUILD_DAY_TOKEN`,
  replaced only at write time), a TRACKED project's `as_of` (the plane producer sets it to today daily and
  calls it bookkeeping), script/stylesheet `?v=` keys, CSP/base/viewport. Moving any of these
  re-announcing ~28,000 pages is the failure this prevents. `S`, `G`, `X0` in `test/indexnow-delta.test.mjs`.
- **The baseline is the previous LIVE state, read before the build** (`page_semantics.py fetch-baseline`,
  cache-busted, validated). 404 = seed = notify nothing; any other failure FAILS the build (an unreadable
  baseline is not a first run). After the deploy the live file is the new state, so it cannot be read then.
- **Order: baseline → build → gates → deploy → prove live → notify.** `indexnow` is its own job
  (`needs: deploy`); a failure there cannot touch the deployment. `deploy` must never mention IndexNow.
- **`indexnow.txt` is the ONLY new permitted root artifact**; the key is written on main builds only and
  must appear in no other file. No `INDEXNOW_KEY` = skip, never fail the deploy.
- **A freshness run may skip the deploy only if the semantic state is unchanged AND the live build is this
  commit** (`decide()`): a freshness run can replace a pending push-build in the concurrency group.
- **`lastmod` moves only when the fingerprint moves, and is omitted when unknown** — never the build day.
- Query-string map URLs (`homesignalmap.html?zip=`) and `community.html?zip=` are never submitted.

## ACQUISITION ATTRIBUTION — ONE CHANNEL DECISION, DERIVED REPORTS (2026-10-23)

The Acquisition Dashboard counts by channel through ONE reader, `public.hs_acq_channel_report` (America/Los_Angeles days and weeks, UTC storage),
and ONE classifier, `public.classify_channel`. The browser (`lib/data.js` `HS.attr`) only reports utm values, the referring HOST and the landing PATH.
Full record, gaps and Phase 2 tags: `docs/acquisition-attribution-2026-10-23.md`; SQL of record `docs/acquisition-attribution.sql`.
- ⛔ **Never classify a channel in the browser or in a second query.** `unknown` is never counted as `direct`; history before tracking is
  `not_collected` and is never backfilled.
- ⛔ **The report page is not touched.** It calls no extra RPC and keeps no extra storage (`test/development-activity-reports.test.mjs` 3b/4d).
  Reports are credited at READ time to their brokerage's single active member's account touch; issuance does not record who made a report.
- Count reports from `report_snapshot`, not from credits. Exclude admins and test signups through `analytics_exclusion` (user ids, no emails).
- `attribute_report()` and the empty `report_attribution` table are retired and inert (a `DROP` hung through the MCP connection).

## DEVELOPMENT DOSSIERS: /development/<state>/<project_key>/ (2026-10-29) — BUILT, SQL NOT APPLIED

One page per real-world development, built from REVIEWED links to objects HomeSignal already stores. Design:
`docs/development-dossier-design-2026-10-29.md`; SQL of record `docs/development-dossier.sql` (NOT APPLIED; needs
`docs/resolved-projects-display-name.sql` first); renderer `scripts/development_pages.py`; publisher homesignal-ingest
`scripts/publish_development_dossiers.mjs` (dispatch-only).
- **Only a reviewer publishes.** `development_project_link` and `_statement` are append-only. A job can only propose a
  candidate. Every decided row must name a current `development_reviewer` with that scope (trigger). Only grades a/b are
  approvable, and a link naming a private person never is. At most one current defining record. The role must fit the
  object kind.
- **Nothing is re-decided.** Facts are joined from the owning tables in `development_dossier_snapshot()`, and the Type
  and lifecycle come from `lib/project-type.js` on the defining record (`scripts/dossier-type.mjs`). A project needs no
  `app_projects` row (a DC entity can be the defining record).
- **One name.** A project that links a land assembly takes `resolved_projects.display_name`, and a second name is
  refused. A descriptive name (basis `descriptive`) says so on the page.
- **The header and footer are the site's own (founder, 2026-11-01).** `development_pages.py::site_chrome` reads them from
  `partials/shell.html` and their rules from `app.css` / `layout.css` at build time, so they cannot drift. The phone Menu opens with a
  checkbox. Test 3d in `test/development-pages.test.mjs`.
- **Share, Sign in and the account avatar are back in the header (founder, 2026-11-06: "where is share button and login").** The page
  does not load `shell.js`; its scripts are `lib/share-modal.js` and `lib/dossier-header.js` (CSP `script-src 'self'`, no inline
  code). A session stored in this browser shows the initials avatar (to My Places), else Sign in is a plain link to
  `/?signin=1&return=<page>` (works without the script). Test `test/dossier-header.browser.test.mjs`.
  - ⛔ **Share opens the SITE's Share box, never a page-specific one (founder, 2026-11-06: "this is share button on website how
    can you make such a mistake").** The first version opened the device share sheet. Now the build copies `#shareModal` from
    `partials/shell.html` (inline handlers removed) and its rules from `app.css`, and the 12 targets come from
    `lib/share-modal.js`, which `shell.js` also loads (on demand) for every app page. Do not add a share list anywhere else.
    Tests: `test/dossier-header.browser.test.mjs`, `test/alerts-save-topics.browser.test.mjs` §4.
- **No other script.** Follow opens `follow-development.html` (noindex), which uses `HS.toggleFollow`
  (`app_follows` target_type `development`). Development follows are not yet listed in My Places.
- `pages.yml` fetches `email-assets/seo/development-dossiers.json`; a missing object (Storage 400 `not_found`) means
  none yet, and any other failure stops the build. Family sitemap `development`.
- Tests: `test/development_dossier_pg` (`development-dossier-suite.yml`; 41 checks, 11 mutations),
  `test/development-pages.test.mjs`.
- **Map 1's land card links to the land's published page (2026-10-30).** The build writes
  `development/land-index.json` (`development_pages.land_index`: land ref → {path, name}, from the
  approved land links in the published snapshot; a land linked from two pages is left out; no file
  when nothing is published). `homesignalmap.html` reads it once per ZIP load (`devPageFor`); a
  failed read, a bad path or no name means no link. Tests: `test/map1-land-card-from-data.test.mjs` d1-d12.
  Map 1 already drew the Stratos parcels (82, ZIPs 84336 and 84307) before this; the Compute Atlas point
  for the same project is 45 miles from them, which is why it is not pinned.

## DEVELOPMENT DOSSIERS: OFFICIAL RECORDS AND NEW ENTITIES ARE PROPOSED DAILY (2026-10-30)

Founder: *"the code needs to account for integrating new entities that pop up"* and *"build ingest of all
official records so you do not miss things like change and amendments"*. SQL of record
`docs/development-official-records.sql` (after `docs/development-dossier.sql`); fetcher homesignal-ingest
`scripts/ingest_official_records.py` (`ingest-official-records.yml`, daily 12:23 UTC).
- **`official_record` / `_observation` (append-only) / `_party`**: the records a dossier's links point at (today
  the Utah change record and the base water right's document folder), every changed reading, and the
  ORGANIZATIONS each names with the record's words. People, family trusts and owner addresses are never stored
  (`development_entity_is_organization`, checked by the write function and the table).
- **`official_records_ingest(payload)`** is the one write path (service_role). Something that leaves the source is
  marked removed, never deleted.
- **`development_propose_from_records(job)`** proposes CANDIDATE links only: parties of linked change records,
  anchor-parcel owners, verified governing bodies, action documents in a linked right's folder (a year before the
  filing onward, or new since first read; never protests, letters of concern or correspondence), and new filings by
  an entity the project already links. Anything linked in any state, rejected included, is skipped. Names match
  through `development_entity_keys` ("Inc." = "Incorporated", "(MIDA)" = "MIDA"). Review on tab 18.
- Tests: `test/development_official_records_pg` (`development-official-records-suite.yml`; 21 checks, 12 mutations).
- **An open protest window gets the agency's own form on the dossier page (founder, 2026-11-01).**
  `development_water_protest(ref)` (official-records SQL; a do-nothing stand-in in the dossier SQL until that file is applied)
  reads the change record's `protest_end`, and the snapshot carries it as `facts.protest` on each water filing. Which agency
  form and guide is named per source in that function (Utah: Division of Water Rights "Protest of Application", $15 fee);
  the renderer names no agency. The page shows the box in its header while `protest_end` >= the build day, and drops it the
  day after. Tests: `test/development-pages.test.mjs` 3c, suite checks 20-23.
- **SEO/editorial review (founder, 2026-11-06), all in `development_pages.py`, one code path for every dossier:**
  - **A summary under the H1** (`_derived_summary`), assembled only from reviewed links: the Type and lifecycle from the
    defining record, the master developer and governing body, each water filing with its stated status ("That status is for
    the water-rights application, not for the development as a whole"), and the associated-parcel count. Every sentence
    carries its source. A reviewer `summary` statement replaces it.
  - **No contradictory gaps:** an open protest window is listed under What's next (`_protest_deadlines`), and the gap list is
    one line per gap, only for "What changed" and "What's next" (and a missing summary).
  - **Title** `page_title` (#2644, 64 characters at most, no Type word): "<name>, <County>, <State name> | HomeSignal",
    else the two-letter state, else the name alone. With no reviewer summary, the description lists what the page holds.
  - **Source citations have no `nofollow`** (`_src`); the Follow and protest-form actions keep it.
  - **Timeline is events:** a water filing and the same-day documents naming its number are one event with each document
    as a source; news is labelled "Reported" / "News report".
  - Entities are grouped; "Map & land" is "Associated land and parcel maps"; the footer gives the record dates and links to
    how-it-works and contact.
  - **Bluesky updates:** only reviewer-linked posts (`bluesky_post` links), newest five, text without links or hashtags,
    "View post on Bluesky", plus `facts.source_url` when present. Never timeline events.
  - Tests: `test/development-pages.test.mjs` 3e.
- **Sections are expandable tiles (2026-11-06, founder).** Under the page header every section is a closed `<details>`
  tile (`development_pages._tile`): icon, heading, a one-line description with counts from the page's own lists, a chevron.
  Order: Project overview, What changed, What's Next, Community impacts (only when an `impact` statement exists), Project
  Timeline, Organizations & People, Official Records (documents plus the related record pages, `#records`), Land & Maps,
  HomeSignal Coverage. Empty tiles are not drawn; gaps are still listed once in `#not-yet`. The name, place, Type,
  lifecycle, summary, Follow and an open protest window stay in the page header, never in a tile. The sticky jump list is
  gone. Each section id sits on the tile BODY (inside `<details>`), so a link to `#timeline` etc. opens the tile through
  the browser's own fragment reveal (checked in Chromium); no script. `.tiles` is `minmax(0,1fr)` or the video reel's
  max-content width widens the page on phones. Tests: `test/development-pages.test.mjs` 3f,
  `test/development-pages-tiles.browser.test.mjs` (fixture shared via `test/lib/development-pages-fixture.mjs`).

## IMPACT STORIES, TAB 17 (2026-10-25): built from the founder's v2.4 handoff

A separate emotion-led story workflow: Library -> Intake -> Story Outline -> Script & Shorts -> Media -> Distribution ->
Results.
- ⚖️ **ONE INTEGRATED NARRATIVE (founder, 2026-10-26).** Fear, Anger and Motivation are not competing choices. Step 2,
  Story Outline, always shows all three sections (FEAR: what could affect residents? ANGER: what deserves scrutiny?
  MOTIVATION: what can residents do?), each with its beat, supporting records, counterevidence, unknowns, evidence
  status (Supported / Needs qualification / Omitted) and proposed narration, plus the eight-act integrated outline with
  running times. ONE approval, `narrative`, covers the arc, outline, main script, QOL, both Shorts and packaging
  (founder: "single integrative narrative"). `hs_impact_story_angle` is retired (raises a readable message);
  per-section notes go through `hs_impact_story_section_revision` as story events, and a Claude Code session rewrites
  the draft from them. Old per-part approval rows stay as history and can no longer be decided.
- Page `lib/acq-impact-stories.js`; SQL of record `docs/impact-stories.sql`; engine homesignal-ingest `impact/` +
`impact-story-job.yml`. Tabs 11 and 16 are untouched; the catalog only READS `youtube_video_reviews` slug/title.
- Every slow action returns a job receipt (`impact_story_jobs`, one active per story, idempotency key = story|kind|version|
  scope|pack). Versions are immutable rows; saves use an expected-version lock.
- The one approval is effective only while the narrative's md5 is unchanged, the engine passed it on the current version
  against the current pack, and the pack is <= 30 days old. Any edit inside the narrative needs approving again.
- ✅ **RENDERING AND MEDIA REVIEW ARE BUILT (2026-10-26, handoff v2.4 M3).**
  - **Render.** `hs_impact_story_render` dispatches one job of kind `render`, keyed by story, version,
    narrative hash and renderer version, so a double click never renders twice. It needs the narrative approved.
    The engine is homesignal-ingest `impact/render/` and `impact-story-render.yml`.
  - **Storage.** Files land in the PRIVATE bucket `impact-media`. The only read policy is admin-only, and the
    page downloads each file as a blob (the CSP allows only `blob:` media).
  - **Records.** `job_complete` records one `impact_story_assets` row per file (main, short_a, short_b,
    thumbnail), each with its checks, QC stills and shot list. The main video and the thumbnail are required.
  - **Review.** Media Review approves or requests a fix (note plus m:ss) per file, through
    `hs_impact_story_media_decide`. Decisions are append-only.
  - **Staleness.** A file made from a different narrative hash than the current approval is stale and cannot be
    approved.
  - ⛔ **Destination approval, publishing and metrics are NOT built.** There is no publish button. Export lists
    the approved files for a manual upload.
- Apply order (render):
  1. Merge the ingest render engine first, because the Render button dispatches `impact-story-render.yml` from `main`.
  2. Apply `docs/impact-stories.sql` (bucket, tables, functions).
  3. Deploy the page.
- ⚖️ **V3, THE EMOTIONAL DISCOVERY ENGINE (2026-10-27, `impact-story/3`; engine homesignal-ingest `impact/storycraft.py`).**
  Story Outline shows, for a V3 draft: what residents could lose (findings by area, each with its strength of evidence),
  the conflict, the protections, whether residents can still take part, the three concepts (concern, accountability,
  empowerment) with their scores and arcs A-F, the selected one, and the quality gate. "Lead with this concept instead"
  records a `concepts` revision note (no paid API; a Claude Code session rewrites the draft). Script & Shorts gains a
  "Visual plan & assets" tab: every shot's picture, its feeling, camera and source, each photo's license and credit
  (from the engine's check report), missing pictures flagged, and the Shorts timing. `_hs_is_artifact` adds discovery,
  concepts and selection to the one approval ONLY when present, so a v2 body hashes as before (pg checks 13a-13d). Render
  key is `impact-render-2`. Apply order: this SQL first (backward compatible), then the page, then the ingest engine.
- ⚖️ **QUALITY GATES IN MEDIA REVIEW (2026-10-27; engine homesignal-ingest `impact/visual_gate.py`, `impact/currency.py`,
  `impact/assets/acquire.py`).** A file whose `qc.quality.ok` is false is `blocked` and cannot be approved; Media Review shows
  each video's failures, required actions and metrics against targets (planned storyboard and the rendered file frame by
  frame), the latest-development check, and a render the engine stopped (missing essential photo / outdated status) with
  licensed Commons candidates. `hs_impact_story_choose_asset` accepts only a candidate that blocked render recorded
  (`impact_story_asset_choices`, append-only, newest per subject wins); the choices are frozen into the next render job's
  input and its key (`impact-render-3|<md5 of choices>`). `hs_impact_story_job_fail` gained `p_result` (old callers still
  work). Files rendered before the gates carry no quality report and are not blocked by it. pg checks 12r1-12r7.
- Apply order (integrated narrative): apply the SQL, deploy the page, then merge the ingest engine, so the page and the
  data never disagree. Tests: `test/impact_stories_pg/` (84 checks + the upgrade path),
  `test/impact-stories.test.mjs`, `test/impact-stories.browser.test.mjs`.
- ⚖️ **VISUALS STEP: ONE APPROVAL FOR EVERY PICTURE BEFORE RENDER (2026-10-29; plan homesignal-ingest
  `docs/impact-visuals/PLAN-v3-2026-10-29.md`, P2).** The workflow is Script & Shorts → **Visuals** → Media Review.
  - **Prepare:** `hs_impact_story_visuals_prepare` queues a job of kind `visuals` on the render workflow. It renders one
    still per shot with the video's own compositor (no video) and writes JPEG previews to
    `impact-media/<story>/visuals/<job>/`. The bucket now also allows `image/jpeg`.
  - **The set:** `job_complete` records an immutable `impact_story_visual_manifests` row. Every shot is `clear`,
    `flagged` (worth a look) or `blocked`.
  - **When the set is out of date:** `_hs_is_visuals` reads it as `stale` when the narrative, the sources, the photo
    choices or the renderer moved.
  - **Approve all visuals:** `hs_impact_story_visuals_approve` is ONE action, append-only in
    `impact_story_visual_events`. It re-checks on the server:
    - it is the current set and the hash the page showed;
    - no shot is blocked;
    - every photo has its license, file, checksum and cleared rights;
    - every preview is inside the job's folder;
    - the engine's preview-equals-render self-check passed.
  - **Render** now requires approved visuals. It freezes `visual_manifest {hash, opts}` into the job and its key, and the
    engine refuses a plan that hashes to anything else.
  - **Other photos:** `hs_impact_story_choose_asset` also takes the alternatives a finished visuals job offered. A new
    choice makes the set stale.
  - **The page:** the contact sheet lists shots that need you first, has a Main / Short A / Short B / Thumbnail switch, and
    loads previews as blobs, only those on screen.
  - **Use your own photo (2026-10-30, P2).** The Visuals step has an upload form per subject (`discovery.subjects`):
    JPEG or PNG under 15 MB, a credit shown on screen, "this photo shows this site" (else REPRESENTATIVE), and the
    statement "I own this photo or have permission to use it in JODY Tracks videos." (the same words the database stores).
    - The page hashes the file (SHA-256) and uploads it with the admin's own session to `impact-media/<story>/uploads/<uuid>`.
      Storage policy `impact_media_admin_upload` allows exactly that: an admin INSERT into an uploads folder, `.jpg` or
      `.png`. There is no update or delete policy.
    - `hs_impact_story_upload_photo` then checks the subject, the stored file's size and type, and the statement, records
      it in `impact_story_uploads` (append-only), and makes it that subject's photo choice (`upload_id`; a choice now
      comes from a job or an upload, never neither). Previews then read stale, as for any new choice.
    - The engine (homesignal-ingest `storycraft.upload_problems`, `assets.storage_get`) checks the sha256 against the
      bytes and decodes the image under the pixel limit before showing it.
    - Apply order: merge the ingest engine first, then apply this SQL, then deploy the page.
  - **Reject a photo (2026-10-30, founder: "reject all photos in act 5, 6, 7").** Each still that shows a photo has
    "Reject this photo", and each act has "Reject every photo in this act".
    - `hs_impact_story_photo_reject` only accepts a photo the NEWEST previews show. Rows go in
      `impact_story_photo_rejections`, which is append-only; the newest row per photo decides.
      `hs_impact_story_photo_restore` ("Use it again") undoes a rejection.
    - `_hs_is_choice_key` adds the rejected ids to the key, but only when there are some, so older previews stay current.
      Prepare and render both freeze `rejected_photos` into the job input.
    - The engine (homesignal-ingest `impact/render/plan.py`, `job.rejected_files`) shows the photo nowhere in that story.
      It searches new licensed candidates for the photo's subjects, leaves the rejected file out, and offers them under
      "Other licensed photos".
    - A rejection removes the photo from every shot that uses it, in every video.
    - **Approve / Reject / Need new photo under every shot** (founder, same day: "i need an approve, reject, need new
      photo, under every picture"). `hs_impact_story_shot_decide` writes to `impact_story_shot_decisions`, which is
      append-only and tied to the manifest id and hash; the newest decision per shot counts.
      - Reject on a shot with a photo also rejects that photo.
      - Reject on any other shot needs a note, and it blocks "Approve all visuals" (state `needs_fixes`) until that shot
        is approved or the previews are prepared again.
      - Need new photo adds the shot's subject to `more_photos_for`, which the next Prepare carries to the engine as a
        new search.
      - Not built: alternatives shown already composed into the shot. They are shown as photos.
    - pg checks 12V19-12V29.
  - ⚖️ **NO ILLUSTRATIONS (founder, 2026-10-30).** The engine never draws a picture (homesignal-ingest CLAUDE.md, V3
    "NO ILLUSTRATIONS, EVER"). A shot with no photo carries `photo_needed`, shows its record, and the page says "No photo
    yet: showing the record. Choose a photo below." No page text may offer or describe a drawing (browser test).
    A picture set that still carries a drawn shot (made before the engine change) reads `stale` and is refused by
    approval (`_hs_is_visuals`, `hs_impact_story_visuals_approve`; applied 2026-10-30; pg check 12V30).
  - **One status bar, kept approvals, duplicate-photo warning (founder, 2026-10-30: "the ui design is bad").**
    - The top of the Visuals step (`#is-visbar`, `visStatusBar`) always says where things stand and the one next step,
      with the action buttons in it. While a Prepare runs it says when it started, that it usually takes 8 to 15 minutes,
      and that the pictures below are the previous set.
    - `_hs_is_visuals` returns `carried_decisions`: an Approve on the previous previews is shown again ("Approved earlier
      (same picture)") on a shot whose picture did not change. "Same picture" is `_hs_is_shot_print(shot)`: photo
      checksum (else id), layout, on-screen text, map, label, cited records, drawing and missing-photo note. Narration and
      timing are left out. Only Approve carries; a decision on the new previews replaces it. It is shown only: the one
      "Approve all visuals" is unchanged. pg checks 12V31a-c.
    - ⚠️ In that query, name every `jsonb_array_elements` output column (`e1(v)`, `e2(v)`). With two laterals each
      aliased `sh`, the second lookup's unqualified `sh` resolved to the FIRST lateral's column, so it compared a shot
      with itself.
    - When one photo is used for two subjects (choices or planned shots), the bar names the photo and both subjects.
      The engine half (homesignal-ingest #981) keeps such a photo for both subjects; before it, the second choice
      replaced the first and Stratos's Prepare stopped on "no licensed photo yet" for the Great Salt Lake.
  - **A set of photos per subject, approve per act (founder, 2026-10-30: "i should be able to click on a bunch of photos
    i approve and you can select the best fits. then approve under each act").**
    - **Photos:** "Add to your photos" adds a photo to its subject's set; it no longer replaces the one before.
      `impact_story_asset_choices.action` is `add` or `remove`; a photo is in the set while its newest row is `add`
      (`_hs_is_choices`). `hs_impact_story_unchoose_asset` takes one out. "Your photos" lists the whole set, each with
      Remove. The engine already picks the best fit per shot from a subject's photos.
      - Measured offline on Stratos: 1 photo per subject → 50% real imagery, 5 distinct photos; 2 per subject → 81%, 10.
    - **Upgrade:** the first apply adds the column and a `remove` row (actor `system:photo-set-migration`) for every
      photo the old newest-per-subject rule had replaced. Nothing a founder replaced comes back, and each story's set
      equals what it showed before. One photo per subject gives the same choice key, so current previews stay current.
    - **Approval:** each act (Short beat, thumbnail) has "Approve this act" (`vapprovegroup`). It approves every shot in
      that part in ONE call, `hs_impact_story_shots_approve` (2026-11-01): every shot is saved through
      `hs_impact_story_shot_decide` in one transaction, or none is, leaving any shot already rejected or asked a new photo for.
      Approving the last part calls `hs_impact_story_visuals_approve`, which still re-checks everything on the server.
      The per-shot Approve button is gone (Reject and Need new photo stay); "Approve everything at once" remains in the
      status bar.
    - Tests: pg 12V32-12V34 and the upgrade check in `run.sh`; `test/impact-stories.browser.test.mjs`.
    - **A bar pinned to the bottom of Visuals says what is happening and what to click next (2026-11-01, founder: "there
      need to be something that tells me something is processing or what to do next").** `visDock` (`#is-vdock`, sticky):
      pictures approved of all, parts approved, the next part by name with a "Go to" button, "Approve the visuals" when every
      part is done, "Render the videos" once approved, and a spinner with what is saving or how long previews take. While an act
      saves, its button reads "Saving…" and is disabled (`setBusy`). After an act is approved, the page moves to the next part
      still waiting. Measured on Stratos before this: the founder approved Acts 1-3 (9 of 33 pictures) and read it as everything.
    - **Rejecting asks in the page, never in a browser pop-up (2026-11-01).** Reject under a shot, and "Reject every photo
      in this act", open a note box in place (`S.vask`, `askBox`) with Reject and Cancel; nothing is saved until Reject is
      pressed. A shot with no photo needs a note, and the box says so. "Reject every photo in this act" saves through
      `hs_impact_story_photos_reject` in one transaction. Both new functions fall back to the one-at-a-time calls if the
      database does not have them yet (PostgREST `PGRST202`). Other steps still use the browser's dialogs. pg 12V35a-e.
  - ⚖️ **THE CODE FINDS THE PHOTOS (founder, 2026-11-04: "i never upload. the code is responsible for finding pics").**
    A visuals job whose manifest carries `auto_choices` (photos the engine found and used for an essential subject with none,
    homesignal-ingest `job.py::_prepare_with_found_photos`) has them recorded by `hs_impact_story_job_complete` as the story's
    photos (actor `system:auto-photo`; only complete licensed entries, never a rejected or already-chosen photo). When the
    founder changed nothing while the job ran, the manifest's `choices_key` is the key WITH them, so the previews read current.
    A stop for a missing photo now means the search found nothing usable: the page says so and asks for no upload. pg 12V36.
    **Apply order: this SQL before the ingest engine merges.**
  - **Not built yet** (P2 follow-ups): crop.
  - Hot Topics' "Create video" now says to approve the visuals first.
  - **Apply order:** merge the ingest engine, then apply this SQL, then deploy the page.
  - pg checks 12V1-12V16 plus 12r4b, 8 mutations caught.

## IMPACT STORIES, TAB 17: ONE "YOUR NEXT STEP" ANSWER (UI audit, 2026-11-03; founder: "I have no idea what is needed from me")

- **Videos are current only when made from the approved script AND the approved picture set** (`_hs_is_media`: the render
  job's `input.visual_manifest.hash` must equal the approved set's hash; `stale_reason` = `narrative` | `pictures`). Before
  this, Stratos (rendered Oct 29, pictures approved Nov 2) told the founder to review three failed, out-of-date videos.
- **Videos rendered by a job that started before 2026-10-30 17:31:56Z carry the old background hum** (homesignal-ingest
  #980 removed it then). `_hs_is_media` flags them (`hum`); Media Review says so and makes Render the main button.
- **`_hs_is_status.owner`** = `you` | `working` | `done` | `archived`. The workspace shows ONE box (`nextBox`): "Your next
  step" with one button, "Working on it" (nothing needed), "Something went wrong" with Retry, or "Done". A finished job is
  not shown. The header has no second next-step button. The library groups cards by owner, above Hot Topics, one label each.
- Media Review: one plain sentence, Watch, Approve / Request a fix (a greyed Approve says why); sizes, checks and stills
  fold under Details; out-of-date videos fold under "The old videos". Media Review is red only when the founder has
  something to fix there. Source chips show the record's first words, not ids.
- Tests: `test/impact_stories_pg` 12e2, 12i2-12i4; `test/impact-stories.browser.test.mjs` (the Stratos case; 11 checks fail on
  the pre-audit page).
- **The Media review step follows what the founder already did (founder, 2026-11-07: "the update in needs you needs to be
  automatic once i review and complete an action").** `_hs_is_status` no longer says "Review each video and the thumbnail"
  whatever was decided. In order: auto-fix running (working) · a fix plan waiting for Confirm (you) · Claude writing the plan
  or making the fixes (working) · a stalled or needs_you batch · fix requests saved but not sent · the files not yet reviewed
  by name · blocked videos with no request. The library re-reads the list every 8 s while any story is "Working on it" and
  redraws only the cards (`scheduleLibraryPoll`). Tests: pg 12i, 12k3, 12f3b, 12P5b, 12f6d;
  `test/impact-stories-library-refresh.browser.test.mjs`.
- **A render refused because the approved pictures changed (2026-11-07).** The engine raises `VisualsChanged` when the
  approved pictures no longer hash the same (e.g. code merged after the approval) and fails the job with
  `{code: visuals_changed}` (homesignal-ingest #1043). `_hs_is_visuals_changed` reads that code, or, for renders failed
  before it, the engine's own two sentences. With it the visuals read `stale` ("The video code changed…"), Retry and Render
  are refused, the next step is Prepare the visuals, and `_hs_is_status.job.visuals_changed` lets the page drop Retry
  (#2655/#2657 built that box). pg 12z1-12z3.

## IMPACT STORIES, TAB 17: STYLE CHECKS ARE WARNINGS; A FIX RUN THAT NEVER STARTED IS "STALLED" (audit, 2026-11-11)

Measured 2026-11-11: 11 stories, 24 finished renders, 65 of 72 videos failed the visual quality gate, 0 videos ever approved;
one story went through 13 fix batches and 9 renders. The founder asked for the audit's plan to be carried out.
- **A video that failed ONLY style checks can be approved after watching it.** `_hs_is_style_warnings(qc)` is the one
  decision: file checks passed, quality failed, every failure carries a code, none in `_hs_is_hard_quality_codes()`
  (`audio_defect`). `_hs_is_media` still reports such a file `blocked` (so the automatic fix and the status keep working)
  with `approve_anyway: true` and `style_warnings`; `hs_impact_story_media_decide` accepts the approval and records
  "Approved with style warnings: …". A failed file check, an audio defect, an out-of-date file and outdated news still block.
  The page shows the video with **Approve anyway** beside Request a fix (not while an automatic fix is running).
- **Style checks get ONE automatic fix round per story** (`_hs_is_auto_fix`; event `auto_fix_skipped` after that). File-check
  and hard failures are still fixed every time. This narrows the 2026-11-07 rule below: after the one round, a style-failed
  video is shown with its warnings.
- **A fix batch nobody claimed for 30 minutes reads `stalled`** (`_hs_is_fix_batch`), so the next step says to press Fix.
  Before, a batch whose GitHub run was cancelled in the queue said "Claude is making the fixes" for four days.
- Apply file (generated from the DDL of record, guarded on the live bodies): `docs/impact-style-warnings-apply-2026-11-11.sql`.
- **A fix run that never started is sent again by itself (2026-11-11).** `public.impact_fix_redispatch_tick()` (pg_cron
  `impact-fix-redispatch`, every 10 minutes) re-sends a batch still `plan_queued` or `queued` that no run has claimed:
  15 minutes after the last send, at most 3 times, only within 24 hours of the request (or the plan's confirm), never for
  an archived story. Each send is a `fix_batch_redispatched` event. After 3 tries the batch reads `stalled` as before
  and waits for Fix. Measured that day: three batches had sat unclaimed for up to four days after a lost dispatch.
  pg checks 12R1-12R8 (4 deliberate breaks caught).
- Engine half (package-server outage, dead runners recorded): homesignal-ingest CLAUDE.md, same date.
- Tests: pg 12r6, 12S0-12S5 (4 deliberate breaks caught); `test/impact-stories.browser.test.mjs` "style-only failure".
- **Visuals shows the shots that need a look first (same audit).** When some shots of the open video passed every check and
  some did not, each act draws only the ones that need a look (flagged, blocked, rejected, a new photo asked for, a request
  on file) and counts the rest; "Show every shot" (`data-act="vall"`, `S.vall`) draws them all, and "Show it" in the
  attention list does too. "Approve this act" still approves the whole act. Page only, no SQL.
- **Approved pictures survive a code-only change** (engine, homesignal-ingest CLAUDE.md, same date): a render no longer
  sends a story back to Prepare just because video code merged after the approval.

## A PHOTO SOMEONE ASKED FOR IS NEVER SKIPPED IN SILENCE (2026-11-15, Tabs 17 and 20)

The engine's `photos_not_used` (homesignal-ingest CLAUDE.md, same date) is shown on the Visuals status bar and Your photos
("Not used: <license> on hold"), in Media review for a render, and on the Tab 20 video card. `_hs_is_media` passes it
(`docs/impact-photos-not-used-apply-2026-11-15.sql`, applied 2026-11-15, md5 `17ae7cc9…` -> `bdc8470c…`). The page
decides nothing. Why: 18 chosen CC BY-SA Jeffries photos were skipped after the 2026-11-11 license hold with no message.

## IMPACT STORIES, TAB 17: "NOT ABOUT THIS STORY — CONTINUE PREPARING" (2026-11-07)

Founder: "the article does not matter but there is no button to disregard it and continue". When Prepare (or a render)
stops on an Outdated status and the engine's check named the newer events with keys (homesignal-ingest
`currency.event_key`), the Visuals stop shows **Not about this story — continue preparing**: `hs_impact_story_currency_dismiss`
records the keys (append-only `impact_story_currency_dismissals`; only a key a failed job of this story reported), then the
page prepares again. The claim sends `story.currency_dismissed`, and the check lists those events as dismissed instead of
blocking; anything new still blocks. A stop from before keys existed offers only Prepare again. A render stopped the same way shows **Not about this story — render again** in Media review (keeps the approved pictures). The Visuals stop reads `currency` through `_hs_is_visuals` (added after a self-audit found the first version never passed it; pg 12y0). Apply order: ingest first,
then `docs/impact-stories.sql`, then the page. Tests: pg 12y1-12y4, `test/impact-stories.browser.test.mjs`.
- **The other answer (founder, 2026-11-07: "there are no buttons to give me options to do something").** Beside every
  "Not about this story" button, **Update the story with this news** → `hs_impact_story_currency_update(story, keys)` (the
  same key check): one research line note on path `main.status` naming the news (no second while one is open or with
  Claude), then Fix (plan → you confirm → work; homesignal-ingest `impact/fixes/FIXES.md` says what that path means). The
  top box of a render stopped this way (`media.blocked`, same job) offers both buttons instead of "Something went wrong /
  Retry". Tests: pg 12x1-12x5, browser "update the story" / "render stopped on keyed newer news".
- **The script check's news gets the same two buttons (2026-11-09, founder: "i do not understand what it needs from me").**
  The narrative was "Blocked" by news the generate/validate check found (`version.validation.currency.events`), and the page only
  said "Fix the script first". Both functions now look keys up through `_hs_is_currency_event` (a failed job's result, else the
  current version's check), and "Your next step" names the news with **Update the story with this news** and **Not about this
  story** (sets it aside, then requests a `validate` job). Applied 2026-11-09 (migration
  `impact_story_currency_event_from_script_check`, bodies md5-equal to the file). Tests: pg 12w1-12w3, browser "script news".

## IMPACT STORIES, TAB 17: FAILED VIDEOS ARE FIXED BEFORE YOU WATCH THEM ⚖️ FOUNDER (2026-11-07)

"if you have to fix things, than you should fix before i have to watch. otherwise you are wasting my time". When a render
finishes, `hs_impact_story_job_complete` calls `_hs_is_auto_fix(story, job)` (docs/impact-stories.sql; a failure there is an
`auto_fix_failed` event and never undoes the render):
- **Every failed video only needs the renderer to try again** (its media checks failed, or every quality failure is
  `render_mismatch`): a new render is queued by `system:auto-fix` with the same input plus `auto_rerender_of`. Once only: a
  render that was itself such a retry goes to the fixer instead.
- **Otherwise:** one `rejected` media decision per failed video (actor `system:auto-fix`, the failed checks named), sent as a
  batch with only those requests. `impact_fix_batch_plan` carries out an automatic batch's plan at once (`confirmed_by
  system:auto-fix`; the plan is kept). The founder's own notes never ride in it, so their plans still wait for a confirm.
- Never twice for one render, never while a fix batch is active. Nothing is approved: a fix that changes the script makes a new
  version the founder approves as always.
- **Page:** a failed video has no player and no Approve button ("Watch it anyway" under Details). While an automatic batch runs
  (`fix_batch.auto`), the story is the engine's turn (`_hs_is_status` owner `working`) and Media review says it is being fixed.
- Tests: `test/impact_stories_pg` 12A1-12A5, 12r6b; `test/impact-stories.browser.test.mjs`.

## IMPACT STORIES, TAB 17: THE STORYBOARD WORKSPACE, FIVE GATES AND THE PRODUCTION AUDIT (2026-11-05)

Founder brief "Story Editor UX and Narrative Quality". Page only (`lib/acq-impact-stories.js`), no SQL; the engine half is
homesignal-ingest `impact/audit.py` + `rules.story_profile` (CLAUDE.md there, same date).
- **Script & Shorts opens on Storyboard**: scene navigator (time, length, purpose, evidence / picture / production dots) |
  the selected scene (its prepared preview, narration and on-screen text edited in place, timing, transition) | production
  intelligence (the records it cites with their quotes and links, its pictures with license and file page, its open issues,
  the audit's suggested changes, Fix this line). "Unresolved issues only", Full screen, and **Read full script** (the whole
  script, act by act, the question first). The old editor is "Edit main script". Deep links keep `&doc=`.
- **Six gates on Script, Visuals and Media**: Evidence verified · Script editorial review · Visual rights cleared · Required
  assets acquired · Production audit · Production ready. Each reads state the database and engine already hold; Production
  ready never shows while another gate is open. Not a new approval: the render still needs the narrative and visuals approved.
- **Production audit and "Your brief, topic by topic"** come from the version's validation (`validation.audit`); a version
  checked before the engine change says "not run yet". Folded to one line when everything passes.
- **No Quality-of-Life tab for a public-affairs story** (`validation.audit.profile`, else `discovery.profile`).
- **Not built:** per-scene approval of the script ("approve all unchanged scenes" needs a per-scene decision store); one-click
  photo replace from the storyboard (it links to Visuals, where choose/replace/reject already live).
- Tests: `test/impact-stories.browser.test.mjs` (storyboard on the stub), `test/impact-stories-real-drafts.browser.test.mjs`
  (the real House Speaker and Stratos drafts exported from the engine, `test/fixtures/impact-real/`).

## IMPACT STORIES, TAB 17: THE FIX BUTTON (2026-10-28, founder: "a button that says fix … a routine is not needed")

Media review lists every fix request; **Fix** (`hs_impact_story_fix_start`) sends the open ones as one batch and, through
`_hs_is_fix_dispatch`, starts homesignal-ingest `impact-fix-run.yml` on main at once (same `github_actions_pat` dispatch as the
worker). That job runs Claude Code on the founder's plan (`CLAUDE_CODE_OAUTH_TOKEN`, no paid API) in a step that holds no database
key, checks the change, lands it on ingest main and records Done / Needs you / failed. No schedule; the earlier hourly routine is
disabled. A missing credential fails the batch with a readable reason. Apply order: merge the ingest workflow first (a dispatch to a
workflow not on main is refused), then apply `docs/impact-stories.sql`, then deploy the page. pg checks 12f4b, 12f4c.

## IMPACT STORIES, TAB 17: "FIX THIS LINE" ON EVERY SCRIPT LINE (2026-11-05)

Founder: *"a fix on each narration ... that can accept abstract fixes like look up the EPA legal obligation"*. Under every
line in Script & Shorts (narration, on-screen text, QOL, Shorts, packaging) a "Fix this line" box saves a note
(`hs_impact_story_line_note`, table `impact_story_line_notes`, append-only; "Take back" = `hs_impact_story_line_note_withdraw`).
A "Look this up first in official records" tick makes it a research note. The note stores the line's path and its saved
text; it changes nothing until **Fix** (top of Script & Shorts, the same `hs_impact_story_fix_start`) sends every open note
with the video fix requests. Line-note ids come from the media decisions' sequence, so one batch's outcomes name one request.
- The fixer (homesignal-ingest `impact/fixes/FIXES.md`) answers a research note from official documents only, adds them to
  that story's source pack with verbatim quotes, rewrites the line, and puts its answer in the outcome note shown under the
  line. A batch that changed the pack completes with `regenerate: 'pack'`: a source check queued with `then: 'generate'`,
  and the finished check starts Generate (`hs_impact_story_job_complete`; a refusal is a `followup_failed` event).
- Apply order: ingest change on main, then `docs/impact-stories.sql`, then this page. Tests: pg 12L1-12L7, browser "line notes".

### Plan first, then confirm (2026-11-05, founder: "is there a way i can write the fixes in the tab and they will be done correctly")
- **Fix starts a PLAN run** (`hs_impact_story_fix_start` → batch `plan_queued` → dispatch `mode=plan`): Claude reads the notes
  and the newest render's checks (`_hs_is_fix_checks`, sent with the claim) and writes, per request, what it understood, the
  changes in plain words and what it will not do (`impact_fix_batch_plan`, service role; batch `planned`). It edits nothing.
- **Media review shows the plan**; `hs_impact_story_fix_confirm(story, batch, plan_md5)` accepts only the md5 of the plan the
  page showed, then dispatches `mode=work`, where Claude makes exactly that plan. `hs_impact_story_fix_cancel` ends it
  (`cancelled`; its notes can be sent again). Statuses: plan_queued · planning · planned · queued · working · done ·
  needs_you · failed · cancelled; one active batch per story across the first five.
- The fix box starts filled in with what failed (#2599); Fix turns those notes into a plan like any others.
- `_hs_is_fix_dispatch` is now `(uuid, text)`. Apply order: homesignal-ingest (the `mode` input and plan run) first, then the
  SQL, then the page. pg checks 12P1-12P8.

## IMPACT STORIES, TAB 17: ACCOUNTABILITY RESEARCH (2026-10-28)

Story Outline shows the draft's responsibility map (`discovery.accountability`, engine homesignal-ingest
`impact/accountability.py`) under "Accountability research" (`viewAccountability` in `lib/acq-impact-stories.js`):
- the accountability story type, or "None in the records";
- who did what: party, action from the record, status (Established / Alleged · not a finding / Disputed, plus "Later
  overturned"), the government finding or penalty with the later rulings checked, and the response or where none was found;
- the parties with their roles, verified parent and open identity questions;
- the research checklist, the missing attribution, and names in the records that are not in the map.
"Request deeper research" and "Request revision of who did what" record a `section_revision` note on section
`accountability`. `hs_impact_story_section_revision` accepts it (`docs/impact-stories.sql`). The map lives inside
`discovery`, so the one narrative approval covers it (pg check 13g). Labels C. Accountability and E. Consequences are added
for the accountability arc. Tests: `test/impact-stories.test.mjs`, `.browser.test.mjs`, `test/impact_stories_pg` (13f, 13g).

## TAB 16 "SUGGEST A VIDEO" (2026-10-28): its own queue, because Tab 16 and Tab 17 make different videos

Founder: *"both 16 and 17 need a suggest tab because they both render different style videos"*. Tab 16 is the Public Records
format (homesignal-ingest `video/`: one development record told from its own documents); Tab 17 is Impact Stories (Hot Topics).
- Tab 16's box is `lib/acq-video-suggest.js`, mounted into `#yv-suggest-host` beside the video list (`#yv-list-host`), so the
  list's automatic refresh never wipes typing. It no longer jumps to Tab 17.
- SQL of record `docs/youtube-video-suggestions.sql` (after `docs/impact-stories.sql`, for `_hs_is_admin`): table
  `youtube_video_suggestions` (RLS on, no visitor grants; status waiting → picked → made | declined | withdrawn; `made` needs
  `project_slug`; one open suggestion per title) and admin-only `hs_youtube_video_suggest` / `_suggestion_withdraw` /
  `_suggestions_list`. The page only adds and withdraws; a video session sets the status (service role).
- Links are where to start, never evidence: the video still uses only the record's fetched documents and `video/validate.py`.
- Tests: `test/video-suggest.test.mjs`, `test/video-suggest.browser.test.mjs`, `test/youtube_video_suggestions_pg`
  (`youtube-video-suggestions-suite.yml`).
- **Make video (founder, 2026-10-30: "is a button missing to have it generate?").** Each open suggestion has **Make
  video** (`hs_youtube_video_suggestion_make`, same file): one `youtube_video_suggestion_runs` row, dispatched to
  homesignal-ingest `video-suggestion-run.yml` on main (Claude on the founder's plan writes the project per
  `video/MAKE_VIDEO.md`; a keyless job validates it; it lands on main, is built and uploaded to Tab 16 for review).
  The run records made / declined (with the reason) / failed (back to waiting). Apply order: ingest workflow on main
  first, then the SQL, then the page.
- **Try again and Remove on a suggestion that was not made (founder, 2026-11-03: "you need buttons for this type of
  situation").** `hs_youtube_video_suggestion_retry(id, {links, note})` reopens a declined suggestion with the extra
  links/notes (same link rule as Add suggestion, `_hs_yvs_clean_links`) and starts Make video; the earlier decline stays
  in the run history. Withdraw also removes a declined one. Applied 2026-11-03 (migration
  `youtube_video_suggestion_retry_20261103`, live bodies md5-equal to the file). Tests: pg §6, browser 2j/2k.

## IMPACT STORIES AUTO-DISCOVERY, TAB 17 "HOT TOPICS" (2026-10-27): Bluesky is a lead, never evidence

Scheduled scans (08:00 and 14:00 Pacific by default, plus Scan Now) find Bluesky discussions about development, land,
water and health near homes, rank them out of 100, and show them above the Impact Stories library. SQL of record
`docs/impact-discovery.sql` (after `docs/impact-stories.sql`); page `lib/acq-impact-discovery.js`; engine homesignal-ingest
`impact/discovery/` (scanner, research runbook) and three dispatch-only workflows.
- **Chain:** pg_cron `impact-discovery-tick` (every 10 min) or Scan Now → `impact_discovery_scans` → dispatch of ingest
  `impact-discovery-scan.yml` → `impact_discovery_scan_claim / _record / _finish`. A research session (scheduled Claude Code
  routine, `impact/discovery/RESEARCH.md`) builds a source pack in `impact/sources/<slug>` and a V3 draft, merges them, then
  calls `impact_discovery_research` + `impact_discovery_prepare` through ingest `impact-discovery-research.yml`. The tick then
  runs Check Sources → Analyze → Generate through `_hs_is_request` (the same checks as the founder's buttons) and marks the
  topic "Auto-discovered — Ready for Review".
- **Gates (pinned by `test/impact_discovery_pg`, 77 checks):** nominated only with an independent (non-social) source, a score
  at or above `nominate_score` (80) and a timely topic; a story only from a `verified` topic with a source slug; at most
  `max_prepare_per_scan` (1) per scan; never a second story for one topic or source pack (same pack → `duplicate_of`); the
  experimental track (broader public accountability) is never prepared automatically unless `experimental_auto`; a scan never
  undoes a founder decision or downgrades research; a failed scan records no candidates and the overview shows the failure.
- **Never automatic:** approval, render, publishing. Those gates are unchanged.
- `_hs_is_request(story, kind, scope, new, actor)` is now the one place a pack/analyze/generate/validate job is checked;
  `hs_impact_story_request` is the admin wrapper around it.
- Performance per category is first-party only (`acquisition_touch` on `utm_campaign = 'impact-<8>'`, report snapshots, paid
  credits); YouTube / Shorts / Bluesky engagement are reported as `not_collected`. Learning moves a score by at most ±5 and
  only after 50 attributed visits and 3 stories in a category.
- Apply order: this SQL, then the page, then the ingest workflows (the dispatch targets `impact-discovery-scan.yml` on main).
- **Start research and Create video (founder, 2026-10-28: no Claude window needed).** Each unresearched topic has **Start
  research** (`hs_impact_discovery_research_start` → `impact_discovery_research_runs`, one active per topic → dispatches ingest
  `impact-research-run.yml`, Claude on the founder's plan). The run claims, researches, checks, lands the pack on main and
  calls `impact_discovery_research_complete`; a verified run creates the story for the founder who pressed it, and the tick
  prepares it. Once the script is approved in the story, the card's **Create video** calls the story's own
  `hs_impact_story_render` (the database refuses an unapproved script, pg 18m). Apply order: ingest workflow merged first
  (a dispatch to a missing workflow is lost), then this SQL, then the page. Tests: pg 18a-18m, `impact-discovery` 3f2/3i,
  browser 8a-8g.
- **Suggest a topic (founder, 2026-10-28).** A form in Hot Topics calls
  `hs_impact_discovery_suggest`: a candidate with `origin = 'founder'`, no Bluesky lead (the lead columns are nullable only for
  that origin), status `nominated`, shown first as "Your pick". Pasted links are leads, never evidence; the verified-source-pack
  rule and every story check are unchanged. Scans never match or hand out founder topics; the per-scan prepare limit is for
  scanned topics; performance is split by origin. Suite: `test/impact_discovery_pg` §17.

## IMPACT STORIES, TAB 17: STARTING EVIDENCE — DOCUMENT OR TOPIC, ONE PIPELINE (2026-11-05)

Every topic gets the same research, fact-checking, narrative and production. Only where research STARTS differs:
`impact_discovery_candidates.start_mode` = `auto` (default) | `document` | `topic`, chosen in Hot Topics' Suggest form and
changeable on the card until verified (`hs_impact_discovery_set_start`; `document` needs a link). `auto` is resolved ONCE, in
homesignal-ingest `impact/discovery/starting.py` (a link that is a record: a document file, a .gov/.us/.mil host or a records
vendor; a petition, post or video never is). Both paths build the same source pack and pass the same checks.
- **Why (the failure it fixes):** "House Speaker Election" (founder pick, 2026-11-05 16:35Z and 16:41Z) came back
  `insufficient` twice. The link was a change.org petition and the brief a script; the research runbook only knew a
  development's records, so it listed records it could have fetched (the Oversight vote, FEC filings) and "neutral framing"
  as "missing" and stopped. The brief was also clipped at 2,000 characters (now 12,000, `impact_discovery_candidates_note_check`).
- **`impact_discovery_research` refuses an `insufficient` report without `evidence.reason`** in `already_covered` |
  `no_public_record` (with at least 3 `evidence.searched`) | `premise_false` (with `evidence.sources`). No starting document is
  never a reason. The ingest runner checks the same three first (`run_research.INSUFFICIENT_REASONS`) and turns a bad report into
  a failed run that says "Press Research again".
- ⛔ **Apply order: merge homesignal-ingest first** (its research job then sends the reason), then apply
  `docs/impact-discovery.sql`, then deploy the page. Applied the other way round, a research run's honest "insufficient" is refused
  until the ingest change lands.
- Tests: `test/impact_discovery_pg` 11a2-11a3, 17q-17y; `test/impact-discovery.browser.test.mjs` 7c2, 7d, 7h-7j.

## ENGAGE ON BLUESKY, TAB 17 (2026-10-28): the strongest posts to answer, drafted, posted BY HAND

Under Hot Topics, a separate section ranks the 3-5 strongest ORIGINAL posts of each discovered topic by an Engagement
Opportunity Score read from that post's own counts (conversation 30 · recency 20 · velocity 20 · audience relevance 15 · what
JODY can add 15), recommends REPLY, QUOTE-POST or SKIP, and shows a draft within 300 graphemes. SQL of record
`docs/impact-engagement.sql` (after `docs/impact-discovery.sql`); page `lib/acq-impact-engagement.js`; engine homesignal-ingest
`impact/engage/` (run inside the discovery scan, failure-isolated from it).
- **Nothing posts automatically.** No function calls pg_net, dispatches a workflow or writes a queue; the page calls only
  `hs_impact_engagement_overview` / `hs_impact_engagement_decide`. Preview, Copy, Open Original, Mark Posted, Skip.
- **Separate from the video pipeline:** rows reference `impact_discovery_candidates` only, never a story, job or approval.
- **One row per Bluesky post** (`target_uri` unique, across topics); a second Mark Posted is refused; a scan never resets a
  posted, skipped or already-engaged row; the scan finds the founder's own reply/quote on the account feed and appends its
  likes/replies/reposts (`impact_engagement_metrics`). Visits/registrations: `acquisition_touch` with
  `utm_campaign = 'engage'` and `utm_content = <opp_key>` (the draft's own link).
- **Drafts state only verified records** (`evidence.facts` / `evidence.responsible_parties` written by research on a
  verified topic); otherwise they ask a question. A social-only topic gets a question and nothing else, and its score is
  capped at 55. Quote-posts carry the link and #JODYTracks; replies never the hashtag, and at most one reply per topic per
  scan carries the link, only where JODY has ZIP pages.
- The page shows the strongest five first (at most two per topic), the rest behind "Show more".
- Tests: `test/impact_engagement_pg` (CI `impact-engagement-suite.yml`), `test/impact-engagement.test.mjs`,
  `test/impact-engagement.browser.test.mjs`.

## NO SHORTCUTS / ONE CANONICAL TRUTH PATH — FOUNDER RULE (2026-09-21)

**Shortcuts, bypasses, shadow pipelines, duplicate business logic, and parallel truth paths are prohibited.** If the product architecture defines a canonical path from source data to a normalized/canonical layer to downstream consumers, every consumer must use that path or a shared contract derived from it. Do not create a second query, table-specific shortcut, fallback decision path, temporary bypass, or feature-local reconstruction merely because the canonical path is harder to use or currently blocked.

### Required behavior

1. **Find the canonical path before coding.** Trace source → ingest/normalization → canonical storage/API/RPC → resident-facing surface → downstream consumer. Verify it in current code and production data; do not infer it from names or memory.
2. **Reuse; do not re-decide.** A downstream feature may format, filter, or present canonical output, but it must not independently re-answer a question the canonical layer already answers. If Map 1 determines the qualified data-center dots for a ZIP, MAPS/social generation must consume that same canonical result; it may not query one convenient source and independently decide whether a data center exists.
3. **Blocked canonical path = STOP, not bypass.** If the canonical layer is missing data, stale, unavailable, too slow, or lacks an interface, repair or extend the canonical path. If that cannot be done safely within scope, stop and report the blocker. Never route around it silently.
4. **No temporary shortcuts.** “Temporary,” “for now,” “just for this ZIP/source/page,” “fallback,” and “until the real fix” do not make a duplicate truth path acceptable. A temporary bypass tends to become production architecture.
5. **Universal fixes only for systemic defects.** If a defect can affect multiple ZIPs, communities, sources, users, or future additions, fix the shared contract/pipeline. Do not patch the observed ZIP, row, source, or UI instance as the solution.
6. **Fail closed on uncertainty.** Missing, stale, incomplete, contradictory, or unverified canonical evidence must not be converted into a confident resident-facing claim. Surface UNKNOWN/blocked state or withhold publication as appropriate.
7. **Prove there is one path.** Before PR/merge, search for alternate implementations of the same decision across the repo(s). The receipt must name the canonical function/table/RPC/contract and show that touched consumers use it rather than duplicate its logic.
8. **CI must defend architectural invariants where practical.** When repairing a shortcut defect, add a regression/contract test that fails if the bypass is reintroduced or if a consumer diverges from canonical output. Prefer parity/contract tests over incident-specific fixtures.
9. **Cross-repo rule.** When the canonical producer is in one HomeSignal repo and the consumer is in another, do not duplicate the producer logic in the consumer repo. Define/test the interface between them and keep the truth decision on one side.
10. **No convenience exception.** Faster implementation, fewer files, avoiding a migration, avoiding a dependency, or making a test pass is never sufficient reason to violate this rule.

### Mandatory pre-implementation statement

For any change that affects how resident-facing facts are derived, state before editing:

- **Canonical truth path:** source → canonical layer → consumer
- **Decision owner:** function/RPC/table/contract that owns the truth decision
- **Shortcut check:** search showing no competing/parallel decision path is being added

If those cannot be named, **do not implement yet**. Investigate until they can be named or stop with the blocker.

### Mandatory review question

Every relevant PR must be reviewable against this question:

> **Does this change preserve one canonical truth path, or does it create a shortcut/second way to decide the same fact?**

If it creates a second way, reject it even if its local tests pass.

---

## VIDEOS -> BLUESKY QUEUE (2026-10-24) - BUILT, SQL PARKED (NOT APPLIED)

Per-item approval (Main Video, Short 1, Short 2; tab 16) now creates one Bluesky job per item in `public.video_bluesky_jobs`
(`docs/video-bluesky-queue.sql`) inside the approval's own transaction; tab 12 has a **VIDEOS** view (`lib/acq-bluesky-videos.js`) that only monitors,
cancels and retries. There is no second approval. MAPS/ALERTS (`social_posts`, `hs_approve_social_post`) are untouched. The publisher and the full
runbook are in homesignal-ingest `docs/VIDEO_BLUESKY.md`. Tests: `test/video-bluesky-queue.test.mjs`, `.browser.test.mjs`, and the SQL state machine on a
disposable Postgres in `test/video_bluesky_queue_pg` (CI: `video-bluesky-queue-suite.yml`).

**YouTube links found automatically (2026-10-25) - SQL PARKED (NOT APPLIED):** `docs/youtube-channel-sync.sql` adds
`public.youtube_channel_videos` (one row per channel video, written only by ingest's twice-daily sync) and fills a project's
`youtube_url` when its main video is matched and verified public. It never replaces an existing link and never links a
video from the first import. Tab 16 shows what the sync found; typing a link by hand is now only for an exception. Every
video post also carries `https://jodytracks.com`. Tests: `test/youtube_channel_sync_pg` (CI `youtube-channel-sync-suite.yml`),
`test/youtube-channel-sync.test.mjs`. Runbook: homesignal-ingest `docs/VIDEO_BLUESKY.md`.

**Thumbnails are Bluesky posts too (founder, 2026-11-07).** `docs/video-bluesky-thumbnail.sql` adds `'thumbnail'` as a
fourth queue item (a fail-closed splice of the live bodies plus the table's `file_key` check). Approving a Tab 16 thumbnail
creates its one job; it takes a VIDEO time (no time added) and waits for the YouTube main video's link like the other items.
Tab 16 draws the thumbnail's Bluesky box only when `hs_video_jobs_list` lists it; Tab 12 previews it as an image. The
publisher half (image post, shrunk under 1 MB) is homesignal-ingest #1071. ⚠️ Replaying `docs/video-bluesky-queue.sql`,
`docs/youtube-video-file-decide-queue-apply.sql` or `docs/youtube-video-outdated.sql` drops the thumbnail again: re-apply
the thumbnail file after any of them. Tests: `test/video_bluesky_queue_pg` §13 + 4f/11g, `test/video-bluesky-queue.browser.test.mjs`.

## TAB 12 QUEUE ORDER: SUBSCRIBER ZIPS FIRST, APPROVED LAST ⚖️ FOUNDER (2026-11-11)

"i do not want the approved posts at the top anymore. i want the new subscriber zip code posts always at top."
The post list in Tab 12 is three groups: **Subscriber ZIPs** (that ZIP's drafts newest first, then its approved posts,
under one status line per subscriber ZIP, shown even when nothing is waiting) · **To review** (every other draft, newest
first) · **Approved and scheduled** (by posting time, folded until opened). Before, the list was sorted by posting time,
so 17 approved posts sat above 85 drafts.
- Grouping: `lib/acq-bluesky-queue-order.js` (`HS.bskyQueueGroups`, a view only). Which ZIPs have a real subscriber:
  admin-only `public.hs_bsky_subscriber_zips()` (`docs/bluesky-subscriber-zips.sql`, applied 2026-11-11), which reads
  homesignal-ingest's `bsky_maps_priority_classification` (class `eligible`; test sign-ups are not subscribers) and
  returns ZIPs and counts only. Do not decide "subscriber ZIP" anywhere else.
- A failed read shows a red note and promotes nothing; it is never read as "no subscribers".
- This is the review order only. Posting order is still homesignal-ingest's `bsky_maps_subscribers_first()`.
- Test: `test/bluesky-queue-order.test.mjs`.

## BLUESKY PUBLISHING SCHEDULE (Tab 12) + MAPS vs SHORTS ⚖️ FOUNDER (2026-10-27)

One schedule, two queues: 2 MAPS + 2 video posts a day, America/Los_Angeles (shown in Central too), never within 150 minutes.
The schedule and every posting time are decided in homesignal-ingest (`supabase/migrations/20261027170000_bsky_schedule_two_queues.sql`,
CLAUDE.md "BLUESKY: ONE SCHEDULE, TWO QUEUES"); that migration also replaced `video_next_slot`, whose DDL of record here
(`docs/video-bluesky-queue.sql`) carries the same body (it calls `public.bsky_next_slot('video')`).
- **Tab 12 "Bluesky Publishing Schedule"** (`lib/acq-bluesky-schedule.js`): today's MAPS / VIDEO counts and next post, the 7-day calendar,
  queue counts, errors and holds, and the weekday / weekend time editor. It only calls `hs_bsky_schedule_overview`, `hs_bsky_schedule_preview`
  (changes nothing) and `hs_bsky_schedule_save` (sends the previewed move count; the database refuses a mismatch). Tests:
  `test/bluesky-schedule.test.mjs`, `test/bluesky-schedule.browser.test.mjs` (fixture = real overview output).
- **MAPS vs Shorts** (`docs/bluesky-maps-vs-shorts.sql`): `classify_channel` gains `utm_campaign=shorts -> bluesky_shorts` (spliced, also in
  `docs/acquisition-attribution.sql`), and `hs_bsky_maps_vs_shorts(p_days)` (admin-only) returns posts, first-visit visitors, registrations and
  reports per kind and per post (by `utm_content` = the post id the worker adds), plus what is NOT measured (YouTube traffic, returning visits,
  posts before 2026-10-27). Suite: `test/bluesky_maps_vs_shorts_pg` (disposable Postgres, `bluesky-maps-vs-shorts-suite.yml`).

## ENGAGEMENT TRACKER (Tab 5) IS A LIVE FUNNEL, NOT THE SNAPSHOT (2026-10-27)

Tab 5 now opens with a live card, `lib/acq-engagement.js`: posts published → impressions (not available: Bluesky has none) →
likes/reposts/replies → first visits → registrations → reports, then one row per post. It displays two admin-only readers
and decides nothing: `hs_bsky_maps_vs_shorts` (visits, registrations and reports, channel decided by `classify_channel`)
and `hs_bsky_post_engagement` (latest likes per post, `docs/bluesky-post-engagement.sql`, applied 2026-10-27), joined by
post id. A post never measured shows a dash, never 0.
- **Why:** the snapshot tiles counted 15 posts / 17 likes from the July pilot queue. `social_post_metrics` is FK'd to
  `social_posts_legacy`, so the 42 published MAPS posts had 0 snapshots (measured 2026-10-27). homesignal-ingest's
  `collect-social-metrics.js` now writes `public.bsky_post_metrics` for them after every ingest.
- The ingest-built snapshot HTML (incl. "Box Elder page visits" and the paused-drip banner) stays on the tab, collapsed and
  labelled not live and not re-verified. It is ingest-owned (`dashboard/build_dashboard.py`); do not edit it here.
- **Posts made by hand on Bluesky are listed too (2026-10-27).** Videos uploaded in the Bluesky app never enter
  `video_bluesky_jobs`, so the queue readers cannot see them. The collector also reads the account's own feed and stores
  every post no queue (or the July pilot table) knows as `bsky_post_metrics.kind = 'direct'` (post_id = the at:// uri,
  with `label`, `posted_at`, `media`). The card lists them as e.g. "VIDEO · direct" with likes, and a dash for visitors:
  their links carry no post tag, so their visitors count only as untagged Bluesky visitors.
- **A direct post gets visitors only through its own tag.** The collector reads `utm_content` out of the post's own
  jodytracks.com link (`utm_source=bluesky` only) into `bsky_post_metrics.utm_content`; `hs_bsky_maps_vs_shorts` returns
  `shorts_by_content` (video visits, registrations and reports per tag) and the card credits the post with its tag's row.
  No tag: a dash. The Impact Stories export's Bluesky link is `utm_source=bluesky&utm_medium=social&utm_campaign=shorts&
  utm_content=impact-<story>` (homesignal-ingest `impact/variants.py::bluesky_link`); it used `campaign=impact-…`, which
  classify_channel files as `bluesky_other_tagged`, credited to no video.
- **The followers card appears once.** `load()` runs on every auth change; `wireLive()` now replaces
  `#acq-followers-card` instead of inserting a second one.
- Test: `test/engagement-tracker.test.mjs` (fixture = the readers' real output).
- **YouTube card (2026-10-27, founder: "you tube channel needs to be tracked").** `lib/acq-youtube.js`, under the Bluesky card,
  displays one admin-only reader, `hs_youtube_engagement(p_days)` (`docs/youtube-engagement.sql`): subscribers and channel views,
  per-video views / likes / comments (MAIN or SHORT, the reader's `kind`, 3 minutes or less = Short), and first visits,
  registrations and reports whose channel is `youtube`.
  - **Counts:** homesignal-ingest's twice-daily `youtube_channel_sync.py` also asks for `statistics` on the calls it already makes
    (no extra quota) and appends to `youtube_video_metrics` / `youtube_channel_metrics` (RLS on, no visitor access). A hidden count
    is null. "In this period" needs a reading from within 2 days before the period started, else it is a dash.
  - **Visits:** `classify_channel` files `utm_source=youtube` and a youtube.com / youtu.be referrer as `youtube` (from 2026-10-27;
    older YouTube visits stay other_referral / other_tagged). The video descriptions link to jodytracks.com WITHOUT tags (the
    founder's exact closing text, ingest `video/build.py` V1_CLOSING), so visits reach the channel total but not one video; a link
    with `utm_content=<video id or its URL>` is credited to that video.
  - **Not measured:** watch time, impressions, CTR, traffic sources (YouTube Analytics needs the channel owner's OAuth consent; the
    sync runs with a public API key). Tests: `test/acq-youtube.test.mjs`, `test/youtube_engagement_pg` (`youtube-engagement-suite.yml`).

## TAB 16 NOTE BOX: "HERE'S WHAT I'LL CHANGE" BEFORE ANYTHING IS BUILT (2026-10-30, YouTube plan step 6)

**Preview changes** (`lib/acq-youtube-videos.js`) calls `hs_youtube_video_plan_start`. The SQL of record is
`docs/youtube-video-revision-plans.sql`.
- It stores a `planning` row and dispatches homesignal-ingest `video-revise.yml` with `mode=plan`. Claude reads the note there,
  with no database key, and the worker stores the plan with `hs_youtube_revision_plan_ready`, which only the service role may
  call. **Reading a note changes no decision**: an approved file stays approved.
- The tile shows each part of the note and what it becomes, what will not be done, and **Confirm and build**.
  `hs_youtube_video_plan_confirm(plan, md5)` accepts only the md5 of the stored plan the page showed. It then records the note
  as the rejection, creates one revision carrying the plan (`youtube_video_revisions.confirmed_plan`), and dispatches the build.
  `_hs_yv_dispatch` sends that plan on every dispatch, so a retry builds the same plan.
- A plan made on an older file version comes back `stale` and builds nothing. One plan can be open per file. A reader that has
  not answered after 30 minutes is marked failed when the next plan starts.
- The plans list is an optional call: until the SQL is applied, the note box starts a revision directly, as before.
- **Apply order:** homesignal-ingest #973 (the new workflow inputs) first, then the SQL, then the page.
- Tests: `test/youtube_video_revision_plans_pg` (CI `youtube-video-revision-plans-suite.yml`), `test/youtube-video-plans.test.mjs`,
  `test/youtube-video-plans.browser.test.mjs`.
- **Step 7, one fix for every video that says the word** (`docs/youtube-video-revision-plans-also.sql`, applied after the
  step-6 file). Plan start records the other video files' current version and settings on the plan row (`others`); the
  worker plans the same PRONUNCIATION steps for each file that says the word (`plan.also`, homesignal-ingest
  `note_plan.also_plans`). The plan shows "Also fix this in:" with those files ticked; `hs_youtube_video_plan_confirm(plan,
  md5, also)` creates one revision per ticked file, rejected with the same note and built from its own plan and version
  (a ticked file with a newer version makes the plan stale; one being rebuilt refuses). Only pronunciation is shared.
  ⚠️ Replaying the step-6 file after this one brings back the two-argument confirm and the old plan start; re-apply this
  file after it.
- **Step 8, Full rebuild, and fixes built with the code that made the video** (`docs/youtube-video-rebuild.sql`, applied
  after the step-7 file). **Full rebuild** (`hs_youtube_video_rebuild`) makes a file again from the current script with
  its current version's settings, so a script correction (a legal name in project.json) reaches the video and every
  accepted fix is kept; fixes the new script has no place for are listed as "Fixes that no longer apply". It needs no
  note, rejects nothing, and cancels a plan waiting for Confirm on that file. `_hs_yv_dispatch` now sends `mode`
  (`rebuild` when the revision's plan says so) and `code`: the commit recorded on the version being fixed
  (`meta.code_commit`), `run:<id>` of a first version's build run (from `meta.master.url`), or empty. Engine:
  homesignal-ingest #977, which must be on main before this SQL is applied (an undeclared dispatch input is refused).
  ⚠️ Replaying `youtube-video-revision-plans.sql` after this file is refused by its own guard; re-apply this one after it.

## TAB 19 · DATA CENTER CLAIM CHECK (2026-10-30) — BUILT; SQL APPLY ORDER BELOW

What people say about data centers, against what documented evidence shows. SQL of record `docs/claim-check.sql` (after
`docs/impact-stories.sql`, for `_hs_is_admin`); page `lib/acq-claim-check.js`; public pages `scripts/fact_check_pages.py`
(`/fact-checks/<slug>/` + `/fact-checks/`, family sitemap `fact-check`); engine homesignal-ingest `claimcheck/`.
- **Chain:** pg_cron `claim-check-tick` (every 15 min; slots 07:30 / 16:30 Pacific) or Scan Now → `claim_check_scans` →
  dispatch of ingest `claim-check-scan.yml` (YouTube Data API for the broadcaster channels in `claimcheck/config.py` and a
  search per watched person, plus Bluesky search) → `claim_check_scan_record`. "Request research" → `claim_check_research_runs`
  → ingest `claim-check-research-run.yml` (Claude on the founder's plan, no database key in that job) → `research.py check`
  (quote re-found verbatim at its source, every evidence URL fetched) → `claim_check_research_record`.
- **Guarantees (pinned by `test/claim_check_pg`, 59 checks):** a scan cannot set a verdict, quote or evidence; a verdict
  only comes from research that passed `_cc_research_problems`; False/Misleading need a contradicting source AND a verified
  quote; approval re-checks it; an edit after approval needs approval again; decisions and research versions are
  append-only; `claim_check_public_export()` (anon) returns approved claim checks only; corrections/retractions stay public.
- **No geography is a ranking input** (founder brief). Places are metadata.
- ⚖️ **Bluesky: Claim Check posts SHARE the MAPS and video times (founder, 2026-10-30, "share maps and video times").**
  Still 2 MAPS + 2 video times a day, at most 4 posts, 150 minutes apart; no time is added. Schedule takes the next free
  time of either kind (`bsky_next_slot_any`), which MAPS and video then cannot use. `schedule` is refused until
  homesignal-ingest migration `20261030180000` (which books claims in the schedule) sets `bsky_slots_enabled`. The posting
  is homesignal-ingest `publish-worker.mjs` (waits until the claim's page answers 200; links tagged `claim-check`). An edit
  is refused once the post is publishing/published and releases a scheduled time.
- **Not read (adapter rows say `not_built`):** transcripts/captions (owner-only on YouTube), X, TikTok, Reddit, local TV
  sites. Thumbnails are the platform's own image (CSP `img-src` adds `i.ytimg.com`, `cdn.bsky.app`) or a labelled
  placeholder; video plays only in the `youtube-nocookie` player and only when the source is embeddable.
- **Apply order:** merge the ingest PR first (a dispatch to a missing workflow is lost), then apply `docs/claim-check.sql`,
  then the ingest migration `20261030180000`, then deploy this page. `pages.yml` treats a missing export function (404 PGRST202) as "none yet".
- Tests: `test/claim_check_pg` (`claim-check-suite.yml`), `test/claim-check.test.mjs`, `test/fact-check-pages.test.mjs`.
- **Bluesky sources (2026-10-30):** a card reads "Bluesky post by <display name> (@handle)" and shows the post's own
  preview (`video.bsky.app` added to `thumbUrl` and the CSP), linked to the post. A re-scan fills a missing `publisher`,
  `speaker_name` or `person_id` and never replaces one already stored (suite 2f2/2f3). ⚖️ Founder: a reporter's post that
  quotes the speaker word for word with the clip (Aaron Rupar) is a usable quote source; research credits the reporter in
  `context`, which the public page prints.
- **A Bluesky video plays in the detail view (2026-10-30)** in Bluesky's own embed, `embed.bsky.app/embed/<did>/app.bsky.feed.post/<rkey>`,
  built from the source's `source_key` (now in `_cc_claim_json`). It is the platform's player, like YouTube's; CSP `frame-src` adds
  `embed.bsky.app`. Video previews also need `img-src https://video.cdn.bsky.app`: `video.bsky.app` answers with a redirect there.
- **Audit fixes (founder "fix all", 2026-10-31):**
  - `claim_check_claims.listed`: a scan unlists a stored candidate that no longer qualifies (homesignal-ingest
    `score.checkable`: Trending needs a number, amount or absolute fact). Both lists hide unlisted candidates; the row stays,
    and a later scan can list it again. Suite 2f4-2f6.
  - `claim_check_scan_claim` returns `known_claims` (every stored claim key); the scanner keeps an unlisted claim only when its
    key is in it. Its first version used known SOURCES and stored 214 new uncheckable posts (removed 2026-10-31). Suite 2f7.
    Applied to production 2026-10-31 (md5(prosrc) `2d3362db…`).
  - The Bluesky player is sandboxed (`allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`: no forms,
    no top-page navigation). Test 7d. The YouTube nocookie player is unchanged.
  - `verify-claim-check-media-live.yml` (daily 15:41 UTC): renders the LIVE page's own detail view, from its live script and
    CSP, for a real Bluesky post and a real YouTube video in Chromium. It fails on any preview that does not load, a player
    that does not answer, or any CSP violation.

## IMPACT STORIES, TAB 17: CREATOR-DIRECTED STORIES — THE FOUNDER'S WORDS ARE LOCKED (2026-11-06) — BUILT, SQL NOT APPLIED

A story is made one of two ways, chosen when it is suggested (`impact_discovery_candidates.creation_mode`, copied to
`impact_stories.creation_mode`): **JODY writes the story** (`jody`, the default, unchanged) or **Creator provides the script**
(`creator`). Contract `creator-script/1` (`lib/creator-script.js` here, `impact/creator.py` in homesignal-ingest; same limits, same
hash): scenes numbered in order, each with stage fear | anger | motivation | custom (named), seconds, headline, narration, visual,
audio, sources. Up to 60 scenes and 60,000 characters of narration; the pasted storyboard is kept in `raw`. The version hash is md5 of
`n␟stage␟stage_label␟headline␟narration` joined by U+001E (the 14-scene EPA methane fixture → `0a716a89…`, pinned on both sides).
- **Suggest form (Hot Topics):** a mode switch and a scene editor (`lib/acq-impact-creator.js`). It parses a pasted storyboard, lists
  every line it could not place (nothing is dropped), lets the founder add, duplicate, move and remove scenes, shows the arc and the
  spoken-time estimate, and saves a draft (`hs_impact_discovery_creator_script_save`, refused on a stale hash) or sends it to research.
- **Research may challenge the script, never rewrite it.** The engine stores the script word for word in `creator_script`, ties every
  main-video scene to it (`creator_scene`), and writes `creator_review`: one item per sentence with a verdict, risk, records and a
  narrow suggestion. The research and fix land steps refuse any draft whose words differ from the founder's.
- **"Your script" tab:** flags in place; Accept (puts the suggestion in a waiting revision), Edit (founder writes it), Keep my words
  (low-risk only, with a reason). High-risk flags (unsupported, outdated, incorrect) cannot be kept. A revision is sent with Fix
  (plan → confirm → work), applied exactly, then Analyze checks the new version. Revisions and decisions are append-only
  (`impact_story_creator_scripts`, `impact_story_creator_flag_decisions`); the original stays in the history.
- **"Approve & Lock Script"** is the one narrative approval; `_hs_is_creator_state` blocks it while a high-risk flag is open, a low-risk
  flag is undecided, a revision is waiting, or the fact-check is not for the current version. The approval covers `creator_script` and
  `creator_review` (JODY-written bodies hash as before). Line notes on locked narration/headlines are refused.
- **Render:** the job carries `creator_script_hash`; `creator_gate` (engine) compares the TTS input per scene with the locked words
  before any audio is made, and stops (`ScriptLocked`) on any difference. A scene is held to at least its requested seconds; narration
  is never cut. The audio is NOT transcribed back; the manifest says so.
- **Editorial vs factual:** in a creator story the editorial audit checks (new information, repetition, source intros, ending,
  runtime, brief) are warnings; factual and legal checks still block.
- ⛔ **Apply order:** merge homesignal-ingest first, then apply `docs/impact-stories.sql`, then `docs/impact-discovery.sql`, then
  deploy the page. Not applied to production (founder: not until approved). Existing stories are `jody` and unchanged.
- Tests: `test/creator-script.test.mjs`, `test/impact-creator.browser.test.mjs`, `test/impact_creator_pg` (`impact-creator-suite.yml`).

## IMPACT STORIES, TAB 17: STORY TYPE (2026-11-06)

Investigative (default) · Public Policy · Public Participation / How-To. `impact_discovery_candidates.story_type` = auto | an
explicit type. **The ONE detector is `_hs_id_story_type_detect(title, note)`** (docs/impact-discovery.sql): action phrases in
the title (register to speak, submit a comment, sign the petition, attend the meeting, how to testify, deadline to …) decide
with high confidence, in the note with medium; a proposed rule/bill with no action phrase is Public Policy. It runs at read
time and never writes the column, so an explicit choice is never overwritten. `_hs_id_story_type` resolves (explicit, else
detected); the overview, nominations and the research claim send `story_type`, `story_type_detected`, `story_type_resolved`.
`hs_impact_discovery_set_story_type` changes it (same locks as the starting evidence); Suggest a topic takes `story_type`.
- Page: the topic card shows the type chip and an override (`lib/acq-impact-discovery.js` `typeLine`); Story Outline shows
  the participation review panel (`viewParticipation`) from the engine's `validation.participation` (status Ready for
  Review / Needs Evidence / Expired / Blocked, agency, action, deadline and days left, event, verified link, steps,
  alternatives, visual plan). The page decides nothing. Revision section `participation` is accepted.
- Engine half and the How-To Short rules: homesignal-ingest CLAUDE.md "STORY TYPES AND THE HOW-TO SHORT".
- Either apply order is safe (the engine treats a missing type as investigative; the page shows no control without it).
- Tests: `test/impact_discovery_pg` 19a-19m, `test/impact-participation.browser.test.mjs` (fixture exported from the engine).

## IMPACT STORIES, TAB 17: ANOTHER VIDEO FROM THE SAME VERIFIED RESEARCH (2026-11-06)

One researched event can carry several videos of different story types (the type is the section above; this adds no
second classifier). Engine half: homesignal-ingest `impact/deliverables.py` (CLAUDE.md "ONE VERIFIED RESEARCH PACK,
SEVERAL VIDEOS"): a new video is its own pack `<base>--<video>` that reuses chosen claims byte for byte, re-checked on
every build, and at most 25% of its narration may repeat the original's.
- **Button:** a story whose research is checked shows "Create another video from this research" (`researchPanel` in
  `lib/acq-impact-stories.js`): story type (required), title, note, links → `hs_impact_story_another_video(story, video)`.
  It files a founder topic with `reuse_story_id` = the original's root, `story_type` as chosen, and starts research. It
  refuses: research not checked, no type, a video of that type already in the library, or one already being researched.
- **Columns:** `impact_stories.research_of` (the original); `impact_discovery_candidates.reuse_story_id` (asked) and
  `reused_from` (the base pack research actually used, validated as `<base>` of a `<base>--<video>` slug). The claim
  payload carries `reuse_slug`, so research builds on that pack first.
- **Library:** cards show the type, the deadline the draft quotes from a record (`discovery.action.deadline.date`, via
  `_hs_is_record_deadline`), and "Shares verified research with …"; a deadline within 21 days sorts first. Never a
  deadline that is not in a record.
- `_hs_is_story_type` reads the draft's type, else `_hs_id_story_type` on the topic through dynamic SQL, so
  impact-stories.sql still applies on a database without impact-discovery.sql.
- **Apply order:** merge homesignal-ingest first, then `docs/impact-stories.sql`, then `docs/impact-discovery.sql`, then the page.
- Tests: `test/impact_discovery_pg` §20 (20a-20o), `test/impact-stories-another-video.browser.test.mjs`, `test/impact-stories.test.mjs`.

## TAB 16 FULL REBUILD CARRIES OUT THE SAVED REJECTION NOTE (2026-11-07)

`hs_youtube_video_rebuild` used to read no note, so video 3014 was rejected with "remove the act that has the quality of
life checklist", rebuilt unchanged, and shown as "Revised". SQL of record `docs/youtube-video-rebuild-applies-note.sql`
(after `docs/youtube-video-rebuild.sql`; apply only once homesignal-ingest #1051 is on main). When the file's current
version is rejected with a saved note, the rebuild sends that note with plan `{"mode":"rebuild","apply_note":true}`; the
worker changes the script first and builds nothing if the note changed nothing. The page says so before and after
(Full rebuild refuses an edited-but-unsaved note; a finished file lists the script changes). Tests:
`test/youtube_video_revision_plans_pg/rebuild-note.sql`, `test/youtube-video-rebuild.browser.test.mjs` 15-19.

## IMPACT STORIES, TAB 17: THUMBNAIL SENTENCE AND THE BLUESKY ACTION LINK (2026-11-07)

Engine half: homesignal-ingest CLAUDE.md "THUMBNAIL SENTENCE AND VERIFIED ACTION LINKS". The page decides nothing:
Titles & thumbnail edits `packaging.thumbnail.subline` (the existing line editor and line-note path; no SQL change);
Distribution shows, on the Bluesky post, "Action link included · deadline …", "Edited by hand · kept as written" or
"Leaves out the verified action link", and lists `derived.variants.actions` with Open / Closed / Verified states; Visuals
shows the thumbnail's sentence and CTA from the manifest. Test: `test/impact-stories.browser.test.mjs` (distribution).

## TAB 16: A FILE BUILT FROM AN OLDER SCRIPT IS "OUT OF DATE" AND CANNOT BE APPROVED (2026-11-07)

Founder: "fix this error so never happens again". Video 3014's main video version 4 was rebuilt at 15:16Z from a script
six minutes older than the founder's checklist note (#1051, 15:21Z) and showed as "Revised, awaiting review", checklist
included; its thumbnail v4 likewise predated the sentence and action line (#1060). SQL of record
`docs/youtube-video-outdated.sql` (after `docs/youtube-video-rebuild-applies-note.sql`; splices the live list and
file_decide, md5-guarded). Engine half: homesignal-ingest `scripts/video_project_heads.py` (CLAUDE.md there).
- **One decision, `_hs_yv_file_outdated(slug, key)`:** the version's recorded fingerprint (`meta.project_fp`, from the
  worker; for an original upload, the review row's) against `youtube_video_project_heads` (the script on main). The
  thumbnail compares `all`; the videos compare `video`, which leaves out thumbnail, action links, YouTube texts and notes,
  so a thumbnail-only change never flags a video. No fingerprint: out of date when the script changed after the file was
  made. No head (project not on main): unknown, blocks nothing.
- `hs_youtube_videos_list` sends `outdated` per file; `hs_youtube_video_file_decide` refuses to approve an out-of-date file
  (55006). The page says "Out of date", disables Approve and makes Full rebuild the main button.
- Tests: `test/youtube_video_revision_plans_pg/outdated.sql` (production's decide body, `live-decide.sql`),
  `test/youtube-video-outdated.browser.test.mjs`.
- **Each kind of file is compared on what it reads** (`docs/youtube-video-outdated-parts.sql`, after the file above):
  main video `main` (no Shorts), Shorts `video`, thumbnail `thumb` (no scenes, Shorts or voice). The first live
  reading (2026-11-07) showed why: #1049 changed only the Shorts' openings and the broad rule flagged 21 approved main
  videos and thumbnails. A version recorded before the parts is compared on `all`/`video` (never narrower); a file
  with no fingerprint uses the time its own part last changed (`<part>_changed_at`). Test:
  `test/youtube_video_revision_plans_pg/outdated-parts.sql`.

## TAB 14 AREA REQUESTS BUILD THEIR ZIP PAGE AUTOMATICALLY ⚖️ FOUNDER (2026-11-11)

"make this also automatic code build. if we receive a request on a tab 14. you automatically build it and notify me
by email." Notice email: **hello@homesignal.net** (Resend, via ingest's `notify-health`, kind `zip_request`). Hard cases
are emailed and NOT built (founder choice the same day). SQL of record `docs/zip-request-autobuild.sql`; engine
homesignal-ingest `scripts/zip_request_plan.py` (the decision, pure) + `zip_request_build.py` + `zip-request-build.yml`.
- **Chain:** a `community_requests` row for a 5-digit ZIP with no page → trigger `zip_request_enqueue` queues one
  `zip_request_builds` row and dispatches the ingest workflow (hourly schedule picks up a lost dispatch) → plan (service
  key: TIGERweb county polygons intersected with `geo.zcta_boundary` in `zip_request_facts`) → workbook row via
  `add_gold_master_zips.py` → check (no secret; only the workbook files may change; registry gates) → land on main →
  `zip_request_apply` (registry row, county root if new with the 6 topics, the page, guard self-test count) →
  `get-address-report` → `zip_request_store_report` (report + `app_refresh_zip`) → `zip_request_finish` (email).
- **Refused, emailed, never built:** not five digits · already built · not an active USPS ZIP (zipcodes 3.0.0) · no Census
  ZCTA (PO box / single business) · no county with ≥50% of the land · USPS county ≠ Census majority county · state with
  no workbook rows · no endpoint list · slug taken.
- **Endpoints are never new:** the URL list most of the county's existing rows carry, else the feeds on ≥90% of the
  state's rows (the state NWS feed must be one). Same as the 97149 hand build.
- **Counts are no longer typed per ZIP.** Ingest reads the Gold Master `MANIFEST.json` `zip_rows`
  (`CANONICAL_ZIP_N`, the inventory workflow). Here: `verify-zip-universe` expects 12,745 + the ZIPs the queue built
  (`zip_request_built_zips()`, the hand-built 97149 is code `hand_built`), and every one must be in the registry;
  `verify-production-environment` C1b and the Notices coverage generator/tests take 12,745 as a floor.
- **Not automatic yet (known):** the Notices coverage artifact only regenerates on a branch, so a ZIP built under a root
  that HAS notice feeds reads "no source identified" on its page until that artifact is regenerated by PR.
- 97149 Neskowin OR (2026-11-11, by hand, before this existed) is recorded as built.

## SESSION STATUS: THE FOUNDER MUST NEVER OPEN A SESSION TO FIND OUT WHETHER IT NEEDS THEM ⚖️ FOUNDER (2026-11-11)

"i have no idea when i have to look at a session because you need me or stopped and need a prompt to continue."
Every session says, in two places, whether it needs the founder. Same rule in homesignal-ingest CLAUDE.md.
1. **Work until everything asked is done.** The founder never types "keep going". Do not stop to ask permission to continue, to
   report progress, or because a step is long. A turn ends only when all of the work is done, or it is waiting on an event that
   wakes the session by itself (a PR check, a run, a scheduled wake), or one of the two states below.
2. **Never rename or retitle the session (founder, 2026-11-12: "stop changing session names").** Do not call
   `set_session_title`, and do not add color dots, state prefixes or any other title change. The session title is the
   founder's. The state is carried by item 3 (first line of the final message) and item 4 (push notification) only.
3. **First line of every final message** is exactly one of `NEEDS YOU: <what, one line>`, `STUCK: <blocker, one line>` or
   `NO ACTION NEEDED: <state>`.
4. **Push notification** (`PushNotification`) only when the state becomes NEEDS YOU or STUCK, one line leading with what to do.
   Never for routine progress, CI waits or completion that needs nothing.
5. **A turn never ends idle.** WORKING names the event that wakes it. NEEDS YOU names the question. STUCK names the blocker.
   "Stopped, waiting for a prompt" is not a state.
6. **A question in prose is a NEEDS YOU.** If the final message asks the founder anything, its first line is `NEEDS YOU`. The app
   cannot see this (its summary may say nothing is needed), so the session must say it. Never end a message with a question under
   `NO ACTION NEEDED`.
7. **Backstop, not a substitute.** Any founder-run routine that re-colors titles is the founder's own; sessions never set titles.
   It cannot know that a question was asked, so it never replaces rule 6.

## YOUR RECORDED ENDINGS, IN TABS 16, 17 AND 20 ⚖️ FOUNDER (2026-11-12)

"i will prerecord different endings and i want a button in tab 16, 17 and 20 to be able to upload the recording and have
it seamed at end of video"; "video of me and voice of me speaking"; main videos and Shorts, chosen per file; it
REPLACES the generated closing line. SQL of record `docs/video-endings.sql` (apply AFTER homesignal-ingest's
`video/ending.py` is on main): private bucket `video-endings` (admin may add `<uuid>.<mp4|mov|webm|m4v>`, nothing may
replace or delete one), `video_endings` (label, sha256, size), append-only `video_ending_choices` (newest per tab /
target / file wins; null = the generated line).
- Page: `lib/acq-video-endings.js` (`HS.acqVideoEndings.mount(client, host, {tab})`), its own box in Tab 16
  (`#ve-youtube-host`) and Tab 17 (`#ve-impact-host`; the Impact Stories workspace moved into `#is-host`). It uploads
  with the founder's session, sends the browser-computed sha256 to `hs_video_ending_register`, and lists a picker per
  main video / Short. It decides nothing.
- **Tab 16:** `hs_video_ending_choose('youtube', slug, file, ending)` starts a Full-rebuild revision whose settings carry
  the ending; refused while that file is being built. **Tab 17:** the choice only; the engine reads
  `video_endings_current` (service role only) and the visuals must be prepared again. **Tab 20:** mount with
  `{tab:'weekly', targets}` once the weekly report (PR #2772) renders videos; until then nothing is mounted.
- Tests: `test/video_endings_pg` (`video-endings-suite.yml`, 24 checks), `test/video-endings.browser.test.mjs`.

- **Two upload buttons (founder, 2026-11-12: "make the 2 buttons"):** "Upload ending for Shorts (vertical)" and "Upload ending
  for main videos (horizontal)". `video_endings.shape` records which; a Short's picker lists only vertical recordings, a main
  video's only horizontal ones, and `hs_video_ending_choose` refuses the other kind. The browser reads the file's width and
  height and refuses a clip on the wrong button before uploading. A recording with no shape (none exist) fits either.
- Tests: `test/video_endings_pg` (`video-endings-suite.yml`, 31 checks), `test/video-endings.browser.test.mjs`.

## THE ZIP DEVELOPMENT LISTS HOLD WHAT MAP 1 DRAWS; OFFICIAL PORTALS ARE RECORDED (2026-11-12)

Map 1 in ZIP mode draws app_projects members AND the national data-centre plane (`map1_dc_zip_members`). The ZIP
page (`lib/community-page.js`) and `development.html` listed only app_projects, so a data centre drawn as Proposed
was missing from both lists and from the Development tile (Behring 415 20th Street, 94612, canonical entity
`e59b8d43…`, Compute Atlas). `lib/data.js` `nationalDataCenters()` had been written for this and had no caller.
- **One combiner, `HS.data.zipDevelopment(zip, home)`**, read by both list pages: authoritative rows + the server's
  `member` rows, nothing merged across planes (0 app_projects rows carry a `dc:` key, measured 2026-11-12). The
  geography verdict (`complete`/`outcome`) stays the authoritative read's, so no absence sentence is unlocked by
  national rows; a failed national read is `national.complete === false`, never "none". Dashboard, property and
  index pages still read `projects()` only (not changed here).
- **A national row is a third-party listing, stamped on the row** (`provenance_kind`, `provenance_source`). Cards say
  "<Status> · third-party listing", credit the source and licence, say it is not an official application, approval
  or permit, and open the source's own page (`HS.tpl.isThirdPartyListing`, `thirdPartyListingNote`, `devCard`).
  A listing has no dossier on development.html.
- **`data/official-record-portals.json`**: official planning/permit systems per jurisdiction, with discovery,
  record and document coverage kept separate and every check dated. A missing open-data dataset is not a missing
  record system. First entry: Oakland's Accela portal (anonymous search verified; record detail is a postback, so
  no stable record links; no record matched to the Behring project). Nothing reads it at runtime yet.
- Audit: `scripts/audits/map-list-parity.sql`. Tests: `test/zip-development-map-parity.test.mjs`,
  `test/zip-development-list.browser.test.mjs`.
- **Follow-ups (2026-11-14, from an adversarial review):**
  - The ZIP page shows three cards; `HS.tpl.pickTopCards` gives the first listing a slot (a plain slice showed
    only official rows: Behring sat behind 205) and a line names the listings not shown, linking the full list.
  - A listing's link is the page its source CITES (`map1_dc_zip_members.source_url` = the observation's `cite`;
    Behring's Compute Atlas listing cites KQED), so the card says "Opens kqed.org, the page Compute Atlas cites".
  - The status keeps the map column and adds the source's own word when it differs
    ("Approved · listed as under construction").
  - Both reads start together. The property page, the homepage list and My Places read `zipDevelopment` too; the
    dashboard reads no per-ZIP project list.
  - Same building in both planes, measured: 20 of 2,049 listings sit within 150 m of an official record that names a
    data center. Both still list; linking them is a founder decision.
  - `supabase_read_only_user` may execute `map1_dc_zip_members` (`docs/map1-dc-zip-members-read-only-grant.sql`), so
    the audit runs through db-read.
  - ~~**Not done:** the pre-built `/community/<zip>/` text still omits listings.~~ **Done 2026-11-14:** the build
    prints a "Data-center listings" section from `public.zip_dc_listing` (`docs/zip-dc-listing.sql`,
    applied 2026-11-14): `map1_dc_zip_members`' own 'member' rows per registry ZIP, stored by
    `zip_dc_listing_refresh` (pg_cron `zip-dc-listing`, every 10 min, 1,500 ZIPs, oldest checked first;
    a failed read keeps the previous row and records `last_error`). The build (`gen_zip_pages.py`
    `fetch_dc_listings` / `attach_dc_listings` / `_dc_listing_items`) prints a ZIP's listings only when its row
    was checked within 48 h and not truncated; a missing table, stale or truncated row prints nothing, never an
    absence sentence. Up to 12 per ZIP (Proposed, Approved, Operating), the rest named with a map link. The
    section is `class="zsec zdcl"` with a lead paragraph, so the live proof never counts it as Alerts. Its words are
    lib/templates.js's, ported to Python and checked on the same rows by `test/zip-page-dc-listings.test.mjs`.
    SQL suite: `test/zip_dc_listing_pg` (`zip-dc-listing-suite.yml`).
  - **Alarm (2026-11-14):** `zip_dc_listings` in the hourly `pipeline_health_tick()`
    (`docs/zip-dc-listing-monitor.sql`, a splice) pages when a registry ZIP has no row, any row is over
    6 h old (the job runs every 10 min, a full cycle ~90 min, the build drops rows at 48 h), any row has
    `last_error`, or any row is truncated. Suite: `test/zip_dc_listing_monitor_pg` (in `zip-membership-suite.yml`).
  - ⚠️ After renaming a table in production, PostgREST may answer 404 until `notify pgrst, 'reload schema'`
    (seen 2026-11-14: the 14:46 build got 404 on the renamed table five minutes after the rename).

## TAB 17 DATA-CENTER PROJECT CHECK (2026-11-13): A MAP 1 PROJECT LINK AND A REPLY IN EACH HOT TOPICS TILE

Every Hot Topics topic in category `data_centers` is checked automatically: which Map 1 project it is about, where, its status,
its documents, and whether its project link opens that project. The tile shows the result with Open project on JODY / Copy
project link / Open original post, an editable reply (Copy reply, Save my wording, Use the suggested reply), Recheck, and the
project's documents for review. Nothing is posted; the founder copies the reply and posts it by hand.
- **Link:** `/map/<zip>/?project=<key>` (`lib/map1-project-panel.js`, `homesignalmap.html` PP module). Keys are stable project
  keys (`dcrec:<record key>`, `nat:<national key>`, `n5:<source key>`), never `dc:<entity uuid>`, so a merge or a status change
  keeps the link. The panel shows the latest published information and says it is not live.
- **SQL of record:** `docs/map1-project-link.sql` (locate, stable keys, documents: pending → approved/rejected → revoked,
  append-only, decided only by a dashboard admin; approval means the document belongs to the project and may be shown, never a
  status change) and `docs/impact-dc-verification.sql` (queue, results, triggers, stale rules, Recheck, saved reply edits,
  document review list, the dispatcher `impact_dc_verification_tick`).
- **Worker:** `scripts/impact-dc-verify.mjs` (rules in `scripts/lib/impact-dc-verify-core.mjs`, browser check in
  `scripts/lib/impact-dc-page-check.mjs`, production wiring `scripts/impact-dc-verify-run.mjs`), run by
  `.github/workflows/impact-dc-verify.yml`, which refuses unless `.github/impact-dc-verify` reads `enabled`.
- **Link available vs reply ready:** available = project identified, drawn by Map 1, and the link opened it at desktop and phone
  width. Ready = also documents that support it (a directory listing never supports an Approved or Operating status) and 300
  graphemes or fewer. A stale result (topic or document change after the run started, a detected project change, older than 48 h,
  or a later failed attempt) is shown, labelled, and never counts as available or ready.
- **Retries:** 5 min, 30 min, stop after 3. One job per topic, one run at a time (15 min lease); a change during a run reruns it.
- **Saved reply edits** are append-only; a new check never replaces them; the tile flags a changed link or changed project facts.
- Matching searches the data-center map layer only (`map1_dc_zip_members`). Project changes are found by a polling detector
  inside the tick, not by an event.
- Tests: `test/impact-dc-verify.test.mjs`, `test/impact-dc-page-check.browser.test.mjs`, `test/impact-dc-check.browser.test.mjs`,
  `test/map1-project-panel.test.mjs`, `test/map1-project-link.browser.test.mjs`, `test/impact_dc_verification_pg`,
  `test/map1_project_link_pg` (both in `zip-membership-suite.yml`).

## TAB 20 MAKES THE WEEKLY REPORT VIDEO ITSELF ⚖️ FOUNDER (2026-11-14) — BUILT, SQL NOT YET APPLIED

"Build the video production in tab 20"; "it reviews documents and real images, so it mixes between these images when
appropriate to the script". The Video card sits under Report editions (`lib/acq-weekly-video.js`, mounted by
`HS.acqWeeklyTopics.load` into `#tq-video-slot`, kept across redraws so a playing video is never reset).
- **Make video** → `hs_weekly_video_request` (`docs/weekly-video.sql`): one queued/running job per edition, refused for a
  closed or published edition, dispatches homesignal-ingest `weekly-video-render.yml` (`impact/weekly/job.py`).
- The engine is the Impact Stories renderer, unchanged except for `"format": "weekly"` (homesignal-ingest
  `impact/render/plan.py`): a saved web page is drawn as a document page with the quote highlighted (Tab 16's
  `render_html_quote`), photos come from the same licensed search, and only open / evidence / outro are required.
- The script is a committed draft, `impact/drafts/weekly-<edition_key>.json`, checked by `impact/weekly/check.py`; its
  sources are `impact/sources/weekly-<edition_key>/`. No draft: the job fails saying so.
- Files: private `impact-media/weekly/<edition_key>/<job>/`; Watch plays a blob; Approve / Ask for changes are
  append-only rows. Nothing is published. Tests: `test/weekly_stage2_pg/run_video.sh`, `test/weekly-video.browser.test.mjs`.
- ⛔ Apply order: merge the ingest PR (the workflow must be on main before a dispatch), then apply `docs/weekly-video.sql`.

## THE BUILD-TIME PAGE BLOCK (#hs-ssr) IS STYLED (2026-11-15)

Founder report (screenshot of `/guides/what-is-being-built-near-me/`): pages showed as plain unstyled text, "for a short time
and long time". Cause: every generated ZIP, city, project-list, project and guide document carries `<main id="hs-ssr">`, and no
stylesheet had a rule for it, so it rendered at browser defaults flush against the window edge. Inline `.quiet` counts used
app.css's dashed panel style and overlapped the text.
- **Short time:** every ZIP page (12,591 with `data_quality = 'pass'`, measured 2026-11-15) showed it until the app loaded.
- **Long time:** the 155 `coverage_coming` ZIPs keep the block above the app (`keepSsrAbove`); guide, city, project-list and
  project pages ship no script, so they never showed anything else.
- **Fix:** `#hs-ssr` takes the site container in `layout.css`, plus scoped reading styles in `app.css`. Only the `?v=` keys
  changed in the documents, which `page_semantics` excludes, so there is no IndexNow mass change.
- Test: `test/ssr-block-styled.browser.test.mjs` (renders every generated document type with JS off at desktop and phone
  width; fails 46 checks on the old CSS).

## COUNTY LAND-USE CASES: `county_cases` CONNECTOR, FIRST CONSUMER TILLAMOOK COUNTY OR (2026-11-16)

`sources/county-cases.ts` (registry key `county_cases`). For a county that publishes planning cases only as an HTML index plus a public parcel
layer. A case is pinned ONLY from the tax lots its own text names, joined to the county's Taxlots layer; EVERY named lot must resolve (a partial
match is never a verified footprint), the parcels must lie together, and the pin must be a member of the ZIP polygon (`zip_scope_members`).
The pin is a parcel centroid, labelled approximate (`location_approx`). Status is the county's own word (hearing stages only; post-decision
words such as "Appeal Period" are excluded because they do not say which decision), and the case page's status-update text is kept verbatim.
Cases that share a lot are one marker. Full record, terms check and robots crawl delay: `docs/source-registry.md` "TILLAMOOK COUNTY LAND-USE CASES".
Tests: `test/county-cases-fixture.test.ts`. County-wide notices stay separate (homesignal-ingest feeds); this connector adds only verified pins.

- **Fixes after the first live read (2026-11-17), from `docs/source-registry.md` "TILLAMOOK ... live read":**
  - Live 2026-11-16: 315 index rows, 67 significant, 1 emitted. 17 were quarantined `no_complete_tax_lot_description`.
  - **The county's list view CUTS long descriptions** (Sahhali South ends "…Tax Lots 1300, 1301, 1400, 15"); the case page has the whole text. A cut-off lot list now sends the connector to the case page, which is adopted only if it repeats THIS description and agrees with every complete lot the list showed. All named lots must still resolve.
  - **Parcel keys pad the range to two digits** (`1S0926…`, the layer's own shape); "in Section X of Township …" wording is accepted. Quarantine reasons are now distinct: `no_tax_lot_named`, `tax_lot_text_truncated`, `tax_lot_wording_unrecognized`, `quarter_section_ambiguous`.
  - **ZIP membership is by parcel, not centroid.** A project belongs on a ZIP when any part of its named parcels intersects the ZIP polygon (centroid, then points on the parcels). The pin is the centroid when that is a member, else a point ON the parcel inside this ZIP (`location_basis: parcel_portion_in_zip`). Measured: the Neskowin campground's centroid is in ZCTA 97112 and about 47% of its parcel is in 97149.
  - **Single-lot amendments are routine only when they state no scale** (`single_lot_minor_if` / `scale_if` in the registry). A large project on one lot stays in.
  - **A pin needs a working county case page** that carries its own case id; a 404, or a "not found" screen served as HTTP 200 (`page_gone_if`), is quarantined `record_page_gone`.
- **Held cases (2026-11-17):** registry `hold_cases` [{case_id, reason}] quarantines a case as `held_pending_verification` whatever status the county list shows. Used for Sahhali South (851-25-000549/548-PLNG): the county's CivicPlus list page still reads Planning Commission Hearing (newest status text Jan 2026) while a decision is reported elsewhere that could not be retrieved. Remove the hold only with the verified decision on file. Test: `test/county-cases-fixture.test.ts`.

## SOURCE ONBOARDING MUST ESTABLISH DEVELOPMENT ACTIVITY REPORT INTEGRATION (founder, 2026-11-19)

Every existing and future JODY development-related data source must be evaluated for Development Activity Report integration.
Source onboarding must establish whether eligible records reach the canonical address-level report pipeline (`n5_projects_within_radius` -> `app_projects`
hydration -> `national-report.ts` assemble) or document a valid exclusion reason.
Development Map integration alone does not establish Development Activity Report integration. Registry presence alone is not proof either, and a source
that returns zero rows near an address is not proof it was checked.
- Measured 2026-11-19 (1777 Broadway, Boulder CO): within 5 mi only `boulder-construction-permits` is served (1,171 points, 0 lines or areas). No other source
  covers Boulder (no CDOT, Boulder County or city planning-case feed in the registry), so that gap is source inventory, not report integration.
  The `record_kind = development` hydrate filter is NOT a defect there: 0 of 1,171 keys had another kind (the 159,733 `facility` rows are the EPA plane).
- Defects fixed: a transportation agency's own project program whose title says nothing ("SH 119 safety improvements") was classed `not_established` and left out,
  although Map 1 draws it; and a radius key with no hydrated row vanished silently (now `excluded.not_hydrated`).
- Test: `test/report-source-completeness.test.mjs` (point, linear and area records from TX, UT, WA, CO, filed more than 90 days ago).
- **Reconciled 2026-11-19:** the ledger is `docs/source-ledger/source-integration-ledger.json` (259 rows: 257 registry families + 2 unregistered; built by `scripts/build-source-ledger.py` from `docs/source-ledger/audit-snapshot-2026-11-19.csv`, rows md5 `a776c7e2…`); the backlog is `docs/source-remediation-backlog-2026-11-19.md`. "Spatially connected" (the active generation returns the source) is NOT end-to-end integration: hydration and report eligibility are UNVERIFIED for every real source, and no source is "fully verified". `record_kind = development` removes only the EPA facility plane (no development family is stored as `facility`).
- **PERMANENT SOURCE-INTEGRATION ACCEPTANCE (CTO, 2026-11-19).** Onboarding or changing a development source is not done until: (1) it has a ledger row; (2) its served keys hydrate to `app_projects` development rows (a lost key is counted `not_hydrated` and the report says `RECORDS_NOT_LOADED`; only a family in `retired-sources.json`, which needs a cited decision, is exempt; absence of rows is NEVER evidence of retirement); (3) point, line and polygon geometry reach the report through the existing spatial interface; (4) a transportation record is filed as Roads & infrastructure by provenance only when the registry's own text documents a capital-project program (`capital-program-sources.generated.json`; an agency name or the word "project" is never evidence); (5) an empty or incomplete retrieval is never presented as a confirmed absence. Tests: `test/report-source-completeness.test.mjs`, `test/source-ledger.test.mjs`.
- **Ledger is frozen evidence; failures are judged on every applicable source (2026-11-19).** `docs/source-ledger/audit-membership-2026-11-19.json` + the snapshot CSV are IMMUTABLE; the ledger never reads the live registry, and a source registered later is UNVERIFIED until audited (`test/lib/source-ledger-current.mjs`), so adding a source never breaks CI. `readReportInputs` reads failure evidence for the families that hydrated, the families of every key the spatial read found, and the families whose declared coverage (`source-coverage.generated.json`, `scripts/gen-source-coverage.mjs`) names the subject's verified state/county (`communities`); unknown geography applies nothing. Deploy set for the shared engine: get-development-activity-report, follow-development-report, run-property-watch, manage-property-watch.

## GOVERNMENT & CIVIC NOTICE WINDOW IN `app_refresh_zip` ⚖️ FOUNDER RULING (2026-11-27) — BUILT, NOT APPLIED

A Government & civic notice shows by its OWN date: `notice_date >= today - 14 AND notice_date <= today + 90`, where notice_date is the existing sane
`published_at` else `created_at::date`. It replaces the old rule (`created_at >= now() - 14 days`, ingest time), which hid a future-dated notice
ingested more than 14 days ago (measured 2026-11-27: 2,110 alerts across 132 communities; ZIP 80021 lost two Jefferson County BoCC items of 11-17).
Order under the 48 cap: upcoming soonest first, then past newest first, then id. ONLY the notice insert changes: the Local News insert (own 14-day
ingest window) and the shortcut inserts (`app_notice_in_window`) are untouched; the 365/730 floor stays.
- SQL of record `docs/app-refresh-zip-notice-window.sql` (+ `.rollback.sql`): a splice of the live body, fail-closed on its md5 guard, archived first.
  ⚠️ Another session splices `app_refresh_zip` too: if the live md5 moved, the migration refuses; re-read the live body and re-author the guard.
- Pages change only on each ZIP's next refresh (about every 53 hours). Test: `test/app-refresh-zip-notice-window.test.mjs` (disposable Postgres).

## REQUEST A 3-REPORT TRIAL (2026-11-29) — BUILT, SQL NOT APPLIED, SECRETS NOT SET

A "Request a 10-Report Trial" button on the Overview (`development-activity.html`) and Development Reports (`development-activity-reports.html`) pages.
A SEPARATE entitlement from the brokerage evaluation (docs/evaluation-entitlement.sql): it shares no table and never touches the brokerage snapshot or credit ledger.
- **SQL of record:** `docs/trial-requests.sql` (`trial_config`, `trial_requests`, `trial_magic_links`, `trial_report_runs`, `trial_form_attempts`, and the service-role-only functions). RLS on, no grants.
  The trial size is ONE value, `trial_config.reports_per_trial` (3); no code holds the number.
- **Flow:** form (`lib/trial-request.js`: honeypot + Cloudflare Turnstile) → `trial-request` (public, JWT off: honeypot, form checks incl. disposable domains, Turnstile fails closed, DB rate limit
  5/h per network and 3/h per email, unique `email_normalized`) → admin alert + "received" email → `trial-requests.html` (admin only: freshness of the zip's cached report, Approve / Needs data / Decline)
  → `trial-admin` → approval emails a single-use 15-minute link `trial-access.html#token=…` (token in the fragment; only its hash is stored; redeemed ONLY by the Confirm button, so scanners cannot use it up;
  redeeming sets `email_verified`) → the person signs in with the same email on Development Reports.
- **Access check (the only change to report logic):** `authorizeReportCaller` asks `zipTrialOf(email)` only when there is no brokerage trial and the sign-in email is CONFIRMED; `get-development-activity-report/zip-trial.ts`
  then geocodes, refuses an address outside the approved ZIP (403 `zip_not_in_trial`), returns an already-made property as stored (free, even at 0 left), refuses a new one at 0, and otherwise runs the same canonical
  report path (`readReportInputs` → `assemble` → `creditDecision`). A report the credit rule does not charge costs nothing. A NEW report is recorded and subtracted in ONE locked transaction (`trial_consume`).
- **Deploy order:** apply `docs/trial-requests.sql` → set secrets `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY` (already set), `TRIAL_ADMIN_EMAIL` (default hello@homesignal.net) → put the Turnstile SITE key in `lib/trial-request.js`
  (`TURNSTILE_SITE_KEY`; then update the `?v=` keys on both pages) → deploy `trial-request` (no-JWT exception, 4th in `deploy-edge-functions.yml`), `trial-admin`, `get-development-activity-report` → merge the pages.
  With no site key the form says "not open yet" and the server refuses every submission.
- Tests: `test/trial-requests.test.mjs`.

## THE PAGE BUILDER READS ONE CONSISTENT NOTICE SET PER ZIP (issue #3158, 2026-11-29)

`scripts/gen_zip_pages.py::fetch_data` reads `app_changes` in ~195 keyset pages with no shared snapshot, and
`app_refresh_zip` deletes and re-inserts a ZIP's rows with new uuids. A refresh committing between two pages left a ZIP
with some old and some new rows (live 80021 showed 4 of its 9 notices after run #3566).
- **Fix (option c2):** `reread_moved_zips` reads `app_community_meta` once more after the scan. Every ZIP whose
  `updated_at` differs from the "before" read (exact value compare) is fetched again with `app_changes?zip=eq.<zip>`, one
  request, and replaces that ZIP's scanned rows. `app_refresh_zip` writes a ZIP's rows and its meta row in one transaction.
- **Why per ZIP is enough:** every output built from these rows (page, Rule F, sitemaps, the Rule F evidence list) is a
  per-ZIP value; nothing combines `app_changes` across ZIPs. A refresh after the second meta read cannot matter, the scan is over.
- **Fails closed:** a failed or incomplete second meta read, a failed re-read, or a re-read that answers another ZIP's rows
  fails the build. More than `MOVED_ZIP_CEILING` (500) moved ZIPs fails it too, with a message.
- **Log:** one line per build, `app_changes consistency: N ZIP(s) re-read after the scan; first 10: ...`.
- **Cost:** +13 requests for the second meta read (12,751 rows at STEP 1000) and one small request per moved ZIP.
- **Not covered:** the other tables the builder reads are appended to or updated in place, so a mid-read change there is not
  a mix. A snapshot (REPEATABLE READ) was ruled out: PostgREST cannot hold one across requests, and a direct database
  connection in the Pages build would break the production-key boundary.
- Test: `test/gen-zip-pages-consistent-read.test.mjs` (mock PostgREST playing a refresh between pages; 35 checks; removing
  the hook fails 18 of them).

## ZIP PAGE HEALTH: WHAT "HEALTHY" MEANS ⚖️ FOUNDER-APPROVED (2026-12-06)

**"Healthy" is a per-tile claim about the whole ZIP page, never about "the ZIP report was refreshed".** The full definition is `docs/zip-page-health-definition.md`; its one decision lives in `HS.feedStatus` / `HS.zipTileStatus` (`lib/acq-subscriber-zip-health.js`), and nothing else may assign a health label.
- **Separate from the Live bar (Rule #0b, unchanged).** Live = the wiring works and an honest-empty page is fine. Health asks whether each ZIP page tile (development, local news, government meetings, government notices) has records AND a successful recent read. A ZIP can be Live and still Unknown.
- **Labels are the Government Notices workbook's seven only:** Healthy, Stale, Error, Verified zero, Unknown, N/A, Paused. Inventing another label is not allowed.
- **A label may never claim more than was measured.** Nothing is Healthy by default. A refresh on schedule is not Healthy by itself; the tile also needs records (or a read that verified zero) and no failure in 48 h.
- **Each tile has its own status; there is no overall badge** until the founder asks for one.
- **Worst feed wins:** Error, Stale, Unknown, then Healthy or Verified zero (both in one tile shows Healthy). Paused feeds never lower a tile; all paused = Paused; no applicable feed = N/A.
- **Today:** government meetings and notices are Unknown until per-feed read times exist (homesignal-ingest#1199); local news is Unknown until per-ZIP read times exist. The 53 h / 72 h development rule and the "has records" windows are PROVISIONAL, listed in one place (`HS.zipHealthProvisional`, mirrored in the doc), until the freshness SLA is decided.
- Test: `test/subscriber-zip-health.test.mjs` §8 (fails if a label outside the seven appears, a roll-up badge appears, or the provisional list and the doc disagree).
