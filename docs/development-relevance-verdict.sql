-- DEVELOPMENT RELEVANCE VERDICT (PR 1 of 7): a versioned, append-only record of whether a development
-- record is neighbourhood-facing ("include") or minor/routine work ("exclude"), for the serving readers
-- (Map 1 and the Development Activity Report) to share. NOTHING READS IT YET. This file is inert:
--   * it does not touch public.n5_expected_input, geo.n5_*, public.n5_projects_within_radius, app_projects,
--     national-report.ts or any Map 1 file;
--   * with the table empty every record resolves to INCLUDE (the readers use left join + coalesce, below).
--
-- DESIGN RULES (CLAUDE.md, "Permanent historical intelligence"):
--   * Classification is versioned history. A rule change APPENDS rows with a new rule_version; nothing is
--     rewritten and nothing is deleted. A trigger refuses UPDATE, DELETE and TRUNCATE on both tables.
--   * A bad row (or a bad backfill run) is IGNORED, never deleted: append a row to
--     development_relevance_ignore. Un-ignoring is another appended row. The newest row per
--     (rule_version, run_id) decides.
--   * Writes are service-role only. No anon/authenticated grant exists, and RLS is on with no policy.
--
-- READER CONTRACT (used by later PRs; stated here so it cannot drift):
--     select p.*, coalesce(v.include, true) as include
--       from public.app_projects p
--       left join public.development_relevance_current v
--              on v.source_key = p.source_key and v.source_seq = p.source_seq
--   A record with NO verdict, or whose every verdict is ignored, is INCLUDED. Nothing disappears before it
--   has been classified. A verdict whose input_hash no longer matches the live row is STALE: still read
--   (include/exclude as recorded), counted by a monitor in a later PR, never turned into a hide.
--
-- OPEN DECISIONS recorded in the spec, not settled here:
--   * grain: (source_key, source_seq) is used. app_projects holds one row per (zip, source_key, source_seq),
--     so ZIP copies of one record share a verdict. If the founder rules for source_key alone, drop source_seq.
--   * which outcomes later hide a record on Map 1 (routine_work only, or also relevance_not_established).
--
-- ROLLBACK (this file only): see the commented block at the end. Dropping these objects affects nothing else.

create table if not exists public.development_relevance_verdict (
  verdict_id    bigint generated always as identity primary key,
  source_key    text        not null,
  source_seq    smallint    not null,
  rule_version  text        not null check (btrim(rule_version) <> ''),   -- e.g. 'relevance-4'
  run_id        text        not null default 'unspecified' check (btrim(run_id) <> ''), -- one classifier/backfill run
  input_hash    bytea       not null,       -- md5 of the fields the rule read (type, name, type_raw, scope_text, registry_id)
  include       boolean     not null,
  reason        text        not null check (btrim(reason) <> ''),         -- basis, routine_work, relevance_not_established ...
  evidence      text,
  classified_at timestamptz not null default now()
);

-- a verdict is identified by its record, rule and input: re-running the same rule on the same input is a no-op
create unique index if not exists development_relevance_verdict_identity
  on public.development_relevance_verdict (source_key, source_seq, rule_version, input_hash);
-- serves the current-verdict view's DISTINCT ON
create index if not exists development_relevance_verdict_current_ix
  on public.development_relevance_verdict (source_key, source_seq, classified_at desc, verdict_id desc);
create index if not exists development_relevance_verdict_run_ix
  on public.development_relevance_verdict (rule_version, run_id);

-- Append-only ledger of ignored rule versions / runs. run_id NULL means "the whole rule_version".
create table if not exists public.development_relevance_ignore (
  ignore_id    bigint generated always as identity primary key,
  rule_version text        not null check (btrim(rule_version) <> ''),
  run_id       text,
  ignored      boolean     not null,       -- true = ignore; false = stop ignoring (a later row overrides an earlier one)
  reason       text        not null check (btrim(reason) <> ''),
  set_by       text        not null default 'system',
  set_at       timestamptz not null default now()
);
create index if not exists development_relevance_ignore_ix
  on public.development_relevance_ignore (rule_version, run_id, set_at desc, ignore_id desc);

