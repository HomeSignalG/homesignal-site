<!-- CLAUDE.md lines 4721-4816 | piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | chunk 6 of 13 -->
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


<!-- END chunk 6 of 13 of piece 056-7-1-epa-regulatory-is-a-separate-data-plane-from-core-map-1 | continue with the next chunk -->
