-- QH: 30 rows per no-point source (deterministic: lowest md5 of source_key); prints source_key and source_ref only, plus field-presence booleans
select 'H '||registry_id k, string_agg(source_key||' '||coalesce(source_ref,'-')||' addr='||(address is not null and btrim(address)<>'')::int||' name='||(name is not null and btrim(name)<>'')::int, E'\n' order by h) v
from (select p.*, md5(source_key) h, row_number() over (partition by registry_id order by md5(source_key)) rn
      from public.app_projects p where record_kind='development' and (lat is null or lng is null)) s
where rn<=30 group by registry_id order by 1;
