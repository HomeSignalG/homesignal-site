-- PRE-REGISTER THE TWO PARTNER CONTACTS. Run by the database owner ONLY with the founder's approval, AFTER docs/paddle-billing-partner-preregister.sql.
-- The email addresses are run-time parameters and are never stored in this repository. All or nothing; running it twice changes nothing the second time.
--
-- psql -v ON_ERROR_STOP=1 -v complimentary_expiry=2026-12-31 -v partner_email_1=<first email> -v partner_email_2=<second email> -f docs/paddle-billing-partner-preregister-seed.sql
--   complimentary_expiry   a date such as 2026-12-31: access ends at the END of that day, America/Los_Angeles (stored as the next day 07:59:59 UTC in winter)
--   partner_email_1/_2     the two partner contacts' sign-in emails; they must be different, and each is matched later EXACTLY (case-insensitive) against a CONFIRMED email
-- Through a SQL tool with no psql variables, run the same two statements below with the two emails and the instant written in place of the variables.
\set ON_ERROR_STOP on
\if :{?complimentary_expiry} \else \echo 'REFUSED: set -v complimentary_expiry=2026-12-31' \quit \endif
\if :{?partner_email_1} \else \echo 'REFUSED: set -v partner_email_1=<first partner contact''s sign-in email>' \quit \endif
\if :{?partner_email_2} \else \echo 'REFUSED: set -v partner_email_2=<second partner contact''s sign-in email>' \quit \endif

begin;
select set_config('seed.expiry', :'complimentary_expiry', true), set_config('seed.email_1', :'partner_email_1', true), set_config('seed.email_2', :'partner_email_2', true);
do $seed$
declare
  e1 text := lower(btrim(current_setting('seed.email_1')));
  e2 text := lower(btrim(current_setting('seed.email_2')));
  v_exp timestamptz;
begin
  if e1 = e2 then raise exception 'partner preregister seed: the two emails must be different'; end if;
  if current_setting('seed.expiry') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'partner preregister seed: complimentary_expiry must be a date such as 2026-12-31'; end if;
  -- the end of that day in Los Angeles: midnight at the start of the next day there, minus one second
  v_exp := (((current_setting('seed.expiry'))::date + 1)::timestamp at time zone 'America/Los_Angeles') - interval '1 second';
  if exists (select 1 from public.billing_complimentary_pending p where p.email_key in (e1, e2) and p.status = 'pending') then
    -- idempotent: a still-pending row is left as it is, and both must already be there or neither is touched
    if (select count(*) from public.billing_complimentary_pending p where p.email_key in (e1, e2) and p.status = 'pending') <> 2 then
      raise exception 'partner preregister seed: only one of the two is pending already; nothing was changed';
    end if;
    raise notice 'partner preregister seed: both are already pending; nothing changed';
    return;
  end if;
  perform public.billing_complimentary_pending_add(e1, v_exp, 'founder');
  perform public.billing_complimentary_pending_add(e2, v_exp, 'founder');
  raise notice 'partner preregister seed: two pending exceptions, expiring %', v_exp;
end $seed$;
commit;
