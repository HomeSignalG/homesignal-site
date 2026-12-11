<!-- CLAUDE.md lines 7124-7141 | piece 108-request-a-3-report-trial-2026-11-29-built-sql-not-applied-se | chunk 1 of 1 -->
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

<!-- END chunk 1 of 1 of piece 108-request-a-3-report-trial-2026-11-29-built-sql-not-applied-se | last chunk of this piece -->
