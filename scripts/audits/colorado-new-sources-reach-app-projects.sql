-- POST-MERGE CHECK (prepared 2026-12-03, not run): do the five Colorado sources added in PR #3184
-- reach app_projects, i.e. did the EDGE RUNTIME fetch them and did the materializer keep them?
--
-- Run AFTER (1) the PR is merged, (2) `deploy-edge-functions` (function=get-address-report) has shipped,
-- (3) the rolling refresh has revisited the ZIPs (about 53 hours). Reading earlier returns PENDING, not FAIL.
--
-- How to run (read-only, main's code):
--   dispatch db-read.yml with ref=main, sql_ref=main, sql_file=scripts/audits/colorado-new-sources-reach-app-projects.sql
--   read the result between ----- BEGIN RESULT ----- and ----- END RESULT -----.
-- A row's `verdict` is PASS when the source has cached sites AND app_projects rows AND no site lacks a
-- record link; FAIL when the cache holds sites but app_projects holds none (materializer dropped them);
-- NOT_FETCHED when neither holds a row (the edge runtime has not fetched the source: WAF block, wrong
-- gate, or the refresh has not reached its ZIPs yet); the final line says which expected ZIP list was used.
--
-- Evidence shape: cached sites carry `source_registry_id` (the EPA floor carries none); app_projects rows
-- carry `registry_id`. Both are read here so a break between the two is visible.
with src(id, zips) as (values
  ('centennial-active-development-permits',   array['80111','80112','80121','80122']),
  ('centennial-active-development-plans',     array['80111','80112','80121','80122']),
  ('jefferson-county-co-planning-zoning-permits', array['80002','80004','80005','80007','80020','80021','80033','80401','80403','80465','80127']),
  ('loveland-current-development-activity',   array['80537','80538']),
  ('timnath-development-applications',        array['80547']),
  ('larimer-county-building-permits-issued',  array['80504','80511','80512','80513','80521','80524','80525','80526','80528','80534','80537','80538','80549']),
  ('larimer-county-building-permits-applied', array['80511','80512','80513','80521','80524','80525','80526','80528','80534','80537','80538','80549']),
  ('larimer-county-certificates-of-occupancy', array['80511','80512','80513','80524','80525','80526','80528','80537','80538','80549']),
  ('weld-county-oil-gas-location-assessments', array['80504','80513','80516','80534','80537','80543','80603','80631','80634','80642','80651'])
),
cache as (
  select x->>'source_registry_id' id, count(*) sites, count(distinct r.zip) zips,
         count(*) filter (where coalesce(x->>'record_url', x->>'url', '') = '') no_link
    from public.development_reports r, jsonb_array_elements(r.sites) x
   where x->>'source_registry_id' in (select id from src)
   group by 1
),
proj as (
  select p.registry_id id, count(*) rows_, count(distinct p.zip) zips
    from public.app_projects p
   where p.record_kind = 'development' and p.registry_id in (select id from src)
   group by 1
)
select s.id,
       coalesce(c.sites, 0)  as cached_sites,
       coalesce(c.zips, 0)   as cached_zips,
       coalesce(c.no_link, 0) as cached_sites_without_record_link,
       coalesce(pj.rows_, 0) as app_projects_rows,
       coalesce(pj.zips, 0)  as app_projects_zips,
       case when coalesce(c.sites,0) = 0 and coalesce(pj.rows_,0) = 0 then 'NOT_FETCHED'
            when coalesce(c.sites,0) > 0 and coalesce(pj.rows_,0) = 0 then 'FAIL'
            when coalesce(c.no_link,0) > 0 then 'FAIL'
            else 'PASS' end as verdict
  from src s left join cache c using (id) left join proj pj using (id)
 order by s.id;
