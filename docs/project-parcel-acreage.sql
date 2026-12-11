-- docs/project-parcel-acreage.sql — PARCEL ACREAGE, STORED ONCE PER PERMIT (2026-12-11, founder) — PARKED, NOT APPLIED
--
-- WHAT. The land area of the PARCEL a development record sits on, from the county's own parcel data, stored ONCE so that the
-- Bluesky MAPS post (Tab 12), Map 1 and the Development Activity Report all read the same number. Founder: "the acreage is
-- important to quality of life determination"; "store the acreage once ... otherwise the post, Map 1 and the report can each show a
-- different number".
--
-- WHAT IT IS NOT. It is the PARCEL's acres, never "the area the permit covers" and never the source-stated project size (that is
-- homesignal-site#3191's separate `stated_size`). Surfaces must say "Parcel", with the source: "Parcel: 0.17 ac (<source>)".
--
-- CANONICAL PATH. county parcel data -> a county adapter (homesignal-ingest bluesky/lib/parcel-adapters/*, behind parcel-lookup.mjs)
-- -> public.record_project_parcel_acreage() -> public.project_parcel_acreage -> the three surfaces. No surface computes acreage.
-- Absence of a row means UNKNOWN, never zero. Only a match with a positive acreage is stored.
--
-- HISTORY SURVIVES. A changed value (a lot split or merge) appends to project_parcel_acreage_history (append-only, trigger-enforced);
-- the current table keeps one row per source_key. source_key is the durable identity of a permit and survives app_projects rebuilds,
-- which is why this is a table and not a column on app_projects.
--
-- NO PERSONAL DATA. Owner names are never stored. Reads are public (county parcel acreage is public record); writes are service role only.

create table if not exists public.project_parcel_acreage (
  source_key              text primary key,
  parcel_id               text not null,
  parcel_acres            numeric(14,4) not null check (parcel_acres > 0),
  parcel_source           text not null check (length(btrim(parcel_source)) > 0),
  parcel_match_confidence text not null check (parcel_match_confidence in ('exact','fuzzy')),
  parcel_matched_at       timestamptz not null,
  recorded_at             timestamptz not null default now()
);

create table if not exists public.project_parcel_acreage_history (
  id                      bigserial primary key,
  source_key              text not null,
  parcel_id               text not null,
  parcel_acres            numeric(14,4) not null,
  parcel_source           text not null,
  parcel_match_confidence text not null,
  parcel_matched_at       timestamptz not null,
  recorded_at             timestamptz not null default now()
);
create index if not exists project_parcel_acreage_history_key_idx on public.project_parcel_acreage_history (source_key, id);

create or replace function public.project_parcel_acreage_history_guard() returns trigger
language plpgsql as $f$
begin
  raise exception 'project_parcel_acreage_history is append-only';
end $f$;
drop trigger if exists project_parcel_acreage_history_noedit on public.project_parcel_acreage_history;
create trigger project_parcel_acreage_history_noedit before update or delete on public.project_parcel_acreage_history
  for each row execute function public.project_parcel_acreage_history_guard();

create or replace function public.project_parcel_acreage_log() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  insert into public.project_parcel_acreage_history
    (source_key, parcel_id, parcel_acres, parcel_source, parcel_match_confidence, parcel_matched_at)
  values (new.source_key, new.parcel_id, new.parcel_acres, new.parcel_source, new.parcel_match_confidence, new.parcel_matched_at);
  return new;
end $f$;
drop trigger if exists project_parcel_acreage_log_trg on public.project_parcel_acreage;
create trigger project_parcel_acreage_log_trg after insert or update on public.project_parcel_acreage
  for each row execute function public.project_parcel_acreage_log();

-- The one writer. A refresh of an unchanged answer writes nothing (no history row, no recorded_at churn).
create or replace function public.record_project_parcel_acreage(p jsonb) returns text
language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  k text := nullif(btrim(p->>'source_key'), '');
  a numeric;
  conf text := p->>'parcel_match_confidence';
  r public.project_parcel_acreage%rowtype;
begin
  if k is null then raise exception 'source_key required'; end if;
  begin a := (p->>'parcel_acres')::numeric; exception when others then a := null; end;
  if a is null or a <= 0 then return 'skipped_no_acreage'; end if;          -- never store an unknown as a number
  if conf is null or conf not in ('exact','fuzzy') then raise exception 'parcel_match_confidence must be exact or fuzzy'; end if;
  select * into r from public.project_parcel_acreage where source_key = k;
  if found and r.parcel_id = p->>'parcel_id' and r.parcel_acres = round(a, 4)
     and r.parcel_source = p->>'parcel_source' and r.parcel_match_confidence = conf then
    return 'unchanged';
  end if;
  insert into public.project_parcel_acreage as t (source_key, parcel_id, parcel_acres, parcel_source, parcel_match_confidence, parcel_matched_at)
  values (k, p->>'parcel_id', round(a, 4), p->>'parcel_source', conf, coalesce((p->>'parcel_matched_at')::timestamptz, now()))
  on conflict (source_key) do update set
    parcel_id = excluded.parcel_id, parcel_acres = excluded.parcel_acres, parcel_source = excluded.parcel_source,
    parcel_match_confidence = excluded.parcel_match_confidence, parcel_matched_at = excluded.parcel_matched_at, recorded_at = now();
  return case when r.source_key is null then 'inserted' else 'updated' end;
end $f$;

-- RLS on. Public may SELECT (county parcel acreage is public record); nobody but the service role writes.
alter table public.project_parcel_acreage enable row level security;
alter table public.project_parcel_acreage_history enable row level security;
drop policy if exists project_parcel_acreage_read on public.project_parcel_acreage;
create policy project_parcel_acreage_read on public.project_parcel_acreage for select to anon, authenticated using (true);
revoke all on public.project_parcel_acreage, public.project_parcel_acreage_history from public, anon, authenticated;
grant select on public.project_parcel_acreage to anon, authenticated;
revoke all on function public.record_project_parcel_acreage(jsonb) from public, anon, authenticated;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.project_parcel_acreage to service_role;
    grant select, insert on public.project_parcel_acreage_history to service_role;
    grant usage on sequence public.project_parcel_acreage_history_id_seq to service_role;
    grant execute on function public.record_project_parcel_acreage(jsonb) to service_role;
  end if;
end $g$;
