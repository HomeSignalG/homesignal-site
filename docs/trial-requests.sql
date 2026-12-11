-- docs/trial-requests.sql — "Request a 10-Report Trial" (founder request, 2026-11-29).  PARKED: NOT APPLIED to production.
--
-- A visitor asks for a small free trial from the Overview and Development Reports pages. The founder looks at the ZIP's data, approves,
-- the person confirms a single-use link, signs in with the same email, and may then make a few reports for THAT ZIP only.
--
--   public.trial_config          one row per setting; `reports_per_trial` is THE trial count (10). Change it here, nowhere else.
--   public.trial_requests        the requests (unique on the normalized email: one trial per person)
--   public.trial_magic_links     single-use, 15-minute access links (only a hash of the token is stored)
--   public.trial_report_runs     the reports a trial made (one row per property), so re-viewing one never costs a report
--   public.trial_form_attempts   rate-limit ledger for the public form (hashes only, never an address or an IP)
--
-- Everything is service-role only (RLS on, no grants): the edge functions trial-request, trial-admin and get-development-activity-report
-- call the functions below. A person never reads or writes these tables directly.
--
-- This is a SEPARATE entitlement from the brokerage evaluation (docs/evaluation-entitlement.sql): it shares no table and charges no
-- brokerage report. get-development-activity-report asks it only after the brokerage path has no membership for the caller.
--
-- Apply order: this file, then deploy trial-request, trial-admin and get-development-activity-report, then the pages.
-- Safe to run twice.

create table if not exists public.trial_config (
  key        text primary key,
  int_value  integer not null check (int_value > 0)
);
insert into public.trial_config (key, int_value) values ('reports_per_trial', 10) on conflict (key) do nothing;

create or replace function public.trial_report_count() returns integer
language sql stable set search_path = public as $$ select int_value from public.trial_config where key = 'reports_per_trial' $$;

create table if not exists public.trial_requests (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  email             text not null check (length(email) <= 254),
  email_normalized  text not null check (length(email_normalized) <= 254),
  zip_code          text not null check (zip_code ~ '^[0-9]{5}$'),
  report_type       text not null check (report_type in ('overview', 'development', 'both')),
  name              text check (length(name) <= 120),
  company           text check (length(company) <= 160),
  use_case          text check (length(use_case) <= 500),
  status            text not null default 'pending' check (status in ('pending', 'approved', 'needs_data', 'declined')),
  email_verified    boolean not null default false,
  reports_remaining integer not null default public.trial_report_count() check (reports_remaining >= 0),
  approved_at       timestamptz,
  admin_notes       text check (length(admin_notes) <= 1000),
  decided_by        text
);
-- ONE trial per person: the normalized email (lowercase; Gmail dots and +tags removed) is unique.
create unique index if not exists trial_requests_email_normalized_key on public.trial_requests (email_normalized);
create index if not exists trial_requests_status_idx on public.trial_requests (status, created_at desc);

