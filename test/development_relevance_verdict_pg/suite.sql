-- Executable acceptance suite for docs/development-relevance-verdict.sql. Every check raises on failure.
\set ON_ERROR_STOP on
\o /dev/null
create temp table _res (n text, ok boolean);
create function pg_temp.chk(n text, c boolean) returns void language plpgsql as $$ begin
  insert into _res values (n, coalesce(c,false)); if not coalesce(c,false) then raise exception 'FAIL: %', n; end if; end $$;
create function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlstate || ' ' || sqlerrm; end $$;
create function pg_temp.v(k text, seq int, ver text, run text, inc boolean, hash text default 'h1', cls timestamptz default now())
 returns void language sql as $$
  insert into public.development_relevance_verdict (source_key, source_seq, rule_version, run_id, input_hash, include, reason, classified_at)
  values (k, seq, ver, run, decode(md5(hash),'hex'), inc, case when inc then 'new_construction' else 'routine_work' end, cls) $$;

-- a stand-in for app_projects: three records, only some classified
create table public.app_projects_stub (source_key text, source_seq smallint, name text);
insert into public.app_projects_stub values ('k:keep',1,'new warehouse'),('k:sign',1,'sign permit'),('k:none',1,'unclassified'),('k:flip',1,'flipping');

-- 1. insert -----------------------------------------------------------------------------------------
select pg_temp.v('k:keep',1,'relevance-4','run-a',true);
select pg_temp.v('k:sign',1,'relevance-4','run-a',false);
select pg_temp.chk('1a two verdicts stored', (select count(*) from public.development_relevance_verdict) = 2);
select pg_temp.chk('1b empty reason refused', pg_temp.err($q$insert into public.development_relevance_verdict (source_key,source_seq,rule_version,input_hash,include,reason) values ('x',1,'r',decode(md5('x'),'hex'),true,' ')$q$) like '23514%');
select pg_temp.chk('1c same record+rule+input twice refused (unique identity)', pg_temp.err($q$select pg_temp.v('k:keep',1,'relevance-4','run-b',true)$q$) like '23505%');

-- 2. no verdict resolves to include via left join + coalesce -------------------------------------------
select pg_temp.chk('2a no-verdict record is included', (
  select coalesce(v.include, true) from public.app_projects_stub p
    left join public.development_relevance_current v on v.source_key = p.source_key and v.source_seq = p.source_seq
   where p.source_key = 'k:none') is true);
select pg_temp.chk('2b every stub record is returned (the join drops nothing)', (
  select count(*) from public.app_projects_stub p
    left join public.development_relevance_current v on v.source_key = p.source_key and v.source_seq = p.source_seq) = 4);
select pg_temp.chk('2c classified exclude resolves to exclude', (
  select coalesce(v.include, true) from public.app_projects_stub p
    left join public.development_relevance_current v on v.source_key = p.source_key and v.source_seq = p.source_seq
   where p.source_key = 'k:sign') is false);
select pg_temp.chk('2d the view holds one row per record', (select count(*) from public.development_relevance_current) = 2);

-- 3. newest verdict wins --------------------------------------------------------------------------------
select pg_temp.v('k:flip',1,'relevance-3','run-old',false,'h1', now() - interval '2 days');
select pg_temp.chk('3a one verdict: it is current', (select include from public.development_relevance_current where source_key='k:flip') is false);
select pg_temp.v('k:flip',1,'relevance-4','run-a',true,'h1', now() - interval '1 day');
select pg_temp.chk('3b a newer verdict replaces it', (select include from public.development_relevance_current where source_key='k:flip') is true);
select pg_temp.chk('3c the older row is still stored (history kept)', (select count(*) from public.development_relevance_verdict where source_key='k:flip') = 2);
-- same timestamp: the later insert (higher verdict_id) wins, deterministically
select pg_temp.v('k:tie',1,'relevance-4','run-a',false,'h1', '2026-01-01');
select pg_temp.v('k:tie',1,'relevance-5','run-a',true,'h1', '2026-01-01');
select pg_temp.chk('3d a timestamp tie resolves by verdict_id', (select include from public.development_relevance_current where source_key='k:tie') is true);

-- 4. ignored versions and runs are skipped, never deleted ----------------------------------------------
select pg_temp.v('k:bad',1,'relevance-3','run-good',true,'h1', now() - interval '3 days');
select pg_temp.v('k:bad',1,'relevance-4','run-bad',false,'h2', now() - interval '1 day');
select pg_temp.chk('4a before ignoring: the newer (bad) verdict wins', (select include from public.development_relevance_current where source_key='k:bad') is false);
insert into public.development_relevance_ignore (rule_version, run_id, ignored, reason) values ('relevance-4','run-bad',true,'bad backfill run');
select pg_temp.chk('4b ignoring the bad run exposes the previous good verdict', (select include from public.development_relevance_current where source_key='k:bad') is true);
select pg_temp.chk('4c the ignored row is still stored', (select count(*) from public.development_relevance_verdict where run_id='run-bad') = 1);
select pg_temp.chk('4d an ignored run does not hide other runs of that version', (select include from public.development_relevance_current where source_key='k:keep') is true);
insert into public.development_relevance_ignore (rule_version, run_id, ignored, reason) values ('relevance-4',null,true,'whole version');
select pg_temp.chk('4e ignoring a whole version drops every verdict of it', (select count(*) from public.development_relevance_current where rule_version='relevance-4') = 0);
select pg_temp.chk('4f a record with only ignored verdicts resolves to include', (
  select coalesce(v.include, true) from public.app_projects_stub p
    left join public.development_relevance_current v on v.source_key = p.source_key and v.source_seq = p.source_seq
   where p.source_key = 'k:sign') is true);
