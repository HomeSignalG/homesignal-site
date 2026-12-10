-- Added on top of test/dashboard_snapshot_tab2_pg (#3290's stand-ins, with docs/dashboard-snapshot-tab2.sql applied).
do $$ begin if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if; end $$;
create or replace function cron.alter_job(job_id integer, schedule text default null) returns void language sql as $$
  update cron.job set schedule = coalesce(alter_job.schedule, job.schedule) where jobid = job_id $$;
insert into cron.job(jobname, schedule, command) select 'zip-dc-listing', '*/10 * * * *', 'x' where not exists (select 1 from cron.job where jobname='zip-dc-listing');
insert into cron.job(jobname, schedule, command) select 'zip-feed-health-record', '55 * * * *', 'x' where not exists (select 1 from cron.job where jobname='zip-feed-health-record');
-- The live job is created by #3290 with '*/10 * * * *' (the stub keeps the schedule text as given).

create table public.events (id bigserial primary key, event_type text, session_id text, zip_code text, page_url text, created_at timestamptz default now());
create table public.communities (id uuid primary key default gen_random_uuid(), name text, county text, level text, zip_codes text[]);
