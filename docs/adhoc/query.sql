select 'fn' as k, 'app_project_representative(text,text)' as name, pg_get_functiondef('public.app_project_representative(text,text)'::regprocedure) as def
union all
select 'view', c.relname::text, pg_get_viewdef(c.oid, true) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('app_coverage_states','dc_resident_lineage_ledger','v_app_project_companies','v_app_project_identity')
union all
select 'view_opts', c.relname::text, coalesce(c.reloptions::text,'') || ' kind=' || c.relkind::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('app_coverage_states','dc_resident_lineage_ledger','v_app_project_companies','v_app_project_identity')
union all
select 'body_hit', p.oid::regprocedure::text, left(regexp_replace(p.prosrc, '\s+', ' ', 'g'), 0) || array_to_string(array(select distinct m[1] from regexp_matches(p.prosrc, '(app_projects\s+\w+\s*(?:,|\n|where|join)|to_jsonb\(\s*\w+\s*\)|row_to_json\(\s*\w+\s*\)|\w+\.\*|%rowtype|setof\s+public\.app_projects|insert\s+into\s+(?:public\.)?app_projects\s*(?:select|values))', 'gi') as m), ' ; ')
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prosrc ~* 'app_projects' and p.prosrc ~* '(to_jsonb\(|row_to_json\(|\w+\.\*|%rowtype|setof\s+public\.app_projects|insert\s+into\s+(public\.)?app_projects\s*(select|values))'
order by 1,2;
