
-- QC: every development row with no point (lat or lng null), per source x state, with what else it carries
with base as materialized (select * from public.app_projects where record_kind='development' and registry_id in ('vdot-syip-approved-projects-lines','bozeman-building-permits','wisdot-highway-program-6yr','east-baton-rouge-building-permits','little-rock-permits','san-marcos-planning-cases','adot-tip-fy2026-2030','gilbert-energov-permits','udot-active-projects-lines','wydot-stip-projects-lines','bellevue-permits','caltrans-sb1-projects','hdot-active-design-projects')),
np as (
 select p.id, p.zip, p.registry_id rid, p.name, p.address, p.scope_text, p.type_raw, p.source_key, p.source_ref,
        p.provenance->>'case_number' cn, p.provenance->>'url_precision' up, p.provenance->>'jurisdiction' jur,
        coalesce(p.name,'')||' '||coalesce(p.scope_text,'')||' '||coalesce(p.type_raw,'') t
 from base p where (p.lat is null or p.lng is null)),
rids as (select distinct rid from np),
ptkeys as (select distinct q.registry_id rid, q.source_key sk, q.provenance->>'case_number' cn
           from base q where q.lat is not null and q.lng is not null),
st as (select z, min(state) s, count(distinct state) c from public.communities, unnest(zip_codes) z where level='zip' group by z),
f as (
 select np.*, coalesce(st.s,'(unknown)') state,
  (np.address is not null and btrim(np.address)<>'' and np.address ~ '[0-9]') f_addr,
  (np.t ~* '\m[0-9]{1,6}\s+(n|s|e|w|north|south|east|west)?\.?\s*[a-z0-9 .''-]{2,40}\s(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|ct|court|pl|place|hwy|highway|pkwy|parkway|cir|circle|ter|terrace|trl|trail)\M') f_addrtxt,
  (np.t ~* '(\m(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|hwy|highway|pkwy)\M[^,;]{0,30}(&| and | at |/|@)[^,;]{0,30}\m(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|hwy|highway|pkwy)\M)|\mintersection of\M') f_inter,
  (np.t ~* '\mblock of\M|\m[0-9]{2,5} block\M|\mbetween\M.{3,40}\mand\M') f_block,
  (np.t ~* '\m(apn|parcel|pin|folio|tax ?(lot|map|id|parcel)|assessor)\M') f_parcel,
  (np.t ~* '(\mlots? [0-9a-z-]+.{0,60}\m(block|blk|subdivision|addition|plat|section)\M)|(\mT ?[0-9]+ ?[NS],? ?R ?[0-9]+ ?[EW]\M)|(\msec(tion)? [0-9]+\M)') f_legal,
  (np.t ~* '\m(ward|district|tract|zone|neighborhood|precinct)\M') f_dist,
  (np.cn is not null and btrim(np.cn)<>'') f_case,
  (np.name is not null and btrim(np.name)<>'' and np.name ~ '[A-Za-z]{3}') f_named,
  exists (select 1 from ptkeys k where k.rid=np.rid and k.sk=np.source_key) f_xkey_sk,
  exists (select 1 from ptkeys k where k.rid=np.rid and np.cn is not null and k.cn=np.cn) f_xkey_cn,
  (np.source_ref ~ '^https?://') f_url,
  (np.jur is not null and btrim(np.jur)<>'') f_jur
 from np left join st on st.z=np.zip),
g as (select f.*, case
   when f_addr then 'a_address_field' when f_addrtxt then 'b_address_in_text' when f_inter then 'c_intersection' when f_block then 'd_block_wording'
   when f_parcel then 'e_parcel_wording' when f_legal then 'f_legal_description' when (f_xkey_sk or f_xkey_cn) then 'g_key_exists_with_point'
   when f_dist then 'h_tract_district_ward' when f_jur then 'i_city_county_only' else 'j_nothing' end best from f)
select 'CTRL total no-point rows' k, count(*)::text v from np
union all select 'CTRL zips mapped to >1 state', count(*)::text from st where c>1
union all select 'CTRL no-point rows with unknown state', count(*)::text from g where state='(unknown)'
union all select 'CTRL sources with point rows (pos control, ptkeys)', count(distinct rid)::text from ptkeys
union all select 'S '||rid||'|'||state, concat_ws('|', count(*), count(*) filter (where f_url), count(*) filter (where up='record'), count(*) filter (where up='dataset'),
   count(*) filter (where f_addr), count(*) filter (where f_addrtxt), count(*) filter (where f_inter), count(*) filter (where f_block), count(*) filter (where f_parcel),
   count(*) filter (where f_legal), count(*) filter (where f_dist), count(*) filter (where f_case), count(*) filter (where f_named), count(*) filter (where f_xkey_sk), count(*) filter (where f_xkey_cn), count(*) filter (where f_jur),
   count(*) filter (where best='a_address_field'), count(*) filter (where best='b_address_in_text'), count(*) filter (where best='c_intersection'), count(*) filter (where best='d_block_wording'),
   count(*) filter (where best='e_parcel_wording'), count(*) filter (where best='f_legal_description'), count(*) filter (where best='g_key_exists_with_point'),
   count(*) filter (where best='h_tract_district_ward'), count(*) filter (where best='i_city_county_only'), count(*) filter (where best='j_nothing'))
 from g group by rid, state
order by 1;
