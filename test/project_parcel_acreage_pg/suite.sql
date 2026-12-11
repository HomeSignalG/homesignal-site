set role service_role;
create temp table _r(step text, res text);
grant all on _r to service_role;
insert into _r select 'W1', public.record_project_parcel_acreage('{"source_key":"k1","parcel_id":"3-7-5-028-036","parcel_acres":0.1742,"parcel_source":"S","parcel_match_confidence":"exact","parcel_matched_at":"2026-12-11T00:00:00Z"}'::jsonb);
select 'W1 insert stores one row', (select res from _r where step='W1') = 'inserted'
  and (select parcel_acres from public.project_parcel_acreage where source_key='k1') = 0.1742;
insert into _r select 'W2', public.record_project_parcel_acreage('{"source_key":"k1","parcel_id":"3-7-5-028-036","parcel_acres":0.1742,"parcel_source":"S","parcel_match_confidence":"exact"}'::jsonb);
select 'W2 same answer again is unchanged, no history row', (select res from _r where step='W2') = 'unchanged'
  and (select count(*) from public.project_parcel_acreage_history where source_key='k1') = 1;
insert into _r select 'W3', public.record_project_parcel_acreage('{"source_key":"k1","parcel_id":"3-7-5-028-036","parcel_acres":0.09,"parcel_source":"S","parcel_match_confidence":"exact"}'::jsonb);
select 'W3 a changed acreage updates and appends history', (select res from _r where step='W3') = 'updated'
  and (select parcel_acres from public.project_parcel_acreage where source_key='k1') = 0.09
  and (select count(*) from public.project_parcel_acreage_history where source_key='k1') = 2;
insert into _r select 'W4', public.record_project_parcel_acreage('{"source_key":"k2","parcel_id":"x","parcel_acres":0,"parcel_source":"S","parcel_match_confidence":"exact"}'::jsonb);
select 'W4 zero acres is skipped, nothing stored', (select res from _r where step='W4') = 'skipped_no_acreage'
  and not exists (select 1 from public.project_parcel_acreage where source_key='k2');
insert into _r select 'W5', public.record_project_parcel_acreage('{"source_key":"k3","parcel_id":"x","parcel_acres":"n/a","parcel_source":"S","parcel_match_confidence":"exact"}'::jsonb);
select 'W5 null or text acres is skipped', (select res from _r where step='W5') = 'skipped_no_acreage';
reset role;
do $t$ begin begin perform public.record_project_parcel_acreage('{"source_key":"k4","parcel_id":"x","parcel_acres":1,"parcel_source":"S","parcel_match_confidence":"none"}'::jsonb); create temp table _w6(ok bool); insert into _w6 values (false);
  exception when others then create temp table _w6(ok bool); insert into _w6 values (true); end; end $t$;
select 'W6b confidence none raises', ok from _w6;
do $t$ begin begin update public.project_parcel_acreage_history set parcel_acres = 9; create temp table _h1(ok bool); insert into _h1 values (false);
  exception when others then create temp table _h1(ok bool); insert into _h1 values (true); end; end $t$;
select 'H1b history update refused', ok from _h1;
do $t$ begin begin delete from public.project_parcel_acreage_history; create temp table _h2(ok bool); insert into _h2 values (false);
  exception when others then create temp table _h2(ok bool); insert into _h2 values (true); end; end $t$;
select 'H2 history delete refused', ok from _h2;
set role anon;
select 'R1 anon can read current', (select count(*) from public.project_parcel_acreage) >= 1;
do $t$ begin begin insert into public.project_parcel_acreage values ('z','p',1,'S','exact',now(),now()); create temp table _a1(ok bool); insert into _a1 values (false);
  exception when others then create temp table _a1(ok bool); insert into _a1 values (true); end; end $t$;
select 'R2 anon cannot write', ok from _a1;
do $t$ begin begin perform count(*) from public.project_parcel_acreage_history; create temp table _a2(ok bool); insert into _a2 values (false);
  exception when others then create temp table _a2(ok bool); insert into _a2 values (true); end; end $t$;
select 'R3 anon cannot read history', ok from _a2;
do $t$ begin begin perform public.record_project_parcel_acreage('{"source_key":"z","parcel_id":"p","parcel_acres":1,"parcel_source":"S","parcel_match_confidence":"exact"}'::jsonb); create temp table _a3(ok bool); insert into _a3 values (false);
  exception when others then create temp table _a3(ok bool); insert into _a3 values (true); end; end $t$;
select 'R4 anon cannot call the writer', ok from _a3;
reset role;
select 'X1 RLS on both tables', (select count(*) from pg_class where relname in ('project_parcel_acreage','project_parcel_acreage_history') and relrowsecurity) = 2;
