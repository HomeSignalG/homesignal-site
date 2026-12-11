<!-- CLAUDE.md lines 2844-2922 | piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | chunk 3 of 3 -->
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

<!-- END chunk 3 of 3 of piece 032-7-13-map-1-serves-one-n5-generation-and-only-activation-chan | last chunk of this piece -->
