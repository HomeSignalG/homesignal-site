-- =====================================================================================
-- PRE-REGISTERED COMPLIMENTARY ACCESS — EXECUTABLE SUITE  (docs/paddle-billing-partner-preregister.sql)
-- Runs after run.sh applied every layer unmutated, docs/paddle-billing.sql, docs/individual-agent-signup.sql and the file under test.
-- Every expected answer is a hard-coded constant. Output: PASS/FAIL name :: detail
-- =====================================================================================
\set ON_ERROR_STOP on
set client_min_messages = warning;
\o /dev/null
create temp table _r (n serial, check_name text, pass boolean, detail text);
create function pg_temp._ck(n text, p boolean, d text default null) returns void language sql as $$ insert into _r (check_name, pass, detail) values (n, coalesce(p, false), d) $$;
create function pg_temp._why(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'ok'; exception when others then return sqlstate || ': ' || sqlerrm; end $$;
create function pg_temp._as(p_role text, p_sql text) returns text language plpgsql as $$
begin
  execute 'set local role ' || quote_ident(p_role);
  begin execute p_sql; reset role; return 'ok';
  exception when others then reset role; return sqlstate || ': ' || sqlerrm; end;
end $$;
create function pg_temp._u(n int) returns uuid language sql immutable as $$ select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp._acct(p_user uuid) returns uuid language sql as $$ select m.brokerage_id from public.brokerage_member m where m.user_id = p_user and m.status = 'active' $$;
create function pg_temp._open(p_user uuid) returns int language sql as $$ select count(*)::int from public.billing_complimentary c where c.brokerage_id = pg_temp._acct(p_user) and c.revoked_at is null $$;
create function pg_temp._st(p_email text) returns text language sql as $$ select string_agg(status, ',' order by id) from public.billing_complimentary_pending where email_key = lower(p_email) $$;
grant usage on schema public to anon, authenticated, service_role;

-- ---- users: 1 matches (mixed case in auth), 2 matches, 3 unconfirmed, 4 revoked, 5+55 used once, 6 plain, 7 plus-address, 8 expired pending, 9 brokerage owner, 10 short-lived, 11 rollback ----
insert into auth.users (id, email, email_confirmed_at) values
  (pg_temp._u(1), '  Vee.Test@Example.Test ', now()), (pg_temp._u(2), 'dev.test@example.test', now()), (pg_temp._u(3), 'unconf.test@example.test', null),
  (pg_temp._u(4), 'revoked.test@example.test', now()), (pg_temp._u(5), 'once.test@example.test', now()), (pg_temp._u(55), 'ONCE.test@example.test', now()),
  (pg_temp._u(6), 'plain.test@example.test', now()), (pg_temp._u(7), 'vee.test+x@example.test', now()), (pg_temp._u(8), 'old.test@example.test', now()),
  (pg_temp._u(9), 'owner.test@example.test', now()), (pg_temp._u(10), 'short.test@example.test', now()), (pg_temp._u(11), 'roll.test@example.test', now()),
  (pg_temp._u(13), 'fail.test@example.test', now()), (pg_temp._u(14), 'Fail.Test@example.test', now());

-- ---- the pre-registered rows ----
select public.billing_complimentary_pending_add('  VEE.test@Example.Test ', timestamptz '2027-01-01 07:59:59+00', 'founder');
select pg_temp._ck('P01 add stores a lower-cased trimmed key with the reason, approver and expiry',
  (select count(*) = 1 and bool_and(email_key = 'vee.test@example.test' and reason = 'partner, approved by founder' and approved_by = 'founder' and expires_at = '2027-01-01 07:59:59+00' and status = 'pending') from public.billing_complimentary_pending));
select public.billing_complimentary_pending_add('dev.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
select public.billing_complimentary_pending_add('unconf.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
select public.billing_complimentary_pending_add('revoked.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
select public.billing_complimentary_pending_add('once.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
select public.billing_complimentary_pending_add('short.test@example.test', now() + interval '3 seconds', 'founder');
select public.billing_complimentary_pending_add('roll.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
-- an already-expired pending row can only exist if the owner writes it directly; the claim must still refuse it
insert into public.billing_complimentary_pending (email_key, reason, approved_by, expires_at) values ('old.test@example.test', 'partner, approved by founder', 'founder', now() - interval '1 day');
select pg_temp._ck('P02 an expiry in the past is refused at registration', pg_temp._why($$select public.billing_complimentary_pending_add('past.test@example.test', now() - interval '1 minute', 'founder')$$) like '22023%');
select pg_temp._ck('P03 a second OPEN row for one email is refused, whatever the case',
  pg_temp._why($$select public.billing_complimentary_pending_add('VEE.TEST@example.test', null, 'founder')$$) like '23505%');
select pg_temp._ck('P04 a malformed key is refused (no @, two @, spaces)',
  pg_temp._why($$insert into public.billing_complimentary_pending (email_key, reason, approved_by) values ('nobody', 'partner, approved by founder', 'founder')$$) like '23514%'
  and pg_temp._why($$select public.billing_complimentary_pending_add('a@b@c', null, 'founder')$$) like '23514%'
  and pg_temp._why($$select public.billing_complimentary_pending_add('a b@c', null, 'founder')$$) like '23514%');
select public.billing_complimentary_pending_revoke('REVOKED.test@example.test');
select pg_temp._ck('P05 revoke ends a pending row and a second revoke changes nothing', pg_temp._st('revoked.test@example.test') = 'revoked' and public.billing_complimentary_pending_revoke('revoked.test@example.test') = 0);
select pg_temp._ck('P06 a revoked email can be registered again as a NEW row (history stays)',
  (select count(*) = 1 from (select public.billing_complimentary_pending_add('revoked.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder')) x) and pg_temp._st('revoked.test@example.test') = 'revoked,pending');
select public.billing_complimentary_pending_revoke('revoked.test@example.test');
select pg_temp._ck('P06b ... and it is revoked again for the cases below', pg_temp._st('revoked.test@example.test') = 'revoked,revoked');

-- ---- G. the grant, in the signup transaction ----
select public.individual_signup(pg_temp._u(1), 'Vee');
select pg_temp._ck('G01 a matching CONFIRMED email (exact, case-insensitive, trimmed) is granted at signup',
  pg_temp._open(pg_temp._u(1)) = 1 and public.billing_complimentary_active(pg_temp._acct(pg_temp._u(1))));
select pg_temp._ck('G02 the exception copies the reason, the approver and the expiry exactly',
  (select reason = 'partner, approved by founder' and approved_by = 'founder' and expires_at = '2027-01-01 07:59:59+00' from public.billing_complimentary where brokerage_id = pg_temp._acct(pg_temp._u(1)) and revoked_at is null));
select pg_temp._ck('G03 the pending row is marked used by that account and that exception, and is not pending any more',
  (select p.status = 'used' and p.used_brokerage_id = pg_temp._acct(pg_temp._u(1)) and p.complimentary_id = c.id and p.used_at is not null
     from public.billing_complimentary_pending p join public.billing_complimentary c on c.id = p.complimentary_id where p.email_key = 'vee.test@example.test'));
select pg_temp._ck('G04 the account reads complimentary: free reports usable and billing_summary complimentary',
  public.billing_free_reports_usable((select evaluation_id from public.evaluation where brokerage_id = pg_temp._acct(pg_temp._u(1))))
  and (select s.complimentary from public.billing_summary(pg_temp._u(1)) s limit 1));
select public.individual_signup(pg_temp._u(1), 'Vee');
select pg_temp._ck('G05 replaying the signup grants nothing more (still exactly one exception, one used row)',
  pg_temp._open(pg_temp._u(1)) = 1 and (select count(*) from public.billing_complimentary_pending where email_key = 'vee.test@example.test' and status = 'used') = 1);
select public.individual_signup(pg_temp._u(2), 'Dev');
select pg_temp._ck('G06 the second partner is granted the same way', pg_temp._open(pg_temp._u(2)) = 1 and pg_temp._st('dev.test@example.test') = 'used');

-- ---- N. who is NOT granted ----
select pg_temp._ck('N01 an UNCONFIRMED email cannot sign up at all (the signup refuses it): no account, nothing granted, the row stays pending',
  pg_temp._why($$select public.individual_signup(pg_temp._u(3), 'Unconf')$$) like 'EV001%' and pg_temp._acct(pg_temp._u(3)) is null and pg_temp._st('unconf.test@example.test') = 'pending');
-- the claim itself also refuses an unconfirmed address even when an account is made by another route
with a as (insert into public.brokerage_account (name, account_type) values ('Unconf direct', 'individual') returning id)
insert into public.brokerage_member (brokerage_id, user_id, role) select id, pg_temp._u(3), 'owner' from a;
select pg_temp._ck('N02 an account made for an unconfirmed email by any other route is not granted either, and the row stays pending',
  pg_temp._open(pg_temp._u(3)) = 0 and pg_temp._st('unconf.test@example.test') = 'pending');
select public.individual_signup(pg_temp._u(4), 'Revoked');
select pg_temp._ck('N03 a REVOKED row grants nothing and stays revoked', pg_temp._open(pg_temp._u(4)) = 0 and pg_temp._st('revoked.test@example.test') = 'revoked,revoked');
select public.individual_signup(pg_temp._u(5), 'Once');
select public.individual_signup(pg_temp._u(55), 'Once again');
select pg_temp._ck('N04 a row is used ONCE: the first matching signup is granted, a second person with the same email is not',
  pg_temp._open(pg_temp._u(5)) = 1 and pg_temp._open(pg_temp._u(55)) = 0 and pg_temp._st('once.test@example.test') = 'used'
  and (select count(*) from public.billing_complimentary where reason = 'partner, approved by founder') = 3);
select public.individual_signup(pg_temp._u(6), 'Plain');
select public.individual_signup(pg_temp._u(7), 'Plus');
select pg_temp._ck('N05 a normal signup, and a near-miss (plus-address of a pending email), are not granted and change no pending row',
  pg_temp._open(pg_temp._u(6)) = 0 and pg_temp._open(pg_temp._u(7)) = 0 and pg_temp._st('vee.test@example.test') = 'used' and pg_temp._st('dev.test@example.test') = 'used'
  and pg_temp._st('unconf.test@example.test') = 'pending' and pg_temp._st('short.test@example.test') = 'pending');
select pg_temp._ck('N06 a normal signup still gets its account, owner membership and evaluation, and is a normal paying account',
  (select count(*) = 1 from public.evaluation where brokerage_id = pg_temp._acct(pg_temp._u(6)))
  and not public.billing_complimentary_active(pg_temp._acct(pg_temp._u(6))) and not (select s.complimentary from public.billing_summary(pg_temp._u(6)) s limit 1));
select public.individual_signup(pg_temp._u(8), 'Old');
select pg_temp._ck('N07 a pending row whose expiry has already passed grants nothing and stays pending', pg_temp._open(pg_temp._u(8)) = 0 and pg_temp._st('old.test@example.test') = 'pending');
-- a BROKERAGE account's owner with a matching email is not an individual account
insert into public.billing_complimentary_pending (email_key, reason, approved_by, expires_at) values ('owner.test@example.test', 'partner, approved by founder', 'founder', now() + interval '30 days');
with a as (insert into public.brokerage_account (name) values ('Some Brokerage') returning id)
insert into public.brokerage_member (brokerage_id, user_id, role) select id, pg_temp._u(9), 'owner' from a;
select pg_temp._ck('N08 only an INDIVIDUAL account triggers it: the owner of a brokerage account with a matching email is not granted', pg_temp._open(pg_temp._u(9)) = 0 and pg_temp._st('owner.test@example.test') = 'pending');

-- a DEACTIVATED owner membership of an individual account (history, not a live account) is not granted either
insert into auth.users (id, email, email_confirmed_at) values (pg_temp._u(12), 'gone.test@example.test', now());
insert into public.billing_complimentary_pending (email_key, reason, approved_by, expires_at) values ('gone.test@example.test', 'partner, approved by founder', 'founder', now() + interval '30 days');
with a as (insert into public.brokerage_account (name, account_type) values ('Gone', 'individual') returning id)
insert into public.brokerage_member (brokerage_id, user_id, role, status, joined_at, deactivated_at) select id, pg_temp._u(12), 'owner', 'deactivated', now() - interval '1 day', now() from a;
select pg_temp._ck('N09 a deactivated owner membership is not granted and the row stays pending',
  (select count(*) = 0 from public.billing_complimentary c join public.brokerage_account a on a.id = c.brokerage_id where a.name = 'Gone') and pg_temp._st('gone.test@example.test') = 'pending');

-- ---- X. the exception ends, and the account is a normal paying account ----
select public.individual_signup(pg_temp._u(10), 'Short');
select pg_temp._ck('X01 a short exception is active at first', pg_temp._open(pg_temp._u(10)) = 1 and public.billing_complimentary_active(pg_temp._acct(pg_temp._u(10))));
select pg_sleep(3.5);
select pg_temp._ck('X02 after its expiry the account is NORMAL: not complimentary, no free reports, billing_summary not complimentary, the row is kept',
  not public.billing_complimentary_active(pg_temp._acct(pg_temp._u(10)))
  and not public.billing_free_reports_usable((select evaluation_id from public.evaluation where brokerage_id = pg_temp._acct(pg_temp._u(10))))
  and not (select s.complimentary from public.billing_summary(pg_temp._u(10)) s limit 1)
  and (select count(*) = 1 from public.billing_complimentary where brokerage_id = pg_temp._acct(pg_temp._u(10))));
select pg_temp._ck('X03 the real expiry value is the end of 2026-12-31 in Los Angeles', ((date '2026-12-31' + 1)::timestamp at time zone 'America/Los_Angeles') - interval '1 second' = timestamptz '2027-01-01 07:59:59+00');

-- ---- T. same transaction: a signup that rolls back leaves nothing ----
do $t$ begin
  begin
    perform public.individual_signup(pg_temp._u(11), 'Roll');
    raise exception 'force rollback' using errcode = 'P0001';
  exception when sqlstate 'P0001' then null; end;
end $t$;
select pg_temp._ck('T01 a signup that is rolled back leaves no account, no exception, and the pending row still pending',
  pg_temp._acct(pg_temp._u(11)) is null and pg_temp._st('roll.test@example.test') = 'pending' and (select count(*) from public.billing_complimentary c join public.brokerage_account a on a.id = c.brokerage_id where a.name = 'Roll') = 0);
select public.individual_signup(pg_temp._u(11), 'Roll');
select pg_temp._ck('T02 ... and the same person can then sign up and is granted', pg_temp._open(pg_temp._u(11)) = 1 and pg_temp._st('roll.test@example.test') = 'used');

-- ---- F. a failing grant NEVER blocks a signup: it is rolled back, logged, and the row stays pending ----
select public.billing_complimentary_pending_add('fail.test@example.test', timestamptz '2027-01-01 07:59:59+00', 'founder');
create function public.zz_inject_failure() returns trigger language plpgsql as $$ begin raise exception 'injected failure' using errcode = 'XX000'; end $$;
create trigger zz_inject_failure before insert on public.billing_complimentary for each row execute function public.zz_inject_failure();
create temp table _f01 as select pg_temp._why($$select public.individual_signup(pg_temp._u(13), 'Fail')$$) as r;
select pg_temp._ck('F01 with the grant forced to fail, the signup SUCCEEDS: the account, the owner membership and the evaluation exist',
  (select r = 'ok' from _f01) and pg_temp._acct(pg_temp._u(13)) is not null and (select count(*) = 1 from public.evaluation where brokerage_id = pg_temp._acct(pg_temp._u(13))), (select r from _f01));
select pg_temp._ck('F02 ... no exception was created, and the pending row is still pending (rolled back together with the grant)',
  pg_temp._open(pg_temp._u(13)) = 0 and pg_temp._st('fail.test@example.test') = 'pending');
select pg_temp._ck('F03 ... and exactly one failure row records the user, the account, the pending row and the SQLSTATE, with no email address in it',
  (select count(*) = 1 and bool_and(user_id = pg_temp._u(13) and brokerage_id = pg_temp._acct(pg_temp._u(13)) and pending_id = (select id from public.billing_complimentary_pending where email_key = 'fail.test@example.test' and status = 'pending')
     and sqlstate = 'XX000' and message = 'injected failure' and message !~ '@') from public.billing_complimentary_claim_failure));
drop trigger zz_inject_failure on public.billing_complimentary;
drop function public.zz_inject_failure();
select public.individual_signup(pg_temp._u(14), 'Fail again');
select pg_temp._ck('F04 once the cause is gone the same pending row is still usable: the next matching signup is granted and the row is used',
  pg_temp._open(pg_temp._u(14)) = 1 and pg_temp._st('fail.test@example.test') = 'used' and (select count(*) = 1 from public.billing_complimentary_claim_failure));
select pg_temp._ck('F05 the failure log is append-only and closed to every API role',
  pg_temp._why($$update public.billing_complimentary_claim_failure set message = 'x'$$) like '55000%' and pg_temp._why($$delete from public.billing_complimentary_claim_failure$$) like '55000%'
  and pg_temp._why($$truncate public.billing_complimentary_claim_failure$$) like '55000%'
  and pg_temp._as('anon', $$select * from public.billing_complimentary_claim_failure$$) like '42501%' and pg_temp._as('authenticated', $$select * from public.billing_complimentary_claim_failure$$) like '42501%'
  and pg_temp._as('service_role', $$select * from public.billing_complimentary_claim_failure$$) like '42501%' and pg_temp._as('service_role', $$insert into public.billing_complimentary_claim_failure (sqlstate, message) values ('x', 'y')$$) like '42501%'
  and (select relrowsecurity from pg_class where oid = 'public.billing_complimentary_claim_failure'::regclass));

-- ---- A. append-only and owner-only ----
select pg_temp._ck('A01 a used row cannot be changed, revoked or deleted; the key and expiry cannot be edited on any row',
  pg_temp._why($$update public.billing_complimentary_pending set status = 'revoked', revoked_at = now() where email_key = 'vee.test@example.test'$$) like '55000%'
  and pg_temp._why($$update public.billing_complimentary_pending set status = 'pending', used_at = null, used_brokerage_id = null, complimentary_id = null where email_key = 'vee.test@example.test'$$) like '55000%'
  and pg_temp._why($$update public.billing_complimentary_pending set email_key = 'x@y' where email_key = 'unconf.test@example.test'$$) like '55000%'
  and pg_temp._why($$update public.billing_complimentary_pending set expires_at = null where email_key = 'unconf.test@example.test'$$) like '55000%'
  and pg_temp._why($$delete from public.billing_complimentary_pending where email_key = 'unconf.test@example.test'$$) like '55000%'
  and pg_temp._why($$truncate public.billing_complimentary_pending$$) like '55000%');
select pg_temp._ck('A02 a pending row cannot be marked used without an account and an exception',
  pg_temp._why($$update public.billing_complimentary_pending set status = 'used', used_at = now() where email_key = 'unconf.test@example.test'$$) like '23514%');
select pg_temp._ck('A03 no API role can read or write the table, its sequence or any function of the file',
  pg_temp._as('anon', $$select * from public.billing_complimentary_pending$$) like '42501%' and pg_temp._as('authenticated', $$select * from public.billing_complimentary_pending$$) like '42501%'
  and pg_temp._as('service_role', $$select * from public.billing_complimentary_pending$$) like '42501%'
  and pg_temp._as('service_role', $$insert into public.billing_complimentary_pending (email_key, reason, approved_by) values ('z@y.z', 'partner, approved by founder', 'founder')$$) like '42501%'
  and pg_temp._as('service_role', $$select public.billing_complimentary_pending_add('z@y.z', null, 'founder')$$) like '42501%'
  and pg_temp._as('authenticated', $$select public.billing_complimentary_pending_revoke('z@y.z')$$) like '42501%'
  and pg_temp._as('service_role', $$select public.billing_complimentary_claim_on_signup()$$) like '42501%'
  and pg_temp._as('service_role', $$select nextval('public.billing_complimentary_pending_id_seq')$$) like '42501%');
select pg_temp._ck('A04 the table has row level security on and the claim function is SECURITY DEFINER',
  (select relrowsecurity from pg_class where oid = 'public.billing_complimentary_pending'::regclass)
  and (select prosecdef from pg_proc where proname = 'billing_complimentary_claim_on_signup' and pronamespace = 'public'::regnamespace));

-- ---- Z. nothing else moved ----
select pg_temp._ck('Z01 exactly the granted accounts hold an open exception (G01, G06, N04 first user, X01, T02, F04 = 6), nobody else',
  (select count(*) from public.billing_complimentary where revoked_at is null) = 6);
select pg_temp._ck('Z02 the billing gate is unchanged (still unarmed)', (select not paid_required and not honor_granted_free_reports from public.billing_gate));

revoke usage on schema public from anon, authenticated, service_role;
\o
select case when pass then 'PASS ' else 'FAIL ' end || check_name || coalesce(' :: ' || detail, '') from _r order by n;
