-- ============================================================================
-- USAGE DISPLAY FIX (founder, 2026-11-28). NOT APPLIED to production; needs the founder's own approval, separate from "go reopen".
-- The dashboard's usage reader (public.evaluation_usage) asks public.billing_free_reports_usable whether an account's free reports still count. It answered
-- true for a REVOKED evaluation that had been promised free reports (e.g. 99 "remaining" for a revoked account). A revoked or expired evaluation has no free
-- reports to show or use. Only this ONE function changes (same signature; grants and owner are kept by create or replace); the report gate already refused
-- revoked evaluations first, so no report path changes. Mirrored byte for byte in docs/paddle-billing.sql (test/usage-display-structure.test.mjs).
-- Rollback: re-create the previous body (the first three lines of the select below, without the status and expiry test).
-- ============================================================================
do $pre$
begin
  if to_regprocedure('public.billing_free_reports_usable(uuid)') is null or to_regclass('public.billing_gate') is null then
    raise exception 'usage display fix: apply docs/paddle-billing.sql first';
  end if;
end $pre$;

-- USABLE-FN-BEGIN
create or replace function public.billing_free_reports_usable(p_evaluation uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce((select e.status <> 'revoked' and (e.expires_at is null or e.expires_at > now())
                          and ((e.free_reports_granted and (not g.paid_required or g.honor_granted_free_reports)) or public.billing_complimentary_active(e.brokerage_id))
                     from public.evaluation e cross join public.billing_gate g where e.evaluation_id = p_evaluation), false)
$$;
-- USABLE-FN-END
