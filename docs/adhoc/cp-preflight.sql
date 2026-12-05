-- Preflight for a new public bucket: existing buckets and the policies on storage.objects that could expose a new bucket. Read-only.
select 'bucket' as k, id as a, public::text as b, file_size_limit::text as c, array_to_string(allowed_mime_types, ',') as d from storage.buckets
union all
select 'policy', policyname, cmd, array_to_string(roles, ','), left(coalesce(qual, '(none)'), 160)
from pg_policies where schemaname = 'storage' and tablename = 'objects'
order by 1, 2;
