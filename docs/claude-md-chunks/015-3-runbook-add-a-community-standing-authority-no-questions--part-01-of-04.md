<!-- CLAUDE.md lines 862-982 | piece 015-3-runbook-add-a-community-standing-authority-no-questions | chunk 1 of 4 -->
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

<!-- END chunk 1 of 4 of piece 015-3-runbook-add-a-community-standing-authority-no-questions | continue with the next chunk -->
