-- ============================================================================
-- PRE-REGISTERED COMPLIMENTARY ACCESS (founder, 2026-11-29)  SQL OF RECORD. NOT APPLIED to production; needs the founder's own go.
-- The two partner contacts cannot be made to sign up, so their email addresses are pre-registered (run-time parameters of the seed, never in this repository). When an INDIVIDUAL account is created for a CONFIRMED email that
-- matches a pending row, the normal named exception (public.billing_complimentary: same reason, approver and expiry) is created for that new account and the
-- pending row is marked used, all in the transaction that creates the account. Nothing here widens the gate: an account with no row still has to pay.
--
-- WHAT IT ADDS (additive; nothing existing is edited or replaced)
--   * public.billing_complimentary_pending: one row per pre-registered email (lower-cased key), status pending | used | revoked. System/owner-only: row level
--     security on, no grant to any API role, never deleted, only pending -> used or pending -> revoked.
--   * public.billing_complimentary_pending_add(email, expires_at, approved_by) and _revoke(email): run by the database owner in SQL, like the gate and the
--     exception grant (not even service_role may call them).
--   * public.billing_complimentary_claim_failure: an append-only, owner-only log. A grant that fails never blocks the signup: it is rolled back, logged here, and the signup carries on.
--   * public.billing_complimentary_claim_on_signup(): the trigger function. AFTER INSERT on public.brokerage_member, so it runs inside the transaction of
--     public.individual_signup (or any other path that makes an individual account's owner) without editing that function.
--
-- THE RULES (each is pinned by test/paddle_preregister_pg)
--   * Only an INDIVIDUAL account's OWNER membership triggers it. A brokerage account, an agent seat or a deactivated membership never does.
--   * The email on auth.users must be CONFIRMED (email_confirmed_at is not null). An unconfirmed address is never granted, now or later (an account is made with
--     a confirmed email in the first place; the signup refuses otherwise).
--   * Matching is exact on lower(btrim(email)), nothing fuzzy: no plus-addressing, no domain match, no prefix.
--   * A pending row is used at most once and only while pending. A revoked row never grants. An expired pending row never grants.
--   * The new exception copies reason, approver and expiry from the pending row, so the access ends at the same instant; after it, the account is a normal
--     paying account (billing_complimentary_active is false once the expiry passes). Nothing is deleted.
--   * A normal signup (no matching row) is untouched: the trigger returns without writing anything.
--   * The addresses are never in this repository: they are run-time parameters of docs/paddle-billing-partner-preregister-seed.sql.
--
-- ORDER: docs/paddle-billing.sql and docs/individual-agent-signup.sql first (the preconditions below refuse otherwise). Idempotent: safe to run twice.
-- ============================================================================

-- ---- 0. PRECONDITIONS (fail closed) ------------------------------------------------------------------------
do $pre$
begin
  if to_regclass('public.billing_complimentary') is null or to_regprocedure('public.billing_complimentary_active(uuid)') is null then
    raise exception 'partner_preregister: apply docs/paddle-billing.sql first (the named exception table)';
  end if;
  if to_regclass('public.brokerage_member') is null or to_regclass('public.brokerage_account') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'brokerage_account' and column_name = 'account_type') then
    raise exception 'partner_preregister: apply docs/individual-agent-signup.sql first (the individual account type)';
  end if;
  if to_regclass('auth.users') is null then raise exception 'partner_preregister: auth.users does not exist'; end if;
end $pre$;

-- ---- 1. THE PENDING TABLE ----------------------------------------------------------------------------------
create table if not exists public.billing_complimentary_pending (
  id                  bigint generated always as identity primary key,
  email_key           text        not null,
  reason              text        not null,
  approved_by         text        not null,
  expires_at          timestamptz,
  status              text        not null default 'pending',
  created_at          timestamptz not null default now(),
  used_at             timestamptz,
  used_brokerage_id   uuid        references public.brokerage_account (id),
  complimentary_id    bigint      references public.billing_complimentary (id),
  revoked_at          timestamptz,
  constraint billing_complimentary_pending_key     check (email_key = lower(btrim(email_key)) and email_key ~ '^[^@\s]+@[^@\s]+$' and char_length(email_key) <= 254),
  constraint billing_complimentary_pending_reason  check (length(btrim(reason)) >= 8),
  constraint billing_complimentary_pending_approver check (length(btrim(approved_by)) >= 3),
  constraint billing_complimentary_pending_status  check (status in ('pending', 'used', 'revoked')),
  constraint billing_complimentary_pending_used    check ((status = 'used') = (used_at is not null and used_brokerage_id is not null and complimentary_id is not null)),
  constraint billing_complimentary_pending_revoked check ((status = 'revoked') = (revoked_at is not null))
);
-- one OPEN (pending) row per email; used and revoked rows stay as history and block nothing
create unique index if not exists billing_complimentary_pending_one_open on public.billing_complimentary_pending (email_key) where status = 'pending';
-- a used row is tied to exactly one exception and one account, so it can never be used twice
create unique index if not exists billing_complimentary_pending_one_use on public.billing_complimentary_pending (complimentary_id) where complimentary_id is not null;

