<!-- CLAUDE.md lines 1464-1482 | piece 017-5-deploy-workflow | chunk 2 of 2 -->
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

<!-- END chunk 2 of 2 of piece 017-5-deploy-workflow | last chunk of this piece -->
