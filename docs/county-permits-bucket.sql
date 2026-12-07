-- PUBLIC STORAGE BUCKET `county-permits` (founder, 2026-12-04, Spokane County permit list step 2/5). ALREADY APPLIED: the bucket was created 2026-12-05 22:41Z and read back 2026-12-07 as exactly this file describes (public, 25 MB, three types, no storage.objects policy, 4 objects). Do NOT run this file again: its first guard raises when the bucket exists, by design.
--
-- Holds derived CSVs of county permit lists that a county publishes only as a spreadsheet or in another form no registry
-- connector reads. Each object is built by a runner from the county's own file and is read by the registry's `csv` connector
-- at its public URL, https://qwnnmljucajnexpxdgxr.supabase.co/storage/v1/object/public/county-permits/<county>/<file>.
--
-- WHY A NEW BUCKET: `email-assets` is public but its allowed types are images and json, and it holds mail artwork. A
-- derived permit CSV needs text/csv, and a county's licence and manifest need to sit beside it.
--
-- WHAT IT ADDS, AND NO MORE:
--   * one bucket row, public (so the page and the engine read it with no key), 25 MB per object, three types:
--     text/csv, application/json (manifest.json), text/plain (LICENSE.txt);
--   * NO storage.objects policy. A public bucket serves an object's own URL to anyone; with no select policy for anon or
--     authenticated, nobody can LIST it through the API. Writes are service role only (the runner), which bypasses RLS.
-- Read 2026-12-05 (read-only runner): no bucket named county-permits exists; no storage.objects policy mentions it.
--
-- FAIL-CLOSED: the file refuses to run if the bucket already exists (read it first, never overwrite its settings), and
-- raises after the insert unless the row is exactly what is stated above.

do $$
begin
  if exists (select 1 from storage.buckets where id = 'county-permits') then
    raise exception 'county-permits already exists: read its settings before changing anything';
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('county-permits', 'county-permits', true, 26214400, array['text/csv', 'application/json', 'text/plain']);

do $$
declare b storage.buckets%rowtype; n int;
begin
  select * into b from storage.buckets where id = 'county-permits';
  if not found or b.public is not true or b.file_size_limit <> 26214400
     or b.allowed_mime_types is distinct from array['text/csv', 'application/json', 'text/plain'] then
    raise exception 'county-permits is not the bucket this file describes: %', row_to_json(b);
  end if;
  select count(*) into n from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and (qual ilike '%county-permits%' or with_check ilike '%county-permits%');
  if n <> 0 then raise exception 'a storage.objects policy already names county-permits (%)', n; end if;
end $$;

-- ROLLBACK (only while the bucket holds no objects; it is empty on first apply):
--   delete from storage.buckets where id = 'county-permits';