create or replace function public.billing_complimentary_pending_guard() returns trigger
language plpgsql set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'UPDATE' then raise exception 'billing_complimentary_pending: rows are never deleted or truncated (revoke instead)' using errcode = '55000'; end if;
  if old.status <> 'pending' or new.status not in ('used', 'revoked')
     or (new.id, new.email_key, new.reason, new.approved_by, new.expires_at, new.created_at) is distinct from (old.id, old.email_key, old.reason, old.approved_by, old.expires_at, old.created_at) then
    raise exception 'billing_complimentary_pending: the only change allowed is pending -> used or pending -> revoked' using errcode = '55000';
  end if;
  return new;
end $$;
drop trigger if exists billing_complimentary_pending_guard on public.billing_complimentary_pending;
create trigger billing_complimentary_pending_guard before update on public.billing_complimentary_pending for each row execute function public.billing_complimentary_pending_guard();
drop trigger if exists billing_complimentary_pending_no_delete on public.billing_complimentary_pending;
create trigger billing_complimentary_pending_no_delete before delete or truncate on public.billing_complimentary_pending for each statement execute function public.billing_complimentary_pending_guard();

-- THE FAILURE LOG: a grant that fails never blocks a signup (see section 3); it is recorded here instead, append-only, owner-only. It stores the user, the account, the pending row id,
-- the SQLSTATE and a short message, never the email address.
create table if not exists public.billing_complimentary_claim_failure (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  user_id     uuid,
  brokerage_id uuid,
  pending_id  bigint,
  sqlstate    text        not null,
  message     text        not null
);
create or replace function public.billing_complimentary_claim_failure_guard() returns trigger
language plpgsql set search_path = public, pg_temp
as $$ begin raise exception 'billing_complimentary_claim_failure: rows are only ever added' using errcode = '55000'; end $$;
drop trigger if exists billing_complimentary_claim_failure_guard on public.billing_complimentary_claim_failure;
create trigger billing_complimentary_claim_failure_guard before update or delete on public.billing_complimentary_claim_failure for each row execute function public.billing_complimentary_claim_failure_guard();
drop trigger if exists billing_complimentary_claim_failure_no_truncate on public.billing_complimentary_claim_failure;
create trigger billing_complimentary_claim_failure_no_truncate before truncate on public.billing_complimentary_claim_failure for each statement execute function public.billing_complimentary_claim_failure_guard();

-- ---- 2. REGISTER AND REVOKE (database owner only) ----------------------------------------------------------
create or replace function public.billing_complimentary_pending_add(p_email text, p_expires_at timestamptz, p_approved_by text default 'founder') returns bigint
language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_key text := lower(btrim(coalesce(p_email, ''))); v_id bigint;
begin
  if p_expires_at is not null and p_expires_at <= now() then raise exception 'billing_complimentary_pending: the expiry must be in the future' using errcode = '22023'; end if;
  insert into public.billing_complimentary_pending (email_key, reason, approved_by, expires_at)
  values (v_key, 'partner, approved by founder', p_approved_by, p_expires_at) returning id into v_id;
  return v_id;
end $$;
create or replace function public.billing_complimentary_pending_revoke(p_email text) returns integer
language plpgsql security definer set search_path = public, pg_temp
as $$
declare n integer;
begin
  update public.billing_complimentary_pending p set status = 'revoked', revoked_at = now()
   where p.email_key = lower(btrim(coalesce(p_email, ''))) and p.status = 'pending';
  get diagnostics n = row_count;
  return n;
end $$;