insert into public.development_relevance_ignore (rule_version, run_id, ignored, reason) values ('relevance-4',null,false,'un-ignore');
select pg_temp.chk('4g un-ignoring the version (a later row) restores its verdicts except the still-ignored run',
  (select include from public.development_relevance_current where source_key='k:sign') is false
  and (select include from public.development_relevance_current where source_key='k:bad') is true);
insert into public.development_relevance_ignore (rule_version, run_id, ignored, reason) values ('relevance-4','run-bad',false,'un-ignore run');
select pg_temp.chk('4h un-ignoring the run restores the bad verdict', (select include from public.development_relevance_current where source_key='k:bad') is false);

-- 5. append-only ------------------------------------------------------------------------------------------
select pg_temp.chk('5a UPDATE blocked', pg_temp.err($q$update public.development_relevance_verdict set include = not include$q$) like '55000%');
select pg_temp.chk('5b DELETE blocked', pg_temp.err($q$delete from public.development_relevance_verdict$q$) like '55000%');
select pg_temp.chk('5c TRUNCATE blocked', pg_temp.err($q$truncate public.development_relevance_verdict$q$) like '55000%');
select pg_temp.chk('5d ignore table UPDATE blocked', pg_temp.err($q$update public.development_relevance_ignore set ignored = not ignored$q$) like '55000%');
select pg_temp.chk('5e ignore table DELETE blocked', pg_temp.err($q$delete from public.development_relevance_ignore$q$) like '55000%');
select pg_temp.chk('5f ignore table TRUNCATE blocked', pg_temp.err($q$truncate public.development_relevance_ignore$q$) like '55000%');
select pg_temp.chk('5g a blocked change left the rows intact', (select count(*) from public.development_relevance_verdict) = 8);

-- 6. access: service role only ---------------------------------------------------------------------------
select pg_temp.chk('6a RLS on, both tables', (select count(*) from pg_class where oid in ('public.development_relevance_verdict'::regclass,'public.development_relevance_ignore'::regclass) and relrowsecurity) = 2);
select pg_temp.chk('6b no policy exists', (select count(*) from pg_policies where tablename like 'development_relevance%') = 0);
select pg_temp.chk('6c anon and authenticated have no table or view privilege', not exists (
  select 1 from (values ('public.development_relevance_verdict'),('public.development_relevance_ignore'),('public.development_relevance_current'),('public.development_relevance_ignored')) t(o),
       (values ('anon'),('authenticated')) r(r),
       (values ('select'),('insert'),('update'),('delete'),('truncate'),('references'),('trigger')) pr(p)
  where has_table_privilege(r.r, t.o, pr.p)));
select pg_temp.chk('6d service_role can select and insert but not update, delete or truncate', 
  has_table_privilege('service_role','public.development_relevance_verdict','select') and has_table_privilege('service_role','public.development_relevance_verdict','insert')
  and not has_table_privilege('service_role','public.development_relevance_verdict','update') and not has_table_privilege('service_role','public.development_relevance_verdict','delete')
  and not has_table_privilege('service_role','public.development_relevance_verdict','truncate'));
select pg_temp.chk('6e the views are security_invoker', (select count(*) from pg_class where relname in ('development_relevance_current','development_relevance_ignored') and 'security_invoker=true' = any(reloptions)) = 2);
create temp table _svc as select pg_temp.err($q$set local role service_role; insert into public.development_relevance_verdict (source_key,source_seq,rule_version,input_hash,include,reason) values ('k:svc',1,'relevance-4',decode(md5('s'),'hex'),true,'new_construction')$q$) as e;
select pg_temp.chk('6f service_role insert works through its own grant: ' || coalesce((select e from _svc),'ok'), (select e from _svc) is null);
select pg_temp.chk('6g anon insert refused', pg_temp.err($q$set local role anon; insert into public.development_relevance_verdict (source_key,source_seq,rule_version,input_hash,include,reason) values ('k:anon',1,'r',decode(md5('s'),'hex'),true,'x')$q$) like '42501%');

-- 7. inertness: the file touches nothing outside its own objects ----------------------------------------------
select pg_temp.chk('7a no object of this file is a dependency of the stub or any app table',
  not exists (select 1 from pg_depend d join pg_class c on c.oid = d.refobjid where c.relname like 'development_relevance%' and d.classid = 'pg_rewrite'::regclass
              and (select ev_class from pg_rewrite where oid = d.objid) not in ('public.development_relevance_current'::regclass,'public.development_relevance_ignored'::regclass)));

\o
select count(*) || ' checks passed' as result from _res where ok;
select n as failed from _res where not ok;
