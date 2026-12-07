select jsonb_build_object(
 'registry_n',(select count(*) from public.canonical_zip_registry),
 'registry_md5',(select md5(string_agg(zip, ',' order by zip collate "C")) from public.canonical_zip_registry),
 'has_80033',(select count(*) from public.canonical_zip_registry where zip in ('80033','80465')),
 'comm_claims',(select count(*) from public.communities c, unnest(c.zip_codes) z where z in ('80033','80465')),
 'builds',(select coalesce(jsonb_agg(jsonb_build_object('zip',zip,'code',code,'status',status)),'[]') from public.zip_request_builds),
 'jroot',(select jsonb_build_object('id',id,'slug',slug,'n_zips',cardinality(zip_codes),'topics',government_topics) from public.communities where slug='jefferson-county-co' and level='county'),
 'zcta_in_boundary',(select coalesce(jsonb_agg(zcta5),'[]') from geo.zcta_boundary where zcta5 in ('80033','80465')),
 'overlap',(select coalesce(jsonb_agg(to_jsonb(o)),'[]') from geo.zcta_place_overlap o where zcta5 in ('80033','80465')),
 'guard_has_12751',(select position('12751' in prosrc)>0 from pg_proc where oid='public.canonical_zip_guard_selftest()'::regprocedure),
 'guard_has_12750',(select position('12750' in prosrc)>0 from pg_proc where oid='public.canonical_zip_guard_selftest()'::regprocedure),
 'guard_cnt_12751',(select (length(prosrc)-length(replace(prosrc,'12751','')))/5 from pg_proc where oid='public.canonical_zip_guard_selftest()'::regprocedure),
 'ex_80002_80021',(select coalesce(jsonb_agg(jsonb_build_object('zip',zip,'g',gold_master_version,'sha',workbook_sha256)),'[]') from public.canonical_zip_registry where zip in ('80002','80021','52638')),
 'comm_80021',(select coalesce(jsonb_agg(jsonb_build_object('name',name,'slug',slug,'level',level,'county',county)),'[]') from public.communities where slug in ('broomfield-80021','arvada-80002'))
)::text as r;
