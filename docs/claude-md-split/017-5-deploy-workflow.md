<!-- CLAUDE.md lines 1323-1482 -->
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