create table if not exists public.trial_magic_links (
  token_hash  text primary key,
  request_id  uuid not null references public.trial_requests(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);

create table if not exists public.trial_report_runs (
  request_id    uuid not null references public.trial_requests(id) on delete cascade,
  address_hash  text not null,
  created_at    timestamptz not null default now(),
  body          jsonb not null,   -- the report as made: the engine keeps the customer's address in a separate private layer, never in this body
  primary key (request_id, address_hash)
);

create table if not exists public.trial_form_attempts (
  id       bigserial primary key,
  bucket   text not null check (bucket in ('ip', 'email')),
  key_hash text not null,
  at       timestamptz not null default now()
);
create index if not exists trial_form_attempts_lookup on public.trial_form_attempts (bucket, key_hash, at desc);

alter table public.trial_config        enable row level security;
alter table public.trial_requests      enable row level security;
alter table public.trial_magic_links   enable row level security;
alter table public.trial_report_runs   enable row level security;
alter table public.trial_form_attempts enable row level security;
revoke all on public.trial_config, public.trial_requests, public.trial_magic_links, public.trial_report_runs, public.trial_form_attempts from public, anon, authenticated;
revoke all on sequence public.trial_form_attempts_id_seq from public, anon, authenticated;

-- ── the public form ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Rate limit: at most 5 attempts per hour from one network and 3 per hour for one person. A refused attempt records nothing.
create or replace function public.trial_rate_claim(p_ip_hash text, p_email_norm text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ip_n integer; em_n integer;
begin
  perform pg_advisory_xact_lock(hashtext('trial_rate:' || p_ip_hash));
  delete from public.trial_form_attempts where at < now() - interval '1 day';
  select count(*) into ip_n from public.trial_form_attempts where bucket = 'ip' and key_hash = p_ip_hash and at > now() - interval '1 hour';
  select count(*) into em_n from public.trial_form_attempts where bucket = 'email' and key_hash = p_email_norm and at > now() - interval '1 hour';
  if ip_n >= 5 or em_n >= 3 then return false; end if;
  insert into public.trial_form_attempts (bucket, key_hash) values ('ip', p_ip_hash), ('email', p_email_norm);
  return true;
end $$;

create or replace function public.trial_submit(p_email text, p_email_norm text, p_zip text, p_type text, p_name text, p_company text, p_use text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  insert into public.trial_requests (email, email_normalized, zip_code, report_type, name, company, use_case)
  values (p_email, p_email_norm, p_zip, p_type, nullif(btrim(p_name), ''), nullif(btrim(p_company), ''), nullif(btrim(p_use), ''))
  on conflict (email_normalized) do nothing
  returning id into rid;
  if rid is null then return jsonb_build_object('status', 'duplicate'); end if;
  return jsonb_build_object('status', 'created', 'id', rid);
end $$;

-- ── the admin view ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Freshness is read from the cached development report of the ZIP (the same cache the Development Map uses): when it was last refreshed and
-- how many records it holds. A ZIP with no cached report reads null, which the page shows as "no data yet".
create or replace function public.trial_admin_list() returns table (
  id uuid, created_at timestamptz, email text, zip_code text, report_type text, name text, company text, use_case text, status text,
  email_verified boolean, reports_remaining integer, approved_at timestamptz, admin_notes text,
  zip_last_updated timestamptz, zip_dev_records integer, zip_facility_records integer
) language sql security definer set search_path = public as $$
  select r.id, r.created_at, r.email, r.zip_code, r.report_type, r.name, r.company, r.use_case, r.status,
         r.email_verified, r.reports_remaining, r.approved_at, r.admin_notes,
         d.refreshed_at,
         case when d.zip is null then null else coalesce((d.counts->>'development')::integer, 0) end,
         case when d.zip is null then null else coalesce((d.counts->>'facilities')::integer, 0) end
  from public.trial_requests r
  left join public.development_reports d on d.zip = r.zip_code
  order by (r.status = 'pending') desc, r.created_at desc
  limit 500
$$;

create or replace function public.trial_decide(p_id uuid, p_status text, p_notes text, p_admin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.trial_requests;
begin
  if p_status not in ('approved', 'needs_data', 'declined') then raise exception 'BAD_STATUS'; end if;
  update public.trial_requests
     set status = p_status,
         admin_notes = coalesce(nullif(btrim(p_notes), ''), admin_notes),
         decided_by = p_admin,
         approved_at = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end,
         -- a person who is no longer approved cannot keep a verified session open
         email_verified = case when p_status = 'approved' then email_verified else false end
   where id = p_id
   returning * into r;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_status <> 'approved' then
    update public.trial_magic_links set expires_at = now() where request_id = p_id and used_at is null;
  end if;
  return jsonb_build_object('id', r.id, 'email', r.email, 'zip_code', r.zip_code, 'status', r.status, 'name', r.name);
end $$;

-- A link lives 15 minutes and can be used once. A newer link replaces any older unused one.
create or replace function public.trial_issue_link(p_id uuid, p_token_hash text, p_minutes integer default 15) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.trial_requests;
begin
  select * into r from public.trial_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  update public.trial_magic_links set expires_at = now() where request_id = p_id and used_at is null;
  insert into public.trial_magic_links (token_hash, request_id, expires_at) values (p_token_hash, p_id, now() + make_interval(mins => p_minutes));
  return jsonb_build_object('email', r.email, 'name', r.name, 'zip_code', r.zip_code);
end $$;

-- Redeeming is the person pressing the confirm button on the landing page (a scanner that merely opens the link never calls this).
create or replace function public.trial_redeem(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  update public.trial_magic_links l set used_at = now()
   from public.trial_requests r
   where l.token_hash = p_token_hash and l.used_at is null and l.expires_at > now()
     and r.id = l.request_id and r.status = 'approved'
   returning l.request_id into rid;
  if rid is null then return jsonb_build_object('status', 'unusable'); end if;
  update public.trial_requests set email_verified = true where id = rid;
  return jsonb_build_object('status', 'ok');
end $$;

-- ── report access (called by get-development-activity-report and trial-request `status`) ───────────────────────────────────────────
create or replace function public.trial_standing(p_email_norm text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(t) from (
    select r.id, r.status, r.email_verified, r.zip_code, r.reports_remaining, r.report_type,
           -- the size of THIS trial: what is left plus what it has made (so a later change to trial_config never rewrites an earlier trial's words)
           r.reports_remaining + (select count(*)::integer from public.trial_report_runs x where x.request_id = r.id) as reports_total
    from public.trial_requests r where r.email_normalized = p_email_norm
  ) t
$$;

create or replace function public.trial_run_get(p_id uuid, p_address_hash text) returns jsonb
language sql stable security definer set search_path = public as $$
  select body from public.trial_report_runs where request_id = p_id and address_hash = p_address_hash
$$;

-- Records a NEW report and takes one from the trial in ONE transaction. A property already reported is returned as stored and costs nothing.
-- Every condition is re-checked here under a row lock, so two requests at once can never spend the same report twice.
create or replace function public.trial_consume(p_id uuid, p_zip text, p_address_hash text, p_body jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.trial_requests; existing jsonb;
begin
  select * into r from public.trial_requests where id = p_id for update;
  if not found or r.status <> 'approved' or not r.email_verified or r.zip_code <> p_zip then raise exception 'NOT_ENTITLED'; end if;
  select body into existing from public.trial_report_runs where request_id = p_id and address_hash = p_address_hash;
  if found then return jsonb_build_object('replayed', true, 'body', existing, 'reports_remaining', r.reports_remaining); end if;
  if r.reports_remaining <= 0 then raise exception 'TRIAL_COMPLETE'; end if;
  insert into public.trial_report_runs (request_id, address_hash, body) values (p_id, p_address_hash, p_body);
  update public.trial_requests set reports_remaining = reports_remaining - 1 where id = p_id returning reports_remaining into r.reports_remaining;
  return jsonb_build_object('replayed', false, 'reports_remaining', r.reports_remaining);
end $$;

revoke all on function public.trial_rate_claim(text, text), public.trial_submit(text, text, text, text, text, text, text), public.trial_admin_list(),
  public.trial_decide(uuid, text, text, text), public.trial_issue_link(uuid, text, integer), public.trial_redeem(text), public.trial_standing(text),
  public.trial_run_get(uuid, text), public.trial_consume(uuid, text, text, jsonb), public.trial_report_count() from public, anon, authenticated;
grant execute on function public.trial_rate_claim(text, text), public.trial_submit(text, text, text, text, text, text, text), public.trial_admin_list(),
  public.trial_decide(uuid, text, text, text), public.trial_issue_link(uuid, text, integer), public.trial_redeem(text), public.trial_standing(text),
  public.trial_run_get(uuid, text), public.trial_consume(uuid, text, text, jsonb), public.trial_report_count() to service_role;
