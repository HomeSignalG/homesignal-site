<!-- CLAUDE.md lines 7142-7161 | piece 109-the-page-builder-reads-one-consistent-notice-set-per-zip-iss | chunk 1 of 1 -->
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

<!-- END chunk 1 of 1 of piece 109-the-page-builder-reads-one-consistent-notice-set-per-zip-iss | last chunk of this piece -->
