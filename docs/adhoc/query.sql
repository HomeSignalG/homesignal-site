-- scratch, never merge
select r.zip, r.refreshed_at::text, r.last_refresh_attempt_at::text, round(extract(epoch from (now()-r.last_refresh_attempt_at))/3600,1) as attempt_age_h,
       (select count(*) from jsonb_array_elements(r.sites) x where x->>'source_registry_id' is not null) as source_sites
  from public.development_reports r
 where r.zip in ('80111','80112','80121','80122','80002','80004','80005','80007','80020','80401','80403','80127','80547')
union all
select 'ALL_ATTEMPTED_AFTER_DEPLOY', null, null, null, count(*) from public.development_reports where last_refresh_attempt_at > timestamptz '2026-12-04 17:29:02+00'
order by 1;