-- ---- 3. THE CLAIM, IN THE SIGNUP TRANSACTION -----------------------------------------------------------------
-- A FAILURE HERE MUST NEVER BLOCK A SIGNUP (founder, 2026-11-29). The whole grant runs in its own sub-transaction (a plpgsql block with an exception handler = a savepoint): if anything inside raises,
-- the exception row and the "used" mark are rolled back together, the signup carries on, and one row is written to billing_complimentary_claim_failure. The pending row then stays pending, so
-- it is still there for the manual grant (docs/paddle-billing-2026-11-16.md 11a). Only a failed grant is swallowed; the signup's own checks are untouched. Query cancellation is not caught.
create or replace function public.billing_complimentary_claim_on_signup() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_email text; v_p public.billing_complimentary_pending; v_id bigint;
begin
  if new.role <> 'owner' or new.status <> 'active' then return new; end if;
  begin
    if not exists (select 1 from public.brokerage_account a where a.id = new.brokerage_id and a.account_type = 'individual') then return new; end if;
    select lower(btrim(u.email)) into v_email from auth.users u where u.id = new.user_id and u.email_confirmed_at is not null;
    if v_email is null or v_email = '' then return new; end if;
    -- the row lock makes two simultaneous signups of one email grant once: the second re-reads the row after the first commits and finds it used
    select * into v_p from public.billing_complimentary_pending p
     where p.email_key = v_email and p.status = 'pending' and (p.expires_at is null or p.expires_at > now()) for update;
    if not found then return new; end if;
    insert into public.billing_complimentary (brokerage_id, reason, approved_by, expires_at)
    values (new.brokerage_id, v_p.reason, v_p.approved_by, v_p.expires_at) returning id into v_id;
    update public.billing_complimentary_pending set status = 'used', used_at = now(), used_brokerage_id = new.brokerage_id, complimentary_id = v_id where id = v_p.id;
  exception when others then
    insert into public.billing_complimentary_claim_failure (user_id, brokerage_id, pending_id, sqlstate, message)
    values (new.user_id, new.brokerage_id, v_p.id, sqlstate, left(sqlerrm, 300));
  end;
  return new;
end $$;
drop trigger if exists billing_complimentary_claim_on_signup on public.brokerage_member;
create trigger billing_complimentary_claim_on_signup after insert on public.brokerage_member for each row execute function public.billing_complimentary_claim_on_signup();

-- ---- 4. LOCK-DOWN: owner only ---------------------------------------------------------------------------------
do $lock$
begin
  alter table public.billing_complimentary_pending enable row level security;
  revoke all on public.billing_complimentary_pending from public, anon, authenticated, service_role;
  revoke all on sequence public.billing_complimentary_pending_id_seq from public, anon, authenticated, service_role;
  revoke all on function public.billing_complimentary_pending_add(text, timestamptz, text) from public, anon, authenticated, service_role;
  revoke all on function public.billing_complimentary_pending_revoke(text) from public, anon, authenticated, service_role;
  revoke all on function public.billing_complimentary_pending_guard() from public, anon, authenticated, service_role;
  revoke all on function public.billing_complimentary_claim_on_signup() from public, anon, authenticated, service_role;
  alter table public.billing_complimentary_claim_failure enable row level security;
  revoke all on public.billing_complimentary_claim_failure from public, anon, authenticated, service_role;
  revoke all on sequence public.billing_complimentary_claim_failure_id_seq from public, anon, authenticated, service_role;
  revoke all on function public.billing_complimentary_claim_failure_guard() from public, anon, authenticated, service_role;
end $lock$;

-- ---- 5. POST-CONDITION (fail closed) ----------------------------------------------------------------------------
do $post$
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.billing_complimentary_pending'::regclass)
     or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = 'public.billing_complimentary_pending'::regclass and a.grantee <> c.relowner)
     or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('S', c.relowner))) a where c.oid = 'public.billing_complimentary_pending_id_seq'::regclass and a.grantee <> c.relowner) then
    raise exception 'partner_preregister: the pending table must have row level security and no grant to any API role';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.billing_complimentary_claim_failure'::regclass)
     or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = 'public.billing_complimentary_claim_failure'::regclass and a.grantee <> c.relowner) then
    raise exception 'partner_preregister: the failure log must have row level security and no grant to any API role';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.pronamespace = 'public'::regnamespace and p.proname in ('billing_complimentary_pending_add', 'billing_complimentary_pending_revoke', 'billing_complimentary_pending_guard', 'billing_complimentary_claim_on_signup', 'billing_complimentary_claim_failure_guard')
                and a.grantee <> p.proowner) then
    raise exception 'partner_preregister: one of the pending functions is executable by a role other than its owner';
  end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'billing_complimentary_claim_on_signup' and p.prosecdef) <> 1 then
    raise exception 'partner_preregister: the claim function must be SECURITY DEFINER';
  end if;
end $post$;

-- ROLLBACK (this file only; appropriate only while the table is empty or its rows are not needed). The exceptions already created stay (they are billing_complimentary rows).
-- ROLLBACK-BEGIN
--   drop trigger if exists billing_complimentary_claim_on_signup on public.brokerage_member;
--   drop function if exists public.billing_complimentary_claim_on_signup();
--   drop function if exists public.billing_complimentary_pending_revoke(text);
--   drop function if exists public.billing_complimentary_pending_add(text, timestamptz, text);
--   drop table if exists public.billing_complimentary_pending;
--   drop table if exists public.billing_complimentary_claim_failure;
--   drop function if exists public.billing_complimentary_claim_failure_guard();
--   drop function if exists public.billing_complimentary_pending_guard();
-- ROLLBACK-END