-- ---- append-only enforcement ------------------------------------------------------------------------
create or replace function public.development_relevance_append_only() returns trigger
language plpgsql as $$
begin
  raise exception '% on % is refused: this table is append-only (ignore a bad row with development_relevance_ignore)',
    tg_op, tg_table_name using errcode = '55000';
end $$;

drop trigger if exists development_relevance_verdict_no_change on public.development_relevance_verdict;
create trigger development_relevance_verdict_no_change
  before update or delete on public.development_relevance_verdict
  for each row execute function public.development_relevance_append_only();
drop trigger if exists development_relevance_verdict_no_truncate on public.development_relevance_verdict;
create trigger development_relevance_verdict_no_truncate
  before truncate on public.development_relevance_verdict
  for each statement execute function public.development_relevance_append_only();

drop trigger if exists development_relevance_ignore_no_change on public.development_relevance_ignore;
create trigger development_relevance_ignore_no_change
  before update or delete on public.development_relevance_ignore
  for each row execute function public.development_relevance_append_only();
drop trigger if exists development_relevance_ignore_no_truncate on public.development_relevance_ignore;
create trigger development_relevance_ignore_no_truncate
  before truncate on public.development_relevance_ignore
  for each statement execute function public.development_relevance_append_only();

-- ---- access -----------------------------------------------------------------------------------------
alter table public.development_relevance_verdict enable row level security;
alter table public.development_relevance_ignore  enable row level security;
revoke all on public.development_relevance_verdict from public, anon, authenticated;
revoke all on public.development_relevance_ignore  from public, anon, authenticated;
grant select, insert on public.development_relevance_verdict to service_role;
grant select, insert on public.development_relevance_ignore  to service_role;
grant usage on sequence public.development_relevance_verdict_verdict_id_seq to service_role;
grant usage on sequence public.development_relevance_ignore_ignore_id_seq  to service_role;

-- ---- the effective ignore list and the current verdict ----------------------------------------------
-- The newest ignore row per (rule_version, run_id) decides; only the ones whose newest row says ignored apply.
create or replace view public.development_relevance_ignored
  with (security_invoker = true) as
select rule_version, run_id
  from (select distinct on (rule_version, coalesce(run_id, ''))
               rule_version, run_id, ignored
          from public.development_relevance_ignore
         order by rule_version, coalesce(run_id, ''), set_at desc, ignore_id desc) latest
 where ignored;

-- The newest NON-ignored verdict per record. Ignoring the newest row exposes the one before it, so a bad
-- run can be skipped without losing the last good verdict.
create or replace view public.development_relevance_current
  with (security_invoker = true) as
select distinct on (v.source_key, v.source_seq)
       v.verdict_id, v.source_key, v.source_seq, v.rule_version, v.run_id, v.input_hash,
       v.include, v.reason, v.evidence, v.classified_at
  from public.development_relevance_verdict v
 where not exists (select 1 from public.development_relevance_ignored i
                    where i.rule_version = v.rule_version
                      and (i.run_id is null or i.run_id = v.run_id))
 order by v.source_key, v.source_seq, v.classified_at desc, v.verdict_id desc;

revoke all on public.development_relevance_ignored from public, anon, authenticated;
revoke all on public.development_relevance_current from public, anon, authenticated;
grant select on public.development_relevance_ignored to service_role;
grant select on public.development_relevance_current to service_role;

comment on table public.development_relevance_verdict is
  'Append-only, versioned relevance verdicts for development records. Nothing reads it yet (PR 1 of 7). No verdict = include.';
comment on table public.development_relevance_ignore is
  'Append-only ledger of ignored rule versions or runs. The newest row per (rule_version, run_id) decides.';
comment on view public.development_relevance_current is
  'Newest non-ignored verdict per (source_key, source_seq). Readers left-join it and coalesce(include, true).';

-- ---- ROLLBACK (not executed; this file only) ----------------------------------------------------------
-- drop view if exists public.development_relevance_current;
-- drop view if exists public.development_relevance_ignored;
-- drop table if exists public.development_relevance_ignore;
-- drop table if exists public.development_relevance_verdict;
-- drop function if exists public.development_relevance_append_only();
