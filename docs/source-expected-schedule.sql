-- Expected read schedule for the development sources, stored ONCE as a class rule (founder, 2026-12-04, option A). ADDITIVE: one small table.
-- Why a class rule and not source_registry.refresh_cadence: source_registry holds 6 rows (4 FinCEN archive families that have no scheduled read, 2 test fixtures)
-- and none of the 247 development sources the Subscriber ZIP Health card lists. Those 6 rows are deliberately left empty: no cadence is recorded for them anywhere.
-- Evidence (measured 2026-12-01): pg_cron job 14 `dev-reports-rolling-refresh` runs `*/2 * * * *` -> select public.dev_refresh_tick(8, 20), 8 ZIPs per run = 240 ZIPs
-- per hour, so one ZIP's report (and every development source read for it) is refreshed about every 53 h. 72 h is the window public.app_coverage_states already
-- uses for a report still on schedule. Both numbers are the same sweep, not a per-publisher claim.
-- Government feeds have NO row on purpose: no per-feed read time is recorded (tracked in homesignal-ingest#1199).
-- (applied as ONE transaction by apply_migration; do not add begin/commit)
create table if not exists public.source_expected_schedule (
  scope               text primary key check (scope in ('development_source')),
  expected_interval_h integer not null check (expected_interval_h > 0),
  stale_after_h       integer not null,
  basis               text not null,
  recorded_on         date not null default current_date,
  check (stale_after_h >= expected_interval_h)
);
alter table public.source_expected_schedule enable row level security;
revoke all on public.source_expected_schedule from public, anon, authenticated;

insert into public.source_expected_schedule (scope, expected_interval_h, stale_after_h, basis)
values ('development_source', 53, 72,
  'pg_cron job 14 dev-reports-rolling-refresh (*/2 * * * *, dev_refresh_tick(8, 20)): 240 ZIPs per hour, one full sweep about every 53 h; 72 h is the coverage-state window for a report still on schedule. Measured from the ZIP report refreshed_at, not from app_projects.last_seen_at.')
on conflict (scope) do update set expected_interval_h = excluded.expected_interval_h, stale_after_h = excluded.stale_after_h, basis = excluded.basis;
