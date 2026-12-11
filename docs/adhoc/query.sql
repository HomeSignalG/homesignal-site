-- D1: record_kind census (control: total)
select 'D1 kind' q, record_kind k, count(*)::text n from public.app_projects group by 2
union all
-- D2: provenance keys, 2% page sample of development rows (positive control: key 'case_number' expected)
select 'D2 provkey(sample 2%)', k, count(*)::text from (
  select jsonb_object_keys(provenance) k from public.app_projects tablesample system (2) where record_kind='development' and jsonb_typeof(provenance)='object') s group by 2
union all
-- D3: lat/lng state overall for development rows
select 'D3 loc', case when lat is null or lng is null then 'null'
  when lat=0 and lng=0 then 'zero0' when lat=0 or lng=0 then 'one_zero'
  when lat not between 17 and 72 or lng not between -180 and -64 then 'outside_us_box'
  when abs(lat-d.home_lat)<1e-9 and abs(lng-d.home_lng)<1e-9 then 'equals_report_anchor' else 'point' end,
  count(*)::text
from public.app_projects p left join public.development_reports d on d.zip=p.zip
where p.record_kind='development' group by 2
union all
select 'D4 sample row cols(src_key_basis)', coalesce(source_key_basis,'(null)'), count(*)::text from public.app_projects where record_kind='development' group by 2
order by 1,3 desc;
