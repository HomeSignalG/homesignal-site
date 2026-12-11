-- QH: 30 rows per no-point source (deterministic: lowest md5 of source_key). Prints the source id (source_key minus its 'class:registry:' prefix) and the record URL(s) only.
select 'H '||registry_id k,
  concat_ws(' | ', 'urls='||string_agg(distinct coalesce(source_ref,'-'), ' ; '), 'precision='||string_agg(distinct coalesce(up,'-'), ','),
    'ids='||string_agg(regexp_replace(source_key,'^[^:]*:[^:]*:',''), ', ' order by h),
    'with_address='||count(*) filter (where address is not null and btrim(address)<>'')||'/'||count(*)) v
from (select p.*, md5(source_key) h, p.provenance->>'url_precision' up, row_number() over (partition by registry_id order by md5(source_key)) rn
      from public.app_projects p where record_kind='development' and (lat is null or lng is null)) s
where rn<=30 group by registry_id order by 1;
